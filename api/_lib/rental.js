// FILE BARU: api/lib/rental.js
// Seluruh logika server Rental Mantan (COD saja).
import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from './firebase-admin.js';
import { sendEmail } from './marketplace-orders.js';
import { getPointRules, calcEarn } from './points.js';

const OWNER_EMAIL = 'muhamadabelldeskiawan@gmail.com';
const ACTIVE = ['awaiting_confirmation', 'confirmed', 'ongoing'];
const CONFIRM_WINDOW_MS = 24 * 60 * 60 * 1000;
const UNITS = {
  hour: { label: 'jam', max: 72, minutes: 60 },
  day: { label: 'hari', max: 30, minutes: 1440 },
  week: { label: 'minggu', max: 8, minutes: 10080 }
};
const unitOf = (d) => (UNITS[d?.priceUnit] ? d.priceUnit : 'day');
const minDurOf = (d) => { const v = Number(d?.minDuration); return Number.isInteger(v) && v >= 1 ? v : 1; };
const MAX_ADVANCE_DAYS = 90;
const MAX_ACTIVE_PER_USER = 3;
const EARN_RATE = 0.01; // 1% dari biaya sewa -> poin (sama dengan POINT_RULES.earnRate marketplace)
const COLLATERALS = {
  ktp: 'KTP',
  sim: 'SIM',
  kartu_pelajar: 'Kartu Pelajar',
  kartu_mahasiswa: 'Kartu Mahasiswa (KTM)',
  kartu_pegawai: 'Kartu Pegawai/ID Karyawan',
  paspor: 'Paspor',
  lainnya: 'Identitas lain'
};
const DEFAULT_COLLATERALS = ['ktp', 'sim', 'kartu_pelajar', 'kartu_mahasiswa'];
const collateralOptionsOf = (d) => {
  const list = Array.isArray(d?.collateralOptions) ? d.collateralOptions.filter((k) => COLLATERALS[k]) : [];
  return list.length ? list : DEFAULT_COLLATERALS;
};
const TRANSITIONS = {
  awaiting_confirmation: ['confirmed', 'cancelled'],
  confirmed: ['ongoing', 'cancelled'],
  ongoing: ['completed']
};

const err = (statusCode, code, message) => Object.assign(new Error(message), { statusCode, code });
const fail = (res, status, code, message) => res.status(status).json({ success: false, code, message });
const clean = (v, max = 500) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const safeId = (v, label = 'ID') => {
  const s = clean(v, 120);
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(s)) throw err(400, 'invalid-id', `${label} tidak valid.`);
  return s;
};
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const phoneOk = (v) => /^(\+62|62|0)8\d{7,12}$/.test(String(v || '').replace(/[\s().-]/g, ''));
const stockOf = (d) => { const v = Number(d?.stock); return Number.isInteger(v) && v >= 0 ? v : 1; };
const siteUrl = () => {
  const u = String(process.env.SITE_URL || '').trim().replace(/\/$/, '');
  return /^https:\/\//i.test(u) ? u : 'https://gamon-space.vercel.app';
};
const adminMail = () => String(process.env.ADMIN_NOTIFY_EMAIL || OWNER_EMAIL).trim();
const deliveryFee = (item) => item?.ownerType === 'user' && item.deliveryEnabled === true
  ? Math.max(0, Number(item.deliveryFee) || 0)
  : 0;
const safeImg = (v) => { const s = String(v || ''); return /^https:\/\//i.test(s) || /^data:image\/(?:jpeg|png|webp);base64,/i.test(s) ? s : ''; };

async function mail(message, ctx) {
  try { await sendEmail(message); } catch (e) { console.warn('[rental] email dilewati:', ctx, e.message); }
}

/* ---------- tanggal (hari ke-N sejak 1970, zona WITA) ---------- */
const dayNum = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return NaN;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return NaN;
  return t / 86400000;
};
const dayStr = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const todayNum = () => Math.floor((Date.now() + 8 * 3600 * 1000) / 86400000);

const nowMin = () => Math.floor((Date.now() + 8 * 3600 * 1000) / 60000);
const minToDate = (m) => dayStr(Math.floor(m / 1440));
const minToTime = (m) => {
  const x = ((m % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const periodText = (o) => (o.priceUnit === 'hour'
  ? `${o.startDate} ${o.startTime || ''} s/d ${o.returnDate} ${o.returnTime || ''}`.replace(/\s+/g, ' ')
  : `${o.startDate} s/d ${o.returnDate}`);

// Rentang sewa dalam menit (WITA). Pesanan lama (hanya startDay/endDay) dikonversi otomatis.
const rangeOf = (o) => {
  const s = Number.isFinite(o?.startMin) ? o.startMin : Number(o?.startDay) * 1440;
  const e = Number.isFinite(o?.endMin) ? o.endMin : Number(o?.endDay) * 1440;
  return Number.isFinite(s) && Number.isFinite(e) ? [s, e] : null;
};

function parseRange(body, unit = 'day', minDuration = 1) {
  const u = UNITS[unit] || UNITS.day;
  const s = dayNum(body.startDate);
  const duration = Number(body.duration ?? body.days);
  if (!Number.isInteger(s)) throw err(400, 'invalid-date', 'Tanggal mulai tidak valid.');
  if (!Number.isInteger(duration) || duration < minDuration || duration > u.max) {
    throw err(400, 'invalid-duration', `Lama sewa harus ${minDuration} sampai ${u.max} ${u.label}.`);
  }
  let startMin = s * 1440;
  if (unit === 'hour') {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(body.startTime || ''));
    if (!m) throw err(400, 'invalid-time', 'Jam mulai tidak valid.');
    startMin += Number(m[1]) * 60 + Number(m[2]);
    if (startMin < nowMin() - 5) throw err(400, 'date-past', 'Waktu mulai sudah lewat.');
  } else if (s < todayNum()) {
    throw err(400, 'date-past', 'Tanggal mulai tidak boleh sudah lewat.');
  }
  if (s > todayNum() + MAX_ADVANCE_DAYS) throw err(400, 'date-far', `Tanggal mulai maksimal ${MAX_ADVANCE_DAYS} hari dari sekarang.`);
  const endMin = startMin + duration * u.minutes;
  return { startMin, endMin, duration, unit, days: Math.ceil((endMin - startMin) / 1440) };
}

const isLive = (o, now) => ACTIVE.includes(o.status) &&
  !(o.status === 'awaiting_confirmation' && Number(o.confirmExpiresAt || 0) <= now);

// Jumlah unit terpakai tertinggi pada rentang [s, e) dalam menit.
function peakLoad(orders, s, e, now, exclude = '') {
  const live = [];
  for (const o of orders) {
    if (o.orderCode === exclude || !isLive(o, now)) continue;
    const r = rangeOf(o);
    if (r && r[0] < e && s < r[1]) live.push({ s: r[0], e: r[1], q: Number(o.qty) || 0 });
  }
  const points = new Set([s]);
  live.forEach((o) => { if (o.s > s && o.s < e) points.add(o.s); });
  let peak = 0;
  for (const p of points) {
    let sum = 0;
    for (const o of live) if (o.s <= p && p < o.e) sum += o.q;
    if (sum > peak) peak = sum;
  }
  return peak;
}

function orderCode() {
  const d = new Date();
  const date = [String(d.getUTCFullYear()).slice(-2), String(d.getUTCMonth() + 1).padStart(2, '0'), String(d.getUTCDate()).padStart(2, '0')].join('');
  const a = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return `RM-${date}-${Array.from({ length: 6 }, () => a[crypto.randomInt(a.length)]).join('')}`;
}

function readAddress(profile) {
  const s = profile?.shipping || {};
  const lat = Number(s.latitude ?? profile?.latitude);
  const lng = Number(s.longitude ?? profile?.longitude);
  const a = {
    recipientName: clean(s.recipientName || profile?.name, 120),
    phone: clean(s.phone || profile?.phone, 40),
    address: clean(s.address || profile?.address, 300),
    city: clean(s.city, 100), district: clean(s.district, 100), village: clean(s.village, 100),
    note: clean(s.note, 300), latitude: lat, longitude: lng
  };
  const geoOk = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -4.3 && lat <= -1.2 && lng >= 114.3 && lng <= 116.8;
  if (!a.recipientName || !a.address || !a.city || !a.district || !geoOk || !phoneOk(a.phone)) {
    throw err(409, 'profile-incomplete', 'Untuk layanan antar, lengkapi alamat lengkap dan titik peta (Kalimantan Selatan) di Profil.');
  }
  return { ...a, province: 'Kalimantan Selatan', mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` };
}

async function sweepExpired(db) {
  const snap = await db.collection('rental_orders').where('status', '==', 'awaiting_confirmation').get();
  const now = Date.now();
  for (const d of snap.docs) {
    if (!(Number(d.data().confirmExpiresAt || 0) > 0 && Number(d.data().confirmExpiresAt) <= now)) continue;
    await db.runTransaction(async (tx) => {
      const cur = await tx.get(d.ref);
      const o = cur.data() || {};
      if (o.status !== 'awaiting_confirmation') return;
      tx.update(d.ref, {
        status: 'expired', updatedAt: now,
        statusHistory: [...(Array.isArray(o.statusHistory) ? o.statusHistory : []), { status: 'expired', at: now, by: 'system', note: 'Admin tidak mengonfirmasi dalam 24 jam.' }]
      });
    }).catch((e) => console.warn('[rental] sweep gagal:', d.id, e.message));
  }
}

/* ===================== PUBLIK ===================== */
async function publicItems(req, res) {
  const snap = await getAdminDb().collection('rental_items').get();
  const items = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
    .filter((d) => d.active !== false && (d.approvalStatus || 'approved') === 'approved')
    .map((d) => ({
      id: d.id, name: clean(d.name, 120), category: clean(d.category, 40) || 'lainnya',
      pricePerDay: Number(d.pricePerDay) || 0, priceUnit: unitOf(d), minDuration: minDurOf(d), stock: stockOf(d),
      imageUrl: safeImg((Array.isArray(d.images) && d.images[0]) || d.imageUrl),
      ratingSum: Number(d.ratingSum) || 0, ratingCount: Number(d.ratingCount) || 0,
      rentedCount: Number(d.rentedCount) || 0, createdAt: Number(d.createdAt) || 0,
      ownerType: d.ownerType === 'user' ? 'user' : 'official',
      ownerName: d.ownerType === 'user' ? clean(d.ownerName, 120) : '',
      ownerPhotoThumb: d.ownerType === 'user' ? safeImg(d.ownerPhotoThumb) : '',
      areaText: d.ownerType === 'user' ? clean(d.areaText, 120) : ''
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
  res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
  return res.status(200).json({ success: true, items });
}

// Dipakai nanti untuk index utama Gamon Space.
async function publicReviews(req, res) {
  const snap = await getAdminDb().collection('rental_reviews').orderBy('createdAt', 'desc').limit(30).get();
  const reviews = snap.docs.map((d) => {
    const r = d.data() || {};
    return { id: d.id, itemId: r.itemId || '', itemName: r.itemName || '', buyerName: r.buyerName || 'Penyewa', buyerPhotoUrl: r.buyerPhotoUrl || '', rating: r.rating, comment: r.comment || '', createdAt: r.createdAt || 0 };
  });
  res.setHeader('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=30');
  return res.status(200).json({ success: true, reviews });
}

async function check(req, res, claims) {
  const body = req.body || {};
  const itemId = safeId(body.itemId, 'Barang');
  const db = getAdminDb();
  const [itemSnap, ordersSnap] = await Promise.all([
    db.collection('rental_items').doc(itemId).get(),
    db.collection('rental_orders').where('itemId', '==', itemId).get()
  ]);
  if (!itemSnap.exists || itemSnap.data().active === false) throw err(404, 'not-found', 'Barang tidak ditemukan.');
  const item = itemSnap.data();
  if ((item.approvalStatus || 'approved') !== 'approved') throw err(404, 'not-found', 'Barang tidak ditemukan.');
  if (claims && item.ownerType === 'user' && item.ownerId === claims.uid) throw err(403, 'own-item', 'Kamu tidak dapat menyewa barang milik sendiri.');
  const unit = unitOf(item);
  const r = parseRange(body, unit, minDurOf(item));
  const stock = stockOf(item);
  const peak = peakLoad(ordersSnap.docs.map((d) => d.data()), r.startMin, r.endMin, Date.now());
  return res.status(200).json({ success: true, stock, available: Math.max(0, stock - peak), deliveryFee: deliveryFee(item), unit });
}
/* ===================== PEMBELI ===================== */
async function createOrder(req, res, claims) {
  const db = getAdminDb();
  const body = req.body || {};
  const pointsToUse = Number(body.pointsToUse || 0);
  if (!Number.isSafeInteger(pointsToUse) || pointsToUse < 0) throw err(400, 'invalid-points', 'Jumlah poin tidak valid.');
  const itemId = safeId(body.itemId, 'Barang');
  const qty = Number(body.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw err(400, 'invalid-qty', 'Jumlah unit tidak valid.');
  const handover = body.handover === 'delivery' ? 'delivery' : 'pickup';
  const note = clean(body.note, 300);
  const collateral = clean(body.collateral, 30);
  if (!COLLATERALS[collateral]) throw err(400, 'invalid-collateral', 'Pilih jenis jaminan identitas.');
  const collateralNote = clean(body.collateralNote, 80);
  if (collateral === 'lainnya' && collateralNote.length < 3) throw err(400, 'invalid-collateral', 'Sebutkan jenis identitas yang dijadikan jaminan.');
  await sweepExpired(db);

  const now = Date.now();
  const code = orderCode();
  const itemRef = db.collection('rental_items').doc(itemId);
  const profileRef = db.collection('marketplace_users').doc(claims.uid);
  const orderRef = db.collection('rental_orders').doc(code);

  const order = await db.runTransaction(async (tx) => {
    const [itemSnap, profileSnap, itemOrders, userOrders] = await Promise.all([
      tx.get(itemRef), tx.get(profileRef),
      tx.get(db.collection('rental_orders').where('itemId', '==', itemId)),
      tx.get(db.collection('rental_orders').where('userId', '==', claims.uid))
    ]);
    if (!itemSnap.exists || itemSnap.data().active === false || (itemSnap.data().approvalStatus || 'approved') !== 'approved') throw err(404, 'not-found', 'Barang tidak tersedia.');
    const item = itemSnap.data();
    const ownerType = item.ownerType === 'user' ? 'user' : 'official';
    const ownerId = ownerType === 'user' ? String(item.ownerId || '') : 'admin';
    if (ownerType === 'user' && ownerId === claims.uid) throw err(403, 'own-item', 'Kamu tidak dapat menyewa barang milik sendiri.');
    if (ownerType === 'user' && pointsToUse > 0) throw err(400, 'points-official-only', 'Poin hanya dapat digunakan untuk sewa barang resmi.');
    if (pointsToUse > 0) throw err(400, 'points-not-supported', 'Penukaran poin belum tersedia untuk sewa.');
    const ownerProfileSnap = ownerType === 'user'
      ? await tx.get(db.collection('marketplace_users').doc(ownerId))
      : null;
    const ownerProfile = ownerProfileSnap?.data() || {};
    if (ownerType === 'user' &&
        (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(ownerProfile.email || '')) ||
         !phoneOk(ownerProfile.phone || ownerProfile.shipping?.phone))) {
      throw err(409, 'owner-profile-incomplete', 'Pemilik perlu melengkapi email dan nomor WhatsApp sebelum barang dapat disewa.');
    }
    const unit = unitOf(item);
    const range = parseRange(body, unit, minDurOf(item));
    const stock = stockOf(item);
    const price = Number(item.pricePerDay);
    if (!Number.isSafeInteger(price) || price < 1) throw err(409, 'invalid-price', 'Harga barang belum diatur. Hubungi admin.');
    if (!collateralOptionsOf(item).includes(collateral)) throw err(409, 'collateral-not-accepted', 'Jenis jaminan ini tidak diterima untuk barang tersebut. Pilih jenis lain.');
    if (qty > stock) throw err(409, 'not-available', `Stok barang hanya ${stock} unit.`);

    const profile = profileSnap.exists ? profileSnap.data() || {} : {};
    const buyerName = clean(profile.name || claims.name, 120);
    const buyerPhone = clean(profile.phone || profile.shipping?.phone, 40);
    if (!buyerName || !phoneOk(buyerPhone)) throw err(409, 'profile-incomplete', 'Lengkapi nama dan nomor HP/WhatsApp yang valid di Profil.');
    let address = null;
    if (handover === 'delivery') address = readAddress(profile);
    else if (ownerType !== 'user') { try { address = readAddress(profile); } catch (e) { address = null; } }

    const activeCount = userOrders.docs.filter((d) => isLive(d.data(), now)).length;
    if (activeCount >= MAX_ACTIVE_PER_USER) throw err(409, 'too-many-active', `Maksimal ${MAX_ACTIVE_PER_USER} sewa aktif. Selesaikan atau batalkan dulu.`);

    const peak = peakLoad(itemOrders.docs.map((d) => d.data()), range.startMin, range.endMin, now);
    if (peak + qty > stock) throw err(409, 'not-available', `Pada waktu itu hanya tersedia ${Math.max(0, stock - peak)} unit.`);

    const rentAmount = price * qty * range.duration; // harga per satuan x unit x durasi
    const depositAmount = 0;
    if (handover === 'delivery' && ownerType === 'user' && item.deliveryEnabled !== true) throw err(409, 'delivery-unavailable', 'Pemilik tidak menyediakan layanan antar.');
    const fee = handover === 'delivery' ? deliveryFee(item) : 0;
    const data = {
      orderCode: code, userId: claims.uid,
      buyerName, buyerEmail: clean(claims.email, 180).toLowerCase(), buyerPhone,
      ownerType, ownerId, ownerName: ownerType === 'user' ? clean(item.ownerName, 120) : 'Rental Mantan',
      ...(ownerType === 'user' ? { ownerPhotoThumb: safeImg(item.ownerPhotoThumb) } : {}),
      itemId, itemName: clean(item.name, 120), qty, pricePerDay: price,
      priceUnit: unit, duration: range.duration, durationLabel: `${range.duration} ${UNITS[unit].label}`,
      startMin: range.startMin, endMin: range.endMin,
      startDate: minToDate(range.startMin), returnDate: minToDate(range.endMin),
      startTime: unit === 'hour' ? minToTime(range.startMin) : '',
      returnTime: unit === 'hour' ? minToTime(range.endMin) : '',
      startDay: Math.floor(range.startMin / 1440), endDay: Math.ceil(range.endMin / 1440), days: range.days,
      rentAmount, deliveryFee: fee, totalAmount: rentAmount + fee, depositAmount,
      cashDue: rentAmount + fee + depositAmount,
      handover, ...(address ? { address } : {}), note,
      collateral, collateralLabel: collateral === 'lainnya' ? collateralNote : COLLATERALS[collateral],
      collateralReturned: false,
      paymentMethod: 'COD', paymentStatus: 'COD_PENDING',
      status: 'awaiting_confirmation', confirmExpiresAt: now + CONFIRM_WINDOW_MS,
      pointsAwarded: false, pointsEarned: 0, extraFee: 0,
      statusHistory: [{ status: 'awaiting_confirmation', at: now, by: claims.uid }],
      createdAt: now, updatedAt: now
    };
    tx.create(orderRef, data);
    const threadId = `${claims.uid}__o_${code}`.replace(/[^A-Za-z0-9_-]/g, '_');
    tx.create(db.collection('rental_chats').doc(threadId), {
      buyerId: claims.uid, buyerName, buyerEmail: clean(claims.email, 180).toLowerCase(),
      ownerId, ownerName: data.ownerName, ownerType,
      participantIds: [claims.uid, ownerId || 'admin'],
      type: 'order', orderId: code, itemId, itemName: data.itemName,
      unreadForUser: 0, unreadForOwner: 0, unreadForAdmin: 0,
      createdAt: now, updatedAt: now
    });
    return data;
  });

  const ownerProfile = order.ownerType === 'user'
    ? await db.collection('marketplace_users').doc(order.ownerId).get()
    : null;
  const ownerEmail = String(ownerProfile?.data()?.email || '').trim().toLowerCase();
  const link = order.ownerType === 'user'
    ? `${siteUrl()}/user/rental/sewa-masuk.html`
    : `${siteUrl()}/admin/rental-orders.html`;
  await mail({
    to: order.ownerType === 'user' ? ownerEmail : adminMail(),
    subject: `Sewa baru ${code} - ${order.itemName}`,
    text: `Sewa baru ${code}\nBarang: ${order.itemName} x${qty}\nWaktu: ${periodText(order)} (${order.durationLabel})\nPenyewa: ${order.buyerName} (${order.buyerPhone})\nSerah terima: ${handover === 'delivery' ? 'Diantar' : 'Ambil di lokasi'}\nJaminan identitas: ${order.collateralLabel} (asli)\nTunai saat serah terima: Rp ${order.cashDue.toLocaleString('id-ID')}\nAdmin: ${link}`,
    html: `<p><b>Sewa baru ${esc(code)}</b></p><p>${esc(order.itemName)} x${qty}<br>${esc(periodText(order))} (${esc(order.durationLabel)})<br>Penyewa: ${esc(order.buyerName)} (${esc(order.buyerPhone)})<br>Serah terima: ${handover === 'delivery' ? 'Diantar' : 'Sepakati lokasi lewat chat'}<br>Jaminan identitas: ${esc(order.collateralLabel)} (asli)<br>Tunai saat serah terima: Rp ${order.cashDue.toLocaleString('id-ID')}</p><p><a href="${esc(link)}">Buka panel sewa</a></p>`
  }, code);
  return res.status(200).json({ success: true, orderId: code, orderCode: code, status: order.status });
}

async function myOrders(req, res, claims) {
  const db = getAdminDb();
  await sweepExpired(db);
  const snap = await db.collection('rental_orders').where('userId', '==', claims.uid).get();
  const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 100);
  return res.status(200).json({ success: true, orders });
}

async function cancelOrder(req, res, claims) {
  const code = safeId(req.body?.orderId, 'Kode sewa');
  const db = getAdminDb();
  const ref = db.collection('rental_orders').doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().userId !== claims.uid) throw err(404, 'not-found', 'Sewa tidak ditemukan.');
    const o = snap.data();
    if (!['awaiting_confirmation', 'confirmed'].includes(o.status)) throw err(409, 'invalid-state', 'Sewa ini tidak dapat dibatalkan lagi. Hubungi admin.');
    const now = Date.now();
    tx.update(ref, {
      status: 'cancelled', cancelledAt: now, updatedAt: now, cancellationNote: 'Dibatalkan penyewa.',
      statusHistory: [...(Array.isArray(o.statusHistory) ? o.statusHistory : []), { status: 'cancelled', at: now, by: claims.uid }]
    });
  });
  return res.status(200).json({ success: true, orderId: code });
}

async function submitReview(req, res, claims) {
  const code = safeId(req.body?.orderId, 'Kode sewa');
  const rating = Number(req.body?.rating);
  const comment = clean(req.body?.comment, 500);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw err(400, 'invalid-rating', 'Rating harus 1 sampai 5 bintang.');
  const db = getAdminDb();
  const orderRef = db.collection('rental_orders').doc(code);
  const reviewRef = db.collection('rental_reviews').doc(code); // 1 ulasan per sewa
  await db.runTransaction(async (tx) => {
    const [orderSnap, reviewSnap, profileSnap] = await Promise.all([tx.get(orderRef), tx.get(reviewRef), tx.get(db.collection('marketplace_users').doc(claims.uid))]);
    if (!orderSnap.exists || orderSnap.data().userId !== claims.uid) throw err(404, 'not-found', 'Sewa tidak ditemukan.');
    const o = orderSnap.data();
    if (o.status !== 'completed') throw err(409, 'not-completed', 'Ulasan hanya bisa dikirim setelah sewa selesai.');
    if (reviewSnap.exists) throw err(409, 'already-reviewed', 'Kamu sudah memberi ulasan untuk sewa ini.');
    const itemRef = db.collection('rental_items').doc(String(o.itemId));
    const itemSnap = await tx.get(itemRef);
    const p = profileSnap.exists ? profileSnap.data() || {} : {};
    const photo = String(p.photoThumbUrl || '');
    const now = Date.now();
    tx.create(reviewRef, {
      reviewId: code, orderId: code, orderCode: code, itemId: o.itemId, itemName: o.itemName, userId: claims.uid,
      ownerType: o.ownerType === 'user' ? 'user' : 'official', ownerId: o.ownerId || 'admin',
      buyerName: clean(p.name || o.buyerName || 'Penyewa', 120),
      buyerPhotoUrl: /^data:image\/(?:jpeg|png|webp);base64,/i.test(photo) && photo.length <= 60000 ? photo : '',
      rating, comment, createdAt: now, updatedAt: now
    });
    if (itemSnap.exists) tx.update(itemRef, { ratingSum: FieldValue.increment(rating), ratingCount: FieldValue.increment(1) });
  });
  return res.status(200).json({ success: true, reviewId: code });
}

async function notifyChat(req, res, claims) {
  const threadId = safeId(req.body?.threadId, 'threadId');
  const messageId = safeId(req.body?.messageId, 'messageId');
  const db = getAdminDb();
  const threadRef = db.collection('rental_chats').doc(threadId);
  const messageRef = threadRef.collection('messages').doc(messageId);
  const [t, m] = await Promise.all([threadRef.get(), messageRef.get()]);
  if (!t.exists || !m.exists) throw err(404, 'not-found', 'Percakapan tidak ditemukan.');
  const thread = t.data() || {}; const msg = m.data() || {};
  const isOwner = thread.ownerType === 'user' && String(thread.ownerId) === claims.uid;
  const isBuyer = String(thread.buyerId) === claims.uid;
  if ((!isOwner && !isBuyer) || String(msg.senderId) !== claims.uid ||
      msg.senderRole !== (isOwner ? 'owner' : 'user')) throw err(403, 'forbidden', 'Tidak diizinkan.');
  if (msg.emailNotifiedAt || Date.now() - Number(msg.createdAt || 0) > 10 * 60 * 1000) return res.status(200).json({ success: true, sent: false });
  const label = thread.itemName ? `Barang: ${clean(thread.itemName, 120)}` : thread.orderId ? `Sewa: ${clean(thread.orderId, 60)}` : 'Pertanyaan umum';
  const body = clean(msg.text, 1000);
  let recipient = adminMail();
  let link = `${siteUrl()}/admin/rental-chat.html?thread=${encodeURIComponent(threadId)}`;
  let recipientName = clean(thread.buyerName || 'Penyewa', 80);
  if (thread.ownerType === 'user') {
    if (isOwner) {
      recipient = String(thread.buyerEmail || '').trim().toLowerCase();
      if (thread.orderId) {
        const orderSnap = await db.collection('rental_orders').doc(String(thread.orderId)).get();
        if (orderSnap.exists) recipient = String(orderSnap.data()?.buyerEmail || recipient).trim().toLowerCase();
      }
      recipientName = clean(thread.ownerName || 'Pemilik', 80);
    } else {
      const ownerProfile = await db.collection('marketplace_users').doc(String(thread.ownerId)).get();
      recipient = String(ownerProfile.data()?.email || '').trim().toLowerCase();
      link = `${siteUrl()}/user/rental/chat.html?thread=${encodeURIComponent(threadId)}`;
    }
  }
  if (!recipient) throw err(409, 'recipient-unavailable', 'Email penerima belum tersedia.');
  await mail({
    to: recipient, subject: `Pesan baru Rental Mantan dari ${recipientName} - ${label}`,
    text: `${label}\n\n${body}\n\nBalas: ${link}`,
    html: `<p><b>${esc(label)}</b></p><p style="white-space:pre-wrap">${esc(body)}</p><p><a href="${esc(link)}">Buka & balas chat</a></p>`
  }, threadId);
  await messageRef.set({ emailNotifiedAt: Date.now() }, { merge: true });
  return res.status(200).json({ success: true, sent: true });
}

const ITEM_CATEGORIES = ['elektronik', 'kamera', 'outdoor', 'kendaraan', 'pesta', 'lainnya'];
const IMAGE_DATA_URL = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i;

function ownerProfileArea(profile) {
  const shipping = profile?.shipping || {};
  return [shipping.district, shipping.city].map((v) => clean(v, 60)).filter(Boolean).join(', ');
}

async function ownerSaveItem(req, res, claims) {
  const body = req.body || {};
  const itemId = body.itemId ? safeId(body.itemId, 'Barang') : '';
  const name = clean(body.name, 120);
  const category = clean(body.category, 40);
  const priceUnit = clean(body.priceUnit, 10);
  const pricePerDay = Number(body.pricePerDay);
  const minDuration = Number(body.minDuration);
  const stock = Number(body.stock);
  const description = clean(body.description, 2000);
  const collateralOptions = Array.isArray(body.collateralOptions)
    ? [...new Set(body.collateralOptions.filter((key) => COLLATERALS[key]))]
    : [];
  const images = Array.isArray(body.images) ? body.images : [];
  if (name.length < 2 || !ITEM_CATEGORIES.includes(category) ||
      !UNITS[priceUnit] || !Number.isSafeInteger(pricePerDay) || pricePerDay < 1 ||
      !Number.isInteger(minDuration) || minDuration < 1 || minDuration > UNITS[priceUnit].max ||
      !Number.isInteger(stock) || stock < 1 || stock > 99 ||
      !description || !collateralOptions.length) {
    throw err(400, 'invalid-item', 'Lengkapi nama, kategori, harga, satuan, minimal durasi, stok, jaminan, dan deskripsi barang.');
  }
  if (images.length > 3 || images.some((image) => typeof image !== 'string' || image.length > 150000 || !IMAGE_DATA_URL.test(image)) ||
      images.reduce((sum, image) => sum + image.length, 0) > 600000) {
    throw err(400, 'invalid-images', 'Maksimal 3 foto JPEG/WebP; tiap foto 150.000 karakter dan total 600.000 karakter.');
  }
  const deliveryEnabled = body.deliveryEnabled === true;
  const fee = Number(body.deliveryFee || 0);
  if (!Number.isSafeInteger(fee) || fee < 0 || fee > 100000000) throw err(400, 'invalid-fee', 'Ongkos antar tidak valid.');
  const db = getAdminDb();
  const ref = itemId ? db.collection('rental_items').doc(itemId) : db.collection('rental_items').doc();
  await db.runTransaction(async (tx) => {
    const profileRef = db.collection('marketplace_users').doc(claims.uid);
    const [existing, profile, owned] = await Promise.all([
      tx.get(ref),
      tx.get(profileRef),
      tx.get(db.collection('rental_items').where('ownerId', '==', claims.uid))
    ]);
    if (!profile.exists) throw err(409, 'profile-incomplete', 'Lengkapi profil sebelum menambahkan barang.');
    if (itemId && (!existing.exists || existing.data()?.ownerType !== 'user' || existing.data()?.ownerId !== claims.uid)) {
      throw err(404, 'not-found', 'Barang tidak ditemukan.');
    }
    if (!itemId && owned.size >= 10) throw err(409, 'item-limit', 'Maksimal 10 barang per akun.');
    const profileData = profile.data() || {};
    const now = Date.now();
    const data = {
      name, category, priceUnit, pricePerDay, minDuration, stock, description,
      collateralOptions, images, imageUrl: images[0] || '',
      ownerType: 'user', ownerId: claims.uid,
      ownerName: clean(profileData.name || claims.name, 120),
      ownerPhotoThumb: safeImg(profileData.photoThumbUrl),
      areaText: ownerProfileArea(profileData),
      deliveryEnabled, deliveryFee: deliveryEnabled ? fee : 0,
      approvalStatus: 'pending', approvalNote: '',
      active: true, updatedAt: now,
      ...(itemId ? {} : { createdAt: now, ratingSum: 0, ratingCount: 0, rentedCount: 0 })
    };
    if (itemId) tx.set(ref, data, { merge: true });
    else tx.create(ref, data);
  });
  return res.status(200).json({ success: true, itemId: ref.id, approvalStatus: 'pending' });
}

async function ownerMyItems(req, res, claims) {
  const snap = await getAdminDb().collection('rental_items').where('ownerId', '==', claims.uid).get();
  const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
  return res.status(200).json({ success: true, items });
}

async function ownerToggleItem(req, res, claims) {
  const id = safeId(req.body?.itemId, 'Barang');
  if (typeof req.body?.active !== 'boolean') throw err(400, 'invalid-active', 'Status aktif tidak valid.');
  const ref = getAdminDb().collection('rental_items').doc(id);
  await getAdminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data()?.ownerId !== claims.uid || snap.data()?.ownerType !== 'user') throw err(404, 'not-found', 'Barang tidak ditemukan.');
    tx.update(ref, { active: req.body.active, updatedAt: Date.now() });
  });
  return res.status(200).json({ success: true });
}

async function ownerDeleteItem(req, res, claims) {
  const id = safeId(req.body?.itemId, 'Barang');
  const db = getAdminDb();
  await sweepExpired(db);
  const ref = db.collection('rental_items').doc(id);
  await db.runTransaction(async (tx) => {
    const [item, orders] = await Promise.all([
      tx.get(ref), tx.get(db.collection('rental_orders').where('itemId', '==', id))
    ]);
    if (!item.exists || item.data()?.ownerId !== claims.uid || item.data()?.ownerType !== 'user') throw err(404, 'not-found', 'Barang tidak ditemukan.');
    if (orders.docs.some((d) => ACTIVE.includes(d.data()?.status))) throw err(409, 'active-rental', 'Barang tidak bisa dihapus saat masih ada sewa aktif.');
    tx.delete(ref);
  });
  return res.status(200).json({ success: true });
}

async function ownerOrders(req, res, claims) {
  await sweepExpired(getAdminDb());
  const snap = await getAdminDb().collection('rental_orders').where('ownerId', '==', claims.uid).get();
  const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 100);
  return res.status(200).json({ success: true, orders });
}

async function ownerUpdateOrder(req, res, claims) {
  const body = req.body || {};
  const code = safeId(body.orderId, 'Kode sewa');
  const target = clean(body.status, 30);
  const note = clean(body.note, 300);
  const extraFee = target === 'completed' ? Number(body.extraFee || 0) : 0;
  if (target === 'completed' && (!Number.isSafeInteger(extraFee) || extraFee < 0 || extraFee > 100000000)) {
    throw err(400, 'invalid-fee', 'Denda/biaya tambahan tidak valid.');
  }
  const out = await applyOrderStatus(getAdminDb(), code, target, {
    uid: claims.uid, email: clean(claims.email, 180), role: 'owner'
  }, { note, extraFee, ownerId: claims.uid });
  if (['confirmed', 'cancelled'].includes(target)) {
    const txt = target === 'confirmed'
      ? `Pemilik mengonfirmasi sewa ${code} (${out.itemName}). Tunai saat serah terima: Rp ${Number(out.cashDue || 0).toLocaleString('id-ID')}. Kontak pemilik: ${out.ownerPhone || '-'}${out.ownerAddress ? `; alamat: ${out.ownerAddress}` : ''}.`
      : `Sewa ${code} (${out.itemName}) dibatalkan pemilik.${note ? ` Catatan: ${note}` : ''}`;
    await mail({ to: out.buyerEmail, subject: `Rental Mantan - ${target === 'confirmed' ? 'sewa dikonfirmasi' : 'sewa dibatalkan'} ${code}`, text: txt, html: `<p>${esc(txt)}</p>` }, code);
  }
  return res.status(200).json({ success: true, message: 'Status sewa diperbarui.', pointsEarned: out.pointsEarned || 0 });
}

async function adminReviewItemAction(req, res, authResult) {
  const body = req.body || {};
  const id = safeId(body.itemId, 'Barang');
  const status = clean(body.status, 20);
  const note = clean(body.note, 500);
  if (!['approved', 'rejected'].includes(status)) throw err(400, 'invalid-review', 'Pilih setujui atau tolak.');
  const ref = getAdminDb().collection('rental_items').doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.ownerType !== 'user') throw err(404, 'not-found', 'Barang pengguna tidak ditemukan.');
  await ref.update({
    approvalStatus: status, approvalNote: note,
    active: status === 'approved',
    reviewedBy: clean(authResult?.claims?.email || OWNER_EMAIL, 180),
    reviewedAt: Date.now(), updatedAt: Date.now()
  });
  return res.status(200).json({ success: true });
}

export async function handleRentalAction(action, req, res, { requireBuyer }) {
  try {
    if (action === 'rental-public-items') return await publicItems(req, res);
    if (action === 'rental-public-reviews') return await publicReviews(req, res);
    if (req.method !== 'POST') return fail(res, 405, 'method-not-allowed', 'Method not allowed.');
    if (action === 'rental-check') {
      const token = String(req.headers?.authorization || '');
      let claims = null;
      if (/^Bearer\s+\S+/i.test(token)) {
        claims = await requireBuyer(req, res);
        if (!claims) return;
      }
      return await check(req, res, claims);
    }
    const claims = await requireBuyer(req, res);
    if (!claims) return;
    if (action.startsWith('rental-owner-') && String(claims.email || '').toLowerCase() === OWNER_EMAIL.toLowerCase()) {
      return fail(res, 403, 'admin-not-allowed', 'Aksi ini hanya tersedia untuk akun pengguna.');
    }
    if (action === 'rental-create-order') return await createOrder(req, res, claims);
    if (action === 'rental-my-orders') return await myOrders(req, res, claims);
    if (action === 'rental-cancel-order') return await cancelOrder(req, res, claims);
    if (action === 'rental-submit-review') return await submitReview(req, res, claims);
    if (action === 'rental-notify-chat') return await notifyChat(req, res, claims);
    if (action === 'rental-owner-save-item') return await ownerSaveItem(req, res, claims);
    if (action === 'rental-owner-my-items') return await ownerMyItems(req, res, claims);
    if (action === 'rental-owner-toggle-item') return await ownerToggleItem(req, res, claims);
    if (action === 'rental-owner-delete-item') return await ownerDeleteItem(req, res, claims);
    if (action === 'rental-owner-orders') return await ownerOrders(req, res, claims);
    if (action === 'rental-owner-update-order') return await ownerUpdateOrder(req, res, claims);
    return fail(res, 404, 'unknown-action', 'Aksi rental tidak dikenal.');
  } catch (error) {
    console.error('[rental] gagal:', { action, code: error.code || 'unknown', message: error.message });
    return fail(res, error.statusCode || 500, error.code || 'rental-failed', error.statusCode ? error.message : 'Permintaan rental gagal. Coba lagi.');
  }
}

/* ===================== ADMIN ===================== */
// Dipanggil dari api/admin/[action].js setelah requireAdmin() lolos.
export async function applyOrderStatus(db, code, target, actor, { note = '', extraFee = 0, ownerId = '', adminOverrideCancellation = false } = {}) {
  const orderRef = db.collection('rental_orders').doc(code);
  return db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) throw err(404, 'not-found', 'Sewa tidak ditemukan.');
    const order = orderSnap.data() || {};
    if (ownerId && (order.ownerType !== 'user' || order.ownerId !== ownerId)) throw err(404, 'not-found', 'Sewa tidak ditemukan.');
    const overrideCancel = adminOverrideCancellation && target === 'cancelled' && ACTIVE.includes(order.status);
    if (!(TRANSITIONS[order.status] || []).includes(target) && !overrideCancel) throw err(409, 'invalid-transition', `Status ${order.status} tidak dapat diubah menjadi ${target}.`);
    const now = Date.now();
    const itemRef = db.collection('rental_items').doc(String(order.itemId));
    const pointsRef = db.collection('marketplace_points').doc(String(order.userId));
    const recheck = target === 'confirmed' && Number(order.confirmExpiresAt || 0) <= now;
    const awardPoints = target === 'completed' && order.ownerType !== 'user';
    const pointRules = awardPoints ? await getPointRules() : null;
    const profileRef = target === 'confirmed' && order.ownerType === 'user'
      ? db.collection('marketplace_users').doc(String(order.ownerId))
      : null;
    const [itemSnap, pointsSnap, othersSnap, ownerProfileSnap] = await Promise.all([
      tx.get(itemRef),
      awardPoints ? tx.get(pointsRef) : Promise.resolve(null),
      recheck ? tx.get(db.collection('rental_orders').where('itemId', '==', order.itemId)) : Promise.resolve(null),
      profileRef ? tx.get(profileRef) : Promise.resolve(null)
    ]);
    if (recheck) {
      const stock = itemSnap.exists ? stockOf(itemSnap.data()) : 0;
      const [rs, re] = rangeOf(order) || [0, 0];
      const peak = peakLoad(othersSnap.docs.map((d) => d.data()), rs, re, now, code);
      if (peak + Number(order.qty) > stock) throw err(409, 'not-available', 'Stok pada tanggal itu sudah terisi pesanan lain. Sewa tidak bisa dikonfirmasi.');
    }
    const actorLabel = clean(actor?.email || actor?.uid || OWNER_EMAIL, 180);
    const update = {
      status: target, updatedAt: now, updatedBy: actorLabel,
      statusHistory: [...(Array.isArray(order.statusHistory) ? order.statusHistory : []), { status: target, at: now, by: actorLabel, ...(note ? { note } : {}) }]
    };
    if (target === 'confirmed') {
      update.confirmedAt = now;
      update.confirmExpiresAt = 0;
      if (order.ownerType === 'user') {
        const profile = ownerProfileSnap?.data() || {};
        const shipping = profile.shipping || {};
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(profile.email || '')) ||
            !phoneOk(profile.phone || shipping.phone)) {
          throw err(409, 'owner-profile-incomplete', 'Lengkapi email dan nomor WhatsApp di Profil sebelum mengonfirmasi sewa.');
        }
        update.ownerEmail = clean(profile.email, 180).toLowerCase();
        update.ownerPhone = clean(profile.phone || shipping.phone, 40);
        update.ownerAddress = [
          shipping.address || profile.address,
          shipping.village, shipping.district || profile.district,
          shipping.city || profile.city
        ].map((v) => clean(v, 120)).filter(Boolean).join(', ');
      }
    }
    if (target === 'ongoing') { update.pickedUpAt = now; update.paymentStatus = 'PAID'; update.paidAt = now; }
    if (target === 'cancelled') { update.cancelledAt = now; update.paymentStatus = 'UNPAID'; if (note) update.cancellationNote = note; }
    if (target === 'completed') {
      update.returnedAt = now; update.completedAt = now; update.extraFee = extraFee; update.collateralReturned = true;
      if (Number(order.depositAmount) > 0) update.depositReturned = true;
      update.finalAmount = Number(order.totalAmount || 0) + extraFee;
      if (awardPoints) {
        const earn = calcEarn(order.rentAmount, pointRules);
        if (!order.pointsAwarded && earn > 0) {
          const p = pointsSnap?.exists ? pointsSnap.data() || {} : {};
          const bal = Number.isSafeInteger(p.balance) && p.balance >= 0 ? p.balance : 0;
          const te = Number.isSafeInteger(p.totalEarned) && p.totalEarned >= 0 ? p.totalEarned : 0;
          tx.set(pointsRef, { balance: bal + earn, totalEarned: te + earn, updatedAt: now }, { merge: true });
          tx.create(pointsRef.collection('history').doc(), { type: 'rental', amount: earn, orderId: code, note: `Poin dari sewa ${code}.`, createdAt: now });
          update.pointsAwarded = true; update.pointsEarned = earn;
        }
      }
      if (itemSnap.exists) tx.update(itemRef, { rentedCount: FieldValue.increment(Number(order.qty) || 1), updatedAt: now });
    }
    tx.update(orderRef, update);
    return { ...order, ...update };
  });
}

export async function adminUpdateOrderStatus(req, res, authResult) {
  try {
    const body = req.body || {};
    const code = safeId(body.orderId, 'Kode sewa');
    const target = clean(body.status, 30);
    const note = clean(body.note, 300);
    const email = clean(authResult?.claims?.email || OWNER_EMAIL, 180);
    const extraFee = target === 'completed' ? Number(body.extraFee || 0) : 0;
    if (target === 'completed' && (!Number.isSafeInteger(extraFee) || extraFee < 0 || extraFee > 100000000)) {
      throw err(400, 'invalid-fee', 'Denda/biaya tambahan tidak valid.');
    }
    const db = getAdminDb();
    const orderSnap = await db.collection('rental_orders').doc(code).get();
    const userOrder = orderSnap.exists && orderSnap.data()?.ownerType === 'user';
    if (userOrder && target !== 'cancelled') {
      throw err(403, 'admin-user-rental-readonly', 'Admin hanya dapat membatalkan sewa barang pengguna.');
    }
    const out = await applyOrderStatus(db, code, target, { uid: authResult?.uid, email, role: 'admin' }, {
      note, extraFee, adminOverrideCancellation: Boolean(userOrder)
    });
    if (['confirmed', 'cancelled'].includes(target)) {
      const txt = target === 'confirmed'
        ? `Sewa ${code} (${out.itemName}) dikonfirmasi. Waktu sewa ${periodText(out)}. Siapkan uang tunai Rp ${Number(out.cashDue || 0).toLocaleString('id-ID')} dan bawa ${out.collateralLabel || 'identitas'} ASLI sebagai jaminan (dikembalikan saat barang kembali).`
        : `Sewa ${code} (${out.itemName}) dibatalkan oleh admin.${note ? ` Catatan: ${note}` : ''}`;
      await mail({ to: out.buyerEmail, subject: `Rental Mantan - ${target === 'confirmed' ? 'sewa dikonfirmasi' : 'sewa dibatalkan'} ${code}`, text: txt, html: `<p>${esc(txt)}</p>` }, code);
    }
    return res.status(200).json({ success: true, message: 'Status sewa diperbarui.', pointsEarned: out.pointsEarned || 0 });
  } catch (error) {
    console.error('[rental admin] gagal:', { code: error.code || 'unknown', message: error.message });
    return fail(res, error.statusCode || 500, error.code || 'rental-admin-failed', error.statusCode ? error.message : 'Gagal memperbarui sewa.');
  }
}

export async function adminReviewItem(req, res, authResult) {
  try {
    if (req.method !== 'POST') return fail(res, 405, 'method-not-allowed', 'Method not allowed.');
    return await adminReviewItemAction(req, res, authResult);
  } catch (error) {
    console.error('[rental admin] review barang gagal:', { code: error.code || 'unknown', message: error.message });
    return fail(res, error.statusCode || 500, error.code || 'rental-admin-failed', error.statusCode ? error.message : 'Gagal meninjau barang.');
  }
}
