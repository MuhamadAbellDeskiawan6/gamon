import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from './firebase-admin.js';
import { sendEmail } from './marketplace-orders.js';
import { getPointRules, activeMultiplier } from './points.js';
import { getSiteUrl } from './site-url.js';

export const ADOPSI_POINTS = { adopterD7: 300, adopterD30: 700, ownerD7: 400, review: 50 };

const OWNER_EMAIL = 'muhamadabelldeskiawan@gmail.com';
const SPECIES = new Set(['kucing', 'anjing', 'kelinci', 'burung', 'hamster', 'ikan', 'reptil', 'lainnya']);
const SEX = new Set(['jantan', 'betina', 'tidak_diketahui']);
const PET_ACTIVE = ['submitted', 'interview'];
const ACTIVE_APPLICATION = ['submitted', 'interview', 'approved'];
const HANDOVER_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const KALSEL_CITIES = new Set([
  'Kota Banjarmasin', 'Kota Banjarbaru', 'Kabupaten Banjar', 'Kabupaten Barito Kuala',
  'Kabupaten Tanah Laut', 'Kabupaten Tapin', 'Kabupaten Hulu Sungai Selatan',
  'Kabupaten Hulu Sungai Tengah', 'Kabupaten Hulu Sungai Utara', 'Kabupaten Tabalong',
  'Kabupaten Tanah Bumbu', 'Kabupaten Balangan', 'Kabupaten Kotabaru'
]);

const err = (statusCode, code, message) => Object.assign(new Error(message), { statusCode, code });
const fail = (res, status, code, message) => res.status(status).json({ success: false, code, message });
const clean = (v, max = 500) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeId = (v, label = 'ID') => {
  const s = clean(v, 120);
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(s)) throw err(400, 'invalid-id', `${label} tidak valid.`);
  return s;
};
const safeImg = (v) => {
  const s = String(v || '');
  return /^https:\/\//i.test(s) || /^data:image\/(?:jpeg|png|webp);base64,/i.test(s) ? s : '';
};
const phoneOk = (v) => /^(\+62|62|0)8\d{7,12}$/.test(String(v || '').replace(/[\s().-]/g, ''));
const phoneNorm = (v) => {
  const d = String(v || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) return `62${d.slice(1)}`;
  return d.startsWith('62') ? d : `62${d}`;
};
const siteUrl = () => getSiteUrl();
const adminMail = () => String(process.env.ADMIN_NOTIFY_EMAIL || OWNER_EMAIL).trim();
const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const distMeters = (aLat, aLng, bLat, bLng) => {
  const rad = (x) => x * Math.PI / 180;
  const R = 6371000;
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

async function mail(message, ctx) {
  try { await sendEmail(message); } catch (e) { console.warn('[adopsi] email dilewati:', ctx, e.message); }
}

function applicationCode() {
  const d = new Date();
  const date = [
    String(d.getUTCFullYear()).slice(-2),
    String(d.getUTCMonth() + 1).padStart(2, '0'),
    String(d.getUTCDate()).padStart(2, '0')
  ].join('');
  const a = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return `AM-${date}-${Array.from({ length: 6 }, () => a[crypto.randomInt(a.length)]).join('')}`;
}

function readProfileAddress(profile) {
  const s = profile?.shipping || {};
  const lat = Number(s.latitude ?? profile?.latitude);
  const lng = Number(s.longitude ?? profile?.longitude);
  const address = {
    recipientName: clean(s.recipientName || profile?.name, 120),
    phone: clean(s.phone || profile?.phone, 40),
    address: clean(s.address || profile?.address, 300),
    city: clean(s.city || profile?.city, 100),
    district: clean(s.district || profile?.district, 100),
    village: clean(s.village || profile?.village, 100),
    latitude: lat,
    longitude: lng
  };
  const geoOk = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -4.3 && lat <= -1.2 && lng >= 114.3 && lng <= 116.8;
  if (!address.recipientName || !address.address || !KALSEL_CITIES.has(address.city) || !address.district || !geoOk || !phoneOk(address.phone)) {
    throw err(409, 'profile-incomplete', 'Lengkapi nama, nomor HP/WhatsApp, alamat Kalsel, dan titik peta di Profil.');
  }
  return address;
}

async function sweepExpired(db) {
  const snap = await db.collection('adopsi_applications').where('status', '==', 'approved').get();
  const now = Date.now();
  for (const d of snap.docs) {
    const app = d.data() || {};
    if (Number(app.meetupExpiresAt || 0) > now) continue;
    await db.runTransaction(async (tx) => {
      const cur = await tx.get(d.ref);
      if (!cur.exists) return;
      const o = cur.data() || {};
      if (o.status !== 'approved') return;
      tx.update(d.ref, {
        status: 'expired', updatedAt: now,
        statusHistory: [...(Array.isArray(o.statusHistory) ? o.statusHistory : []),
          { status: 'expired', at: now, by: 'system', note: 'Serah terima tidak dilakukan dalam 7 hari.' }]
      });
      if (o.petId) tx.update(db.collection('adopsi_pets').doc(String(o.petId)), {
        status: 'available', updatedAt: now
      });
    }).catch((e) => console.warn('[adopsi] sweep gagal:', d.id, e.message));
  }
}

async function publicPets(req, res) {
  const db = getAdminDb();
  await sweepExpired(db);
  let snap = await db.collection('adopsi_pets').get();
  const limit = Math.min(100, Math.max(1, Number(req.query?.limit || 100)));
  const species = clean(req.query?.species, 30);
  const city = clean(req.query?.city, 100);
  const sex = clean(req.query?.sex, 30);
  const pets = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((p) => p.active === true && p.approvalStatus === 'approved' && p.status === 'available')
    .filter((p) => !species || p.species === species)
    .filter((p) => !city || p.city === city)
    .filter((p) => !sex || p.sex === sex)
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, limit);
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({ success: true, data: pets });
}

async function publicPet(req, res) {
  const petId = safeId(req.query?.id, 'Hewan');
  const snap = await getAdminDb().collection('adopsi_pets').doc(petId).get();
  if (!snap.exists) return fail(res, 404, 'not-found', 'Hewan tidak ditemukan.');
  const pet = snap.data() || {};
  if (pet.active !== true || pet.approvalStatus !== 'approved' || pet.status !== 'available') {
    return fail(res, 404, 'not-found', 'Hewan tidak tersedia.');
  }
  const data = {
    id: snap.id,
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    sex: pet.sex,
    ageMonths: pet.ageMonths,
    description: pet.description,
    healthNote: pet.healthNote,
    vaccinated: pet.vaccinated,
    sterilized: pet.sterilized,
    areaText: pet.areaText,
    city: pet.city,
    rehomingFee: pet.rehomingFee,
    ownerType: pet.ownerType,
    size: pet.size,
    temperament: Array.isArray(pet.temperament) ? pet.temperament : [],
    requirements: pet.requirements,
    ownerId: pet.ownerId,
    images: Array.isArray(pet.images) ? pet.images.filter(Boolean).slice(0, 3) : [],
    imageUrl: pet.imageUrl || pet.images?.[0] || ''
  };
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({ success: true, pet: data });
}

async function publicReviews(req, res) {
  const petId = clean(req.query?.petId, 120);
  const snap = await getAdminDb().collection('adopsi_reviews').get();
  const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => !petId || r.petId === petId)
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    .slice(0, 100);
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({ success: true, data });
}

async function petSave(req, res, claims) {
  const body = req.body || {};
  const petId = body.petId ? safeId(body.petId, 'Hewan') : getAdminDb().collection('adopsi_pets').doc().id;
  const name = clean(body.name, 120), breed = clean(body.bbreed || body.breed, 120);
  const species = clean(body.species, 30);
  if (!SPECIES.has(species)) throw err(400, 'invalid-species', 'Jenis hewan tidak valid.');
  if (!['kucing', 'anjing', 'kelinci', 'burung', 'hamster', 'ikan', 'reptil'].includes(species) && species !== 'lainnya') {
    throw err(400, 'protected-animal', 'Satwa liar dilindungi tidak boleh diajukan untuk adopsi.');
  }
  const sex = clean(body.sex, 30);
  if (!SEX.has(sex)) throw err(400, 'invalid-sex', 'Jenis kelamin hewan tidak valid.');
  const ageMonths = Number(body.ageMonths), rehomingFee = Number(body.rehomingFee || 0);
  if (!Number.isInteger(ageMonths) || ageMonths < 0 || ageMonths > 360) throw err(400, 'invalid-age', 'Umur hewan tidak valid.');
  if (!Number.isSafeInteger(rehomingFee) || rehomingFee < 0 || rehomingFee > 150000) throw err(400, 'invalid-fee', 'Biaya rehoming maksimal Rp 150.000.');
  const description = clean(body.description, 2000), healthNote = clean(body.healthNote, 1000), requirements = clean(body.requirements, 500);
  const reasonRehoming = clean(body.reasonRehoming, 500);
  if (name.length < 2 || description.length < 10 || reasonRehoming.length < 5) throw err(400, 'invalid-pet', 'Nama, deskripsi, dan alasan rehoming belum lengkap.');
  if (body.confirmNonProtected !== true) throw err(400, 'protected-confirm-required', 'Centang pernyataan bahwa hewan bukan satwa dilindungi dan tidak diperjualbelikan.');
  const city = clean(body.city, 100), district = clean(body.district, 100), areaText = clean(body.areaText, 300);
  if (!KALSEL_CITIES.has(city) || !district) throw err(400, 'invalid-area', 'Pilih wilayah layanan Kalimantan Selatan.');
  const lat = Number(body.lat), lng = Number(body.lng);
  const geoOk = Number.isFinite(lat) && Number.isFinite(lng) && lat >= -4.3 && lat <= -1.2 && lng >= 114.3 && lng <= 116.8;
  if (!geoOk) throw err(400, 'invalid-map', 'Titik peta hewan harus berada di Kalimantan Selatan.');
  const images = Array.isArray(body.images) ? body.images.map(safeImg).filter(Boolean).slice(0, 3) : [];
  if (images.length < 1) throw err(400, 'photo-required', 'Minimal satu foto hewan wajib ada.');
  if (images.some((v) => v.length > 150000) || images.reduce((n, v) => n + v.length, 0) > 600000) {
    throw err(400, 'photo-too-large', 'Ukuran foto melebihi batas.');
  }
  const db = getAdminDb();
  const ref = db.collection('adopsi_pets').doc(petId);
  const now = Date.now();
  const out = await db.runTransaction(async (tx) => {
    const cur = await tx.get(ref);
    if (petId && cur.exists && cur.data().ownerId !== claims.uid) throw err(403, 'not-owner', 'Hewan bukan milik Anda.');
    if (!cur.exists) {
      const all = await tx.get(db.collection('adopsi_pets').where('ownerId', '==', claims.uid));
      const activeCount = all.docs.filter((d) => d.data().active !== false && d.data().approvalStatus !== 'rejected').length;
      if (activeCount >= 10) throw err(409, 'limit-pets', 'Maksimal 10 hewan aktif per akun.');
    }
    const profile = (await tx.get(db.collection('marketplace_users').doc(claims.uid))).data() || {};
    const data = {
      name, species, breed, sex, ageMonths, size: clean(body.size, 40), color: clean(body.color, 80),
      description, healthNote, vaccinated: body.vaccinated === true, sterilized: body.sterilized === true,
      temperament: Array.isArray(body.temperament) ? body.temperament.map((v) => clean(v, 40)).filter(Boolean).slice(0, 10) : [],
      requirements, images, imageUrl: images[0] || '', ownerType: 'user', ownerId: claims.uid,
      ownerName: clean(profile.name || claims.name, 120), ownerPhotoThumb: safeImg(profile.photoUrl),
      areaText, city, district, lat, lng, rehomingFee, reasonRehoming,
      status: 'available', approvalStatus: 'pending', approvalNote: '',
      active: false, createdAt: cur.exists ? Number(cur.data().createdAt || now) : now, updatedAt: now, viewCount: cur.exists ? Number(cur.data().viewCount || 0) : 0
    };
    tx.set(ref, data, { merge: true });
    return data;
  });
  return res.status(200).json({ success: true, petId, pet: out });
}

async function myPets(req, res, claims) {
  const snap = await getAdminDb().collection('adopsi_pets').where('ownerId', '==', claims.uid).get();
  const data = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)).slice(0, 100);
  return res.status(200).json({ success: true, data });
}

async function petToggle(req, res, claims) {
  const body = req.body || {}, petId = safeId(body.petId, 'Hewan');
  const db = getAdminDb(), ref = db.collection('adopsi_pets').doc(petId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().ownerId !== claims.uid) throw err(404, 'not-found', 'Hewan tidak ditemukan.');
    const p = snap.data();
    if (p.status === 'reserved' || p.status === 'adopted') throw err(409, 'pet-unavailable', 'Hewan sedang/adopsi tidak dapat dinonaktifkan.');
    tx.update(ref, { active: body.active !== false, status: body.active === false ? 'withdrawn' : 'available', approvalStatus: body.active === false ? p.approvalStatus : 'pending', updatedAt: Date.now() });
  });
  return res.status(200).json({ success: true });
}

async function petDelete(req, res, claims) {
  const petId = safeId(req.body?.petId, 'Hewan'), db = getAdminDb(), ref = db.collection('adopsi_pets').doc(petId);
  const snap = await ref.get();
  if (!snap.exists || snap.data().ownerId !== claims.uid) throw err(404, 'not-found', 'Hewan tidak ditemukan.');
  const apps = await db.collection('adopsi_applications').where('petId', '==', petId).get();
  if (apps.docs.some((d) => ACTIVE_APPLICATION.includes(d.data().status))) throw err(409, 'active-application', 'Hewan masih memiliki pengajuan aktif.');
  await ref.delete();
  return res.status(200).json({ success: true });
}

async function apply(req, res, claims) {
  const body = req.body || {}, petId = safeId(body.petId, 'Hewan');
  const db = getAdminDb(), petRef = db.collection('adopsi_pets').doc(petId);
  const profileRef = db.collection('marketplace_users').doc(claims.uid);
  const code = applicationCode();
  const appRef = db.collection('adopsi_applications').doc(code);
  const now = Date.now();
  const app = await db.runTransaction(async (tx) => {
    const [petSnap, profileSnap, petApps, userApps] = await Promise.all([
      tx.get(petRef), tx.get(profileRef),
      tx.get(db.collection('adopsi_applications').where('petId', '==', petId)),
      tx.get(db.collection('adopsi_applications').where('applicantId', '==', claims.uid))
    ]);
    if (!petSnap.exists) throw err(404, 'not-found', 'Hewan tidak ditemukan.');
    const pet = petSnap.data() || {};
    if (pet.active !== true || pet.approvalStatus !== 'approved' || pet.status !== 'available') throw err(409, 'pet-unavailable', 'Hewan tidak tersedia untuk adopsi.');
    if (pet.ownerId === claims.uid) throw err(403, 'self-adoption', 'Pemilik tidak dapat mengajukan adopsi terhadap hewannya sendiri.');
    const profile = profileSnap.exists ? profileSnap.data() || {} : {};
    const address = readProfileAddress(profile);
    if (String(profile.email || claims.email || '').trim().toLowerCase() === String(pet.ownerEmail || '').trim().toLowerCase()) {
      throw err(403, 'self-adoption', 'Anda tidak dapat mengadopsi hewan milik akun yang sama.');
    }
    if (pet.ownerType === 'user') {
      const ownerProfile = (await tx.get(db.collection('marketplace_users').doc(String(pet.ownerId)))).data() || {};
      const ownerAddress = readProfileAddress(ownerProfile);
      const ownerEmail = String(ownerProfile.email || pet.ownerEmail || '').trim().toLowerCase();
      const applicantEmail = String(profile.email || claims.email || '').trim().toLowerCase();
      if (applicantEmail === ownerEmail ||
          phoneNorm(address.phone) === phoneNorm(ownerAddress.phone) ||
          distMeters(address.latitude, address.longitude, ownerAddress.latitude, ownerAddress.longitude) < 100) {
        throw err(403, 'self-adoption', 'Pengajuan ditolak: data pelamar sama atau terlalu dekat dengan pemilik.');
      }
    }
    const form = body.form || {};
    const housing = clean(form.housing, 30);
    if (!['rumah_sendiri', 'kontrakan', 'kos'].includes(housing)) throw err(400, 'invalid-housing', 'Status tempat tinggal tidak valid.');
    if (form.housingAllowsPets !== true || form.householdAgree !== true) throw err(400, 'housing-required', 'Konfirmasikan izin hewan dan persetujuan rumah tangga.');
    const whyAdopt = clean(form.whyAdopt, 600), experience = clean(form.experience, 500), otherPets = clean(form.otherPets, 300);
    const dailyHours = Number(form.dailyHours);
    if (whyAdopt.length < 30 || !Number.isFinite(dailyHours) || dailyHours < 0 || dailyHours > 24) {
      throw err(400, 'invalid-form', 'Alasan adopsi minimal 30 karakter dan waktu harian harus valid.');
    }
    const commitments = form.commitments || {};
    const commitmentKeys = ['food', 'vet', 'noAbandon', 'noSell', 'allowHomeVisit', 'allowFollowUp'];
    if (!commitmentKeys.every((k) => commitments[k] === true)) throw err(400, 'commitment-required', 'Semua komitmen wajib dicentang.');
    const activePetApps = petApps.docs.filter((d) => PET_ACTIVE.includes(d.data().status)).length;
    if (activePetApps >= 5) throw err(409, 'application-limit', 'Hewan ini sudah memiliki 5 pengajuan aktif.');
    const activeUserApps = userApps.docs.filter((d) => ACTIVE_APPLICATION.includes(d.data().status)).length;
    if (activeUserApps >= 2) throw err(409, 'too-many-applications', 'Maksimal 2 pengajuan aktif per pelamar.');
    const allApps = petApps.docs.map((d) => d.data());
    const suspect = allApps.some((d) => d.ownerId === pet.ownerId && phoneNorm(d.applicantPhone) === phoneNorm(address.phone));
    const data = {
      petId, petName: clean(pet.name, 120), petImage: safeImg(pet.imageUrl),
      ownerId: String(pet.ownerId || 'admin'), ownerType: pet.ownerType === 'user' ? 'user' : 'official',
      ownerName: clean(pet.ownerName, 120),
      applicantId: claims.uid, applicantName: address.recipientName,
      applicantEmail: clean(claims.email, 180).toLowerCase(), applicantPhone: address.phone,
      address,
      form: { housing, housingAllowsPets: true, householdAgree: true, experience, otherPets, dailyHours, whyAdopt, commitments },
      suspect,
      status: 'submitted', statusHistory: [{ status: 'submitted', at: now, by: claims.uid }],
      meetup: null, meetupExpiresAt: 0, handoverHash: '', handoverAttempts: 0, handoverLockedUntil: 0,
      handoverConfirmedByApplicant: false, handoverConfirmedByOwner: false,
      followUps: {}, pointsAwarded: {}, completedAt: 0,
      createdAt: now, updatedAt: now
    };
    tx.create(appRef, data);
    return data;
  });
  const ownerProfile = app.ownerType === 'user' ? await db.collection('marketplace_users').doc(app.ownerId).get() : null;
  const ownerEmail = String(ownerProfile?.data()?.email || '').trim();
  await mail({
    to: app.ownerType === 'user' ? ownerEmail : adminMail(),
    subject: `Pengajuan adopsi baru ${code} - ${app.petName}`,
    text: `Ada pengajuan adopsi baru ${code} untuk ${app.petName}. Pelamar: ${app.applicantName}.`,
    html: `<p>Pengajuan adopsi baru <b>${esc(code)}</b> untuk <b>${esc(app.petName)}</b>.</p><p><a href="${esc(siteUrl())}/user/adopsi/pengajuan-masuk.html">Buka pengajuan</a></p>`
  }, code);
  return res.status(200).json({ success: true, applicationCode: code, status: app.status });
}

async function myApplications(req, res, claims) {
  await sweepExpired(getAdminDb());
  const snap = await getAdminDb().collection('adopsi_applications').where('applicantId', '==', claims.uid).get();
  const data = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 100);
  return res.status(200).json({ success: true, data });
}

async function ownerApplications(req, res, claims) {
  await sweepExpired(getAdminDb());
  const snap = await getAdminDb().collection('adopsi_applications').where('ownerId', '==', claims.uid).get();
  const data = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 100);
  return res.status(200).json({ success: true, data });
}

async function cancel(req, res, claims) {
  const code = safeId(req.body?.applicationCode, 'Kode pengajuan');
  const db = getAdminDb(), ref = db.collection('adopsi_applications').doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
    const app = snap.data();
    if (app.applicantId !== claims.uid) throw err(403, 'not-applicant', 'Anda bukan pelamar pengajuan ini.');
    if (['completed', 'cancelled', 'rejected', 'expired'].includes(app.status)) throw err(409, 'invalid-transition', 'Pengajuan tidak dapat dibatalkan.');
    tx.update(ref, { status: 'cancelled', updatedAt: Date.now(), statusHistory: [...(app.statusHistory || []), { status: 'cancelled', at: Date.now(), by: claims.uid }] });
  });
  return res.status(200).json({ success: true });
}

async function ownerUpdate(req, res, claims) {
  const body = req.body || {}, code = safeId(body.applicationCode, 'Kode pengajuan'), target = clean(body.status, 30);
  if (!['interview', 'rejected', 'approved', 'confirm-handover'].includes(target)) throw err(400, 'invalid-transition', 'Status tidak valid.');
  if (target === 'confirm-handover') {
    await confirmHandover(req, res, claims);
    return;
  }
  const db = getAdminDb(), ref = db.collection('adopsi_applications').doc(code);
  let handoverCode = '';
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
    const app = snap.data();
    if (app.ownerId !== claims.uid) throw err(403, 'not-owner', 'Anda bukan pemilik hewan.');
    const now = Date.now();
    if (target === 'interview') {
      if (app.status !== 'submitted') throw err(409, 'invalid-transition', 'Pengajuan belum bisa lanjut ke tanya jawab.');
      tx.update(ref, { status: 'interview', updatedAt: now, statusHistory: [...(app.statusHistory || []), { status: 'interview', at: now, by: claims.uid }] });
      tx.set(db.collection('adopsi_chats').doc(code), {
        applicantId: app.applicantId, applicantName: app.applicantName,
        ownerId: app.ownerId, ownerName: app.ownerName,
        participantIds: [app.applicantId, app.ownerId],
        applicationCode: code, petId: app.petId, petName: app.petName,
        unreadForUser: 0, unreadForOwner: 0, unreadForAdmin: 0,
        createdAt: now, updatedAt: now
      }, { merge: true });
      return;
    }
    if (target === 'rejected') {
      if (!['submitted', 'interview'].includes(app.status)) throw err(409, 'invalid-transition', 'Pengajuan tidak dapat ditolak.');
      tx.update(ref, { status: 'rejected', rejectionNote: clean(body.note, 500), updatedAt: now, statusHistory: [...(app.statusHistory || []), { status: 'rejected', at: now, by: claims.uid, note: clean(body.note, 500) }] });
      return;
    }
    if (!['submitted', 'interview'].includes(app.status)) throw err(409, 'invalid-transition', 'Pengajuan belum dapat dipilih.');
    const place = clean(body.place, 300), note = clean(body.note, 500);
    const at = Number(body.at);
    if (!place || !Number.isFinite(at) || at <= now) throw err(400, 'invalid-meetup', 'Lokasi dan waktu serah terima harus lengkap.');
    const petRef = db.collection('adopsi_pets').doc(String(app.petId));
    const petSnap = await tx.get(petRef);
    if (!petSnap.exists || petSnap.data().status !== 'available') throw err(409, 'pet-unavailable', 'Hewan sudah dipilih pelamar lain.');
    const others = await tx.get(db.collection('adopsi_applications').where('petId', '==', app.petId));
    handoverCode = String(crypto.randomInt(100000, 1000000));
    tx.update(petRef, { status: 'reserved', updatedAt: now });
    tx.update(ref, {
      status: 'approved', handoverHash: sha256(handoverCode),
      meetup: { place, at, note }, meetupExpiresAt: now + HANDOVER_WINDOW_MS,
      updatedAt: now, statusHistory: [...(app.statusHistory || []), { status: 'approved', at: now, by: claims.uid }]
    });
    for (const d of others.docs) {
      const o = d.data();
      if (d.id !== code && ACTIVE_APPLICATION.includes(o.status)) {
        tx.update(d.ref, {
          status: 'rejected', rejectionNote: 'Hewan sudah dipilih.',
          updatedAt: now, statusHistory: [...(o.statusHistory || []), { status: 'rejected', at: now, by: 'system', note: 'Hewan sudah dipilih.' }]
        });
      }
    }
  });
  if (target === 'approved') {
    const applicantProfile = await db.collection('marketplace_users').doc(String(
      (await db.collection('adopsi_applications').doc(code).get()).data()?.applicantId || ''
    )).get();
    const applicantEmail = String(applicantProfile?.data()?.email || '').trim();
    await mail({
      to: applicantEmail,
      subject: `Kode serah terima adopsi ${code}`,
      text: `Kode serah terima Anda: ${handoverCode}`,
      html: `<p>Kode serah terima Anda hanya ditampilkan sekali:</p><h2>${esc(handoverCode)}</h2>`
    }, code);
  }
  return res.status(200).json({ success: true });
}

async function confirmReceived(req, res, claims) {
  const code = safeId(req.body?.applicationCode, 'Kode pengajuan'), db = getAdminDb(), ref = db.collection('adopsi_applications').doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
    const app = snap.data();
    if (app.applicantId !== claims.uid) throw err(403, 'not-applicant', 'Anda bukan pelamar pengajuan ini.');
    if (app.status !== 'approved') throw err(409, 'invalid-transition', 'Serah terima belum disetujui.');
    tx.update(ref, { handoverConfirmedByApplicant: true, handoverReceivedAt: Date.now(), updatedAt: Date.now() });
  });
  return res.status(200).json({ success: true });
}

async function confirmHandover(req, res, claims) {
  const code = safeId(req.body?.applicationCode, 'Kode pengajuan'), entered = String(req.body?.handoverCode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(entered)) throw err(400, 'invalid-code', 'Kode serah terima harus 6 digit.');
  const db = getAdminDb(), ref = db.collection('adopsi_applications').doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
    const app = snap.data();
    if (app.ownerId !== claims.uid) throw err(403, 'not-owner', 'Anda bukan pemilik hewan.');
    if (app.status !== 'approved') throw err(409, 'invalid-transition', 'Pengajuan belum disetujui.');
    const now = Date.now();
    if (Number(app.handoverLockedUntil || 0) > now) throw err(429, 'handover-locked', 'Percobaan kode dikunci 30 menit.');
    if (app.handoverConfirmedByApplicant !== true) throw err(409, 'applicant-confirm-required', 'Pelamar harus menekan konfirmasi penerimaan terlebih dahulu.');
    if (sha256(entered) !== app.handoverHash) {
      const attempts = Number(app.handoverAttempts || 0) + 1;
      tx.update(ref, { handoverAttempts: attempts, handoverLockedUntil: attempts >= 5 ? now + 30 * 60 * 1000 : 0, updatedAt: now });
      throw err(400, 'invalid-handover-code', 'Kode serah terima salah.');
    }
    tx.update(ref, {
      status: 'completed', handoverConfirmedByOwner: true, completedAt: now, updatedAt: now,
      statusHistory: [...(app.statusHistory || []), { status: 'completed', at: now, by: claims.uid }]
    });
    tx.update(db.collection('adopsi_pets').doc(String(app.petId)), { status: 'adopted', updatedAt: now });
  });
  return res.status(200).json({ success: true });
}

async function followupSubmit(req, res, claims) {
  const body = req.body || {}, code = safeId(body.applicationCode, 'Kode pengajuan');
  const phase = clean(body.phase, 10);
  if (!['d7', 'd30'].includes(phase)) throw err(400, 'invalid-phase', 'Tahap tindak lanjut tidak valid.');
  const photo = safeImg(body.photo);
  const note = clean(body.note, 1000);
  if (!photo || photo.length > 150000 || note.length < 10) throw err(400, 'invalid-followup', 'Foto dan catatan tindak lanjut wajib lengkap.');
  const db = getAdminDb(), ref = db.collection('adopsi_applications').doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
    const app = snap.data();
    if (app.applicantId !== claims.uid) throw err(403, 'not-applicant', 'Anda bukan pelamar pengajuan ini.');
    if (app.status !== 'completed' || !Number(app.completedAt)) throw err(409, 'not-completed', 'Serah terima belum selesai.');
    const elapsed = Date.now() - Number(app.completedAt);
    const day = elapsed / 86400000;
    if ((phase === 'd7' && (day < 5 || day >= 11)) || (phase === 'd30' && (day < 25 || day >= 41))) {
      throw err(409, 'followup-window', 'Laporan belum masuk atau sudah melewati jendela tindak lanjut.');
    }
    const existing = app.followUps?.[phase];
    if (existing?.status === 'pending' || existing?.status === 'verified') throw err(409, 'followup-submitted', 'Laporan tahap ini sudah dikirim.');
    const photoHash = sha256(photo);
    const hashSnap = await tx.get(db.collection('adopsi_photo_hashes').doc(photoHash));
    if (hashSnap.exists) throw err(409, 'duplicate-photo', 'Foto tindak lanjut sudah pernah digunakan.');
    tx.create(db.collection('adopsi_photo_hashes').doc(photoHash), {
      applicationCode: code, phase, applicantId: claims.uid, createdAt: Date.now()
    });
    tx.update(ref, {
      [`followUps.${phase}`]: { status: 'pending', photo, photoHash, note, submittedAt: Date.now(), verifiedAt: 0 },
      updatedAt: Date.now()
    });
  });
  return res.status(200).json({ success: true });
}

async function submitReview(req, res, claims) {
  const body = req.body || {}, code = safeId(body.applicationCode, 'Kode pengajuan');
  const rating = Number(body.rating), comment = clean(body.comment, 600);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw err(400, 'invalid-rating', 'Rating harus 1 sampai 5.');
  const db = getAdminDb(), ref = db.collection('adopsi_applications').doc(code);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
    const app = snap.data();
    if (app.applicantId !== claims.uid) throw err(403, 'not-applicant', 'Anda bukan pelamar pengajuan ini.');
    if (app.status !== 'completed' || app.followUps?.d7?.status !== 'verified') throw err(409, 'review-not-ready', 'Ulasan hanya tersedia setelah laporan d7 diverifikasi.');
    const reviewRef = db.collection('adopsi_reviews').doc(code);
    if ((await tx.get(reviewRef)).exists) throw err(409, 'review-exists', 'Ulasan untuk adopsi ini sudah ada.');
    tx.create(reviewRef, {
      applicationCode: code, petId: app.petId, applicantId: claims.uid,
      rating, comment, buyerName: clean(app.applicantName, 120), createdAt: Date.now()
    });
    if (app.pointsAwarded?.review || app.flagged === true) return;
    const adopterProfileSnap = await tx.get(db.collection('marketplace_users').doc(String(app.applicantId)));
    if (adopterProfileSnap.data()?.adopsiFlagged === true) return;
    const now = Date.now();
    const rules = await getPointRules();
    const earn = Math.floor(ADOPSI_POINTS.review * activeMultiplier(rules, now));
    if (earn <= 0) return;
    const pointsRef = db.collection('marketplace_points').doc(String(app.applicantId));
    const pointsSnap = await tx.get(pointsRef);
    const p = pointsSnap.exists ? pointsSnap.data() || {} : {};
    tx.set(pointsRef, {
      balance: (Number(p.balance) || 0) + earn,
      totalEarned: (Number(p.totalEarned) || 0) + earn,
      updatedAt: now
    }, { merge: true });
    tx.create(pointsRef.collection('history').doc(`adopsi_${code}_review`), {
      type: 'adopsi', amount: earn, orderId: code,
      note: `Poin ulasan adopsi ${code}.`, createdAt: now
    });
    tx.update(ref, { 'pointsAwarded.review': true, 'pointsEarned.review': earn });
  });
  return res.status(200).json({ success: true });
}

async function notifyChat(req, res, claims) {
  const body = req.body || {}, threadId = safeId(body.threadId || body.applicationCode, 'Chat');
  const message = clean(body.message, 2000);
  const db = getAdminDb(), ref = db.collection('adopsi_chats').doc(threadId);
  const snap = await ref.get();
  if (!snap.exists) throw err(404, 'not-found', 'Chat tidak ditemukan.');
  const thread = snap.data();
  if (![thread.applicantId, thread.ownerId].includes(claims.uid)) throw err(403, 'not-participant', 'Anda bukan peserta chat.');
  if (!message) throw err(400, 'empty-message', 'Pesan tidak boleh kosong.');
  const now = Date.now();
  const ownerView = thread.ownerId === claims.uid;
  await db.runTransaction(async (tx) => {
    const cur = await tx.get(ref);
    if (!cur.exists) throw err(404, 'not-found', 'Chat tidak ditemukan.');
    tx.create(ref.collection('messages').doc(), {
      senderId: claims.uid,
      senderRole: ownerView ? 'owner' : 'user',
      senderName: clean(ownerView ? thread.ownerName : thread.applicantName, 120),
      text: message,
      createdAt: now
    });
    tx.update(ref, {
      lastMessage: message,
      lastMessageAt: now,
      lastSenderRole: ownerView ? 'owner' : 'user',
      updatedAt: now,
      unreadForUser: ownerView ? FieldValue.increment(1) : 0,
      unreadForOwner: ownerView ? 0 : FieldValue.increment(1),
      unreadForAdmin: FieldValue.increment(1)
    });
  });
  return res.status(200).json({ success: true });
}

async function chatList(req, res, claims) {
  const db = getAdminDb();
  const [applicantSnap, ownerSnap] = await Promise.all([
    db.collection('adopsi_chats').where('applicantId', '==', claims.uid).get(),
    db.collection('adopsi_chats').where('ownerId', '==', claims.uid).get()
  ]);
  const chats = new Map();
  for (const doc of [...applicantSnap.docs, ...ownerSnap.docs]) {
    const data = doc.data();
    chats.set(doc.id, {
      id: doc.id,
      applicantId: data.applicantId,
      ownerId: data.ownerId,
      applicantName: data.applicantName,
      ownerName: data.ownerName,
      petName: data.petName,
      lastMessage: data.lastMessage,
      lastMessageAt: data.lastMessageAt,
      updatedAt: data.updatedAt
    });
  }
  const data = [...chats.values()].sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)).slice(0, 100);
  return res.status(200).json({ success: true, data });
}

async function chatMessages(req, res, claims) {
  const threadId = safeId(req.body?.threadId, 'Chat');
  const ref = getAdminDb().collection('adopsi_chats').doc(threadId);
  const thread = await ref.get();
  if (!thread.exists) throw err(404, 'not-found', 'Chat tidak ditemukan.');
  if (![thread.data().applicantId, thread.data().ownerId].includes(claims.uid)) {
    throw err(403, 'not-participant', 'Anda bukan peserta chat.');
  }
  const snap = await ref.collection('messages').orderBy('createdAt', 'desc').limit(100).get();
  const data = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() })).reverse();
  return res.status(200).json({ success: true, data });
}

async function adminOfficialPet(action, req, res, authResult) {
  const body = req.body || {}, petId = safeId(body.petId, 'Hewan');
  const db = getAdminDb(), ref = db.collection('adopsi_pets').doc(petId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw err(404, 'not-found', 'Hewan tidak ditemukan.');
    const pet = snap.data() || {};
    if (pet.ownerType !== 'official') throw err(403, 'not-official', 'Hanya hewan resmi admin yang bisa dikelola.');
    const meta = { updatedAt: Date.now(), updatedBy: clean(authResult?.claims?.email || OWNER_EMAIL, 180) };

    if (action === 'adopsi-admin-pet-toggle') {
      if (typeof body.active !== 'boolean') throw err(400, 'invalid-active', 'Status aktif tidak valid.');
      if (['reserved', 'adopted'].includes(pet.status)) throw err(409, 'pet-unavailable', 'Hewan yang sedang dipesan atau sudah diadopsi tidak bisa diubah.');
      tx.update(ref, { ...meta, active: body.active, status: body.active ? 'available' : 'withdrawn' });
      return;
    }

    if (action === 'adopsi-admin-pet-delete') {
      const apps = await tx.get(db.collection('adopsi_applications').where('petId', '==', petId));
      if (pet.status === 'reserved' || apps.docs.some((d) => ACTIVE_APPLICATION.includes(d.data().status))) {
        throw err(409, 'active-application', 'Hewan masih punya pengajuan aktif. Nonaktifkan saja atau batalkan pengajuannya dulu.');
      }
      tx.delete(ref);
      return;
    }

    // Edit: status, active, createdAt, dan viewCount tidak disentuh
    const name = clean(body.name, 120), species = clean(body.species, 30), sex = clean(body.sex, 30);
    const description = clean(body.description, 2000);
    const city = clean(body.city, 100), district = clean(body.district, 100);
    const ageMonths = Number(body.ageMonths), rehomingFee = Number(body.rehomingFee || 0);
    const lat = Number(body.lat), lng = Number(body.lng);
    if (!name || !description) throw err(400, 'invalid-pet', 'Nama dan deskripsi wajib diisi.');
    if (!SPECIES.has(species)) throw err(400, 'invalid-species', 'Jenis hewan tidak valid.');
    if (!SEX.has(sex)) throw err(400, 'invalid-sex', 'Jenis kelamin tidak valid.');
    if (!Number.isInteger(ageMonths) || ageMonths < 0 || ageMonths > 360) throw err(400, 'invalid-age', 'Umur hewan tidak valid.');
    if (!Number.isSafeInteger(rehomingFee) || rehomingFee < 0 || rehomingFee > 150000) throw err(400, 'invalid-fee', 'Biaya rehoming maksimal Rp 150.000.');
    if (!KALSEL_CITIES.has(city) || !district) throw err(400, 'invalid-area', 'Kota dan kecamatan wajib valid.');
    if (!(lat >= -4.3 && lat <= -1.2 && lng >= 114.3 && lng <= 116.8)) throw err(400, 'invalid-map', 'Titik peta harus berada di Kalimantan Selatan.');

    const patch = {
      ...meta, name, species, sex, description, city, district, ageMonths, rehomingFee, lat, lng,
      breed: clean(body.breed, 120),
      healthNote: clean(body.healthNote, 1000),
      requirements: clean(body.requirements, 500),
      reasonRehoming: clean(body.reasonRehoming, 500),
      areaText: clean(body.areaText, 300),
      vaccinated: body.vaccinated === true,
      sterilized: body.sterilized === true
    };

    // Foto hanya diubah kalau dikirim
    if (body.images !== undefined) {
      const images = Array.isArray(body.images) ? body.images.map(safeImg).filter(Boolean).slice(0, 3) : [];
      if (!images.length) throw err(400, 'photo-required', 'Minimal satu foto hewan wajib ada.');
      const oldImages = Array.isArray(pet.images) ? pet.images : [pet.imageUrl];
      if (images.some((v) => !oldImages.includes(v) && v.length > 150000) || images.reduce((n, v) => n + v.length, 0) > 600000) {
        throw err(400, 'photo-too-large', 'Ukuran foto melebihi batas.');
      }
      patch.images = images;
      patch.imageUrl = images[0];
    }
    tx.update(ref, patch);
  });

  return res.status(200).json({ success: true });
}

export async function handleAdopsiAdminAction(action, req, res, authResult) {
  try {
    const db = getAdminDb();
    if (action === 'adopsi-admin-list') {
      if (req.method !== 'GET' && req.method !== 'POST') return fail(res, 405, 'method-not-allowed', 'Method not allowed.');
      const [petsSnap, appsSnap] = await Promise.all([
        db.collection('adopsi_pets').limit(100).get(),
        db.collection('adopsi_applications').limit(100).get()
      ]);
      const pets = petsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      const applications = appsSnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
      return res.status(200).json({ success: true, pets, applications });
    }    if (['adopsi-admin-pet-update', 'adopsi-admin-pet-toggle', 'adopsi-admin-pet-delete'].includes(action)) {
      return await adminOfficialPet(action, req, res, authResult);
    }
    if (action === 'adopsi-admin-pet-review') {
      const petId = safeId(req.body?.petId, 'Hewan');
      const status = clean(req.body?.status, 20);
      if (!['approved', 'rejected'].includes(status)) throw err(400, 'invalid-review', 'Pilih setujui atau tolak.');
      const ref = db.collection('adopsi_pets').doc(petId);
      const snap = await ref.get();
      if (!snap.exists) throw err(404, 'not-found', 'Hewan tidak ditemukan.');
      await ref.update({
        approvalStatus: status,
        approvalNote: clean(req.body?.note, 500),
        active: status === 'approved',
        status: status === 'approved' ? 'available' : 'withdrawn',
        reviewedBy: clean(authResult?.claims?.email || OWNER_EMAIL, 180),
        reviewedAt: Date.now(),
        updatedAt: Date.now()
      });
      return res.status(200).json({ success: true });
    }
    if (action === 'adopsi-admin-pet-save') {
      const body = req.body || {};
      const petId = body.petId ? safeId(body.petId, 'Hewan') : db.collection('adopsi_pets').doc().id;
      const species = clean(body.species, 30);
      if (!SPECIES.has(species)) throw err(400, 'invalid-species', 'Jenis hewan tidak valid.');
      const sex = clean(body.sex, 30);
      if (!SEX.has(sex)) throw err(400, 'invalid-sex', 'Jenis kelamin hewan tidak valid.');
      const rehomingFee = Number(body.rehomingFee || 0);
      if (!Number.isSafeInteger(rehomingFee) || rehomingFee < 0 || rehomingFee > 150000) throw err(400, 'invalid-fee', 'Biaya rehoming maksimal Rp 150.000.');
      const images = Array.isArray(body.images) ? body.images.map(safeImg).filter(Boolean).slice(0, 3) : [];
      if (!images.length) throw err(400, 'photo-required', 'Minimal satu foto hewan wajib ada.');
      const now = Date.now();
      await db.collection('adopsi_pets').doc(petId).set({
        name: clean(body.name, 120), species, breed: clean(body.breed, 120), sex,
        ageMonths: Number(body.ageMonths), size: clean(body.size, 40), color: clean(body.color, 80),
        description: clean(body.description, 2000), healthNote: clean(body.healthNote, 1000),
        vaccinated: body.vaccinated === true, sterilized: body.sterilized === true,
        temperament: Array.isArray(body.temperament) ? body.temperament.map((v) => clean(v, 40)).filter(Boolean).slice(0, 10) : [],
        requirements: clean(body.requirements, 500), images, imageUrl: images[0],
        ownerType: 'official', ownerId: 'admin', ownerName: 'Gamon Space',
        areaText: clean(body.areaText, 300), city: clean(body.city, 100), district: clean(body.district, 100),
        lat: Number(body.lat), lng: Number(body.lng), rehomingFee, reasonRehoming: clean(body.reasonRehoming, 500),
        status: 'available', approvalStatus: 'approved', approvalNote: '', active: true,
        createdAt: now, updatedAt: now, viewCount: 0
      }, { merge: true });
      return res.status(200).json({ success: true, petId });
    }
    if (action === 'adopsi-admin-cancel') {
      const code = safeId(req.body?.applicationCode, 'Kode pengajuan');
      const ref = db.collection('adopsi_applications').doc(code);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
        const app = snap.data();
        if (['completed', 'cancelled', 'rejected', 'expired'].includes(app.status)) throw err(409, 'invalid-transition', 'Pengajuan tidak dapat dibatalkan.');
        const now = Date.now();
        tx.update(ref, {
          status: 'cancelled', cancellationNote: clean(req.body?.note, 500), updatedAt: now,
          statusHistory: [...(app.statusHistory || []), { status: 'cancelled', at: now, by: 'admin', note: clean(req.body?.note, 500) }]
        });
        if (app.status === 'approved') tx.update(db.collection('adopsi_pets').doc(String(app.petId)), { status: 'available', updatedAt: now });
      });
      return res.status(200).json({ success: true });
    }
    if (action === 'adopsi-admin-flag') {
      const uid = clean(req.body?.uid, 120);
      if (!uid) throw err(400, 'invalid-user', 'UID pengguna wajib ada.');
      await db.collection('marketplace_users').doc(uid).set({
        adopsiFlagged: req.body?.flagged === true,
        adopsiFlagNote: clean(req.body?.note, 500),
        updatedAt: Date.now()
      }, { merge: true });
      if (req.body?.applicationCode) {
        await db.collection('adopsi_applications').doc(safeId(req.body.applicationCode, 'Kode pengajuan')).set({
          flagged: req.body?.flagged === true,
          flaggedAt: Date.now()
        }, { merge: true });
      }
      return res.status(200).json({ success: true });
    }
    if (action === 'adopsi-admin-verify-followup') {
      const code = safeId(req.body?.applicationCode, 'Kode pengajuan');
      const phase = clean(req.body?.phase, 10);
      const status = clean(req.body?.status, 20);
      if (!['d7', 'd30'].includes(phase) || !['verified', 'rejected'].includes(status)) {
        throw err(400, 'invalid-verification', 'Tahap atau status verifikasi tidak valid.');
      }
      const ref = db.collection('adopsi_applications').doc(code);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw err(404, 'not-found', 'Pengajuan tidak ditemukan.');
        const app = snap.data();
        const report = app.followUps?.[phase];
        if (!report || report.status !== 'pending') throw err(409, 'not-pending', 'Laporan belum dalam status menunggu.');
        const now = Date.now();
        tx.update(ref, {
          [`followUps.${phase}.status`]: status,
          [`followUps.${phase}.verifiedAt`]: status === 'verified' ? now : 0,
          [`followUps.${phase}.verificationNote`]: clean(req.body?.note, 500),
          updatedAt: now
        });
        if (status !== 'verified') return;

        const [adopterProfileSnap, ownerProfileSnap, petSnap] = await Promise.all([
          tx.get(db.collection('marketplace_users').doc(String(app.applicantId))),
          tx.get(db.collection('marketplace_users').doc(String(app.ownerId))),
          tx.get(db.collection('adopsi_pets').doc(String(app.petId)))
        ]);
        const adopterProfile = adopterProfileSnap.data() || {};
        const ownerProfile = ownerProfileSnap.data() || {};
        const pet = petSnap.data() || {};
        if (adopterProfile.adopsiFlagged === true || app.flagged === true) return;
        const rules = await getPointRules();
        const multiplier = activeMultiplier(rules, now);

        const awardAdopter = async (kind, amount) => {
          const adopterFlag = kind === 'd7' ? 'adopterD7' : 'adopterD30';
          if (app.pointsAwarded?.[adopterFlag]) return;
          const keyAdopter = kind === 'd7' ? 'adopter_d7' : 'adopter_d30';
          const cutoff = now - 30 * 24 * 60 * 60 * 1000;
          const adopterApps = await tx.get(db.collection('adopsi_applications').where('applicantId', '==', app.applicantId));
          const paidCount = adopterApps.docs.filter((d) => {
            const o = d.data();
            return Number(o.completedAt || 0) >= cutoff && (
              o.pointsAwarded?.adopterD7 || o.pointsAwarded?.adopterD30
            );
          }).length;
          if (paidCount >= 2) return;
          const pointsRef = db.collection('marketplace_points').doc(String(app.applicantId));
          const pointsSnap = await tx.get(pointsRef);
          const p = pointsSnap.exists ? pointsSnap.data() || {} : {};
          const earn = Math.floor(amount * multiplier);
          if (earn <= 0) return;
          tx.set(pointsRef, {
            balance: (Number(p.balance) || 0) + earn,
            totalEarned: (Number(p.totalEarned) || 0) + earn,
            updatedAt: now
          }, { merge: true });
          tx.create(pointsRef.collection('history').doc(`adopsi_${code}_${keyAdopter}`), {
            type: 'adopsi', amount: earn, orderId: code,
            note: `Poin adopsi ${phase} ${code}.`, createdAt: now
          });
          tx.update(ref, { [`pointsAwarded.adopter${phase === 'd7' ? 'D7' : 'D30'}`]: true, [`pointsEarned.adopter${phase === 'd7' ? 'D7' : 'D30'}`]: earn });
        };
        await awardAdopter(phase, phase === 'd7' ? ADOPSI_POINTS.adopterD7 : ADOPSI_POINTS.adopterD30);

        if (phase === 'd7' && app.ownerType === 'user' && !app.pointsAwarded?.ownerD7) {
          if (ownerProfile.adopsiFlagged !== true) {
            const cutoff = now - 30 * 24 * 60 * 60 * 1000;
            const ownerApps = await tx.get(db.collection('adopsi_applications').where('ownerId', '==', app.ownerId));
            const paidCount = ownerApps.docs.filter((d) => {
              const o = d.data();
              return Number(o.completedAt || 0) >= cutoff && o.pointsAwarded?.ownerD7;
            }).length;
            const adoptedRecently = pet.status === 'available' && Number(pet.returnedAt || 0) > now - 90 * 24 * 60 * 60 * 1000;
            if (paidCount < 3 && !adoptedRecently) {
              const pointsRef = db.collection('marketplace_points').doc(String(app.ownerId));
              const pointsSnap = await tx.get(pointsRef);
              const p = pointsSnap.exists ? pointsSnap.data() || {} : {};
              const earn = Math.floor(ADOPSI_POINTS.ownerD7 * multiplier);
              if (earn > 0) {
                tx.set(pointsRef, {
                  balance: (Number(p.balance) || 0) + earn,
                  totalEarned: (Number(p.totalEarned) || 0) + earn,
                  updatedAt: now
                }, { merge: true });
                tx.create(pointsRef.collection('history').doc(`adopsi_${code}_owner_d7`), {
                  type: 'adopsi', amount: earn, orderId: code,
                  note: `Poin rehoming d7 ${code}.`, createdAt: now
                });
                tx.update(ref, { 'pointsAwarded.ownerD7': true, 'pointsEarned.ownerD7': earn });
              }
            }
          }
        }
      });
      return res.status(200).json({ success: true });
    }
    return fail(res, 404, 'unknown-action', 'Aksi admin adopsi tidak dikenal.');
  } catch (error) {
    console.error('[adopsi admin] gagal:', { action, code: error.code || 'unknown', message: error.message });
    return fail(res, error.statusCode || 500, error.code || 'adopsi-admin-failed', error.statusCode ? error.message : 'Permintaan admin adopsi gagal.');
  }
}

export async function handleAdopsiAction(action, req, res, { requireBuyer }) {
  try {
    if (action === 'adopsi-public-pets') return await publicPets(req, res);
    if (action === 'adopsi-public-pet') return await publicPet(req, res);
    if (action === 'adopsi-public-reviews') return await publicReviews(req, res);
    if (req.method !== 'POST') return fail(res, 405, 'method-not-allowed', 'Method not allowed.');
    const claims = await requireBuyer(req, res);
    if (!claims) return;
    if (String(claims.email || '').toLowerCase() === OWNER_EMAIL) {
      return fail(res, 403, 'admin-not-allowed', 'Aksi ini hanya tersedia untuk akun pengguna.');
    }
    if (action === 'adopsi-pet-save') return await petSave(req, res, claims);
    if (action === 'adopsi-my-pets') return await myPets(req, res, claims);
    if (action === 'adopsi-pet-toggle') return await petToggle(req, res, claims);
    if (action === 'adopsi-pet-delete') return await petDelete(req, res, claims);
    if (action === 'adopsi-apply') return await apply(req, res, claims);
    if (action === 'adopsi-my-applications') return await myApplications(req, res, claims);
    if (action === 'adopsi-owner-applications') return await ownerApplications(req, res, claims);
    if (action === 'adopsi-cancel') return await cancel(req, res, claims);
    if (action === 'adopsi-owner-update') return await ownerUpdate(req, res, claims);
    if (action === 'adopsi-confirm-received') return await confirmReceived(req, res, claims);
    if (action === 'adopsi-confirm-handover') return await confirmHandover(req, res, claims);
    if (action === 'adopsi-followup-submit') return await followupSubmit(req, res, claims);
    if (action === 'adopsi-submit-review') return await submitReview(req, res, claims);
    if (action === 'adopsi-chat-list') return await chatList(req, res, claims);
    if (action === 'adopsi-chat-messages') return await chatMessages(req, res, claims);
    if (action === 'adopsi-notify-chat') return await notifyChat(req, res, claims);
    return fail(res, 404, 'unknown-action', 'Aksi adopsi tidak dikenal.');
  } catch (error) {
    console.error('[adopsi] gagal:', { action, code: error.code || 'unknown', message: error.message });
    return fail(res, error.statusCode || 500, error.code || 'adopsi-failed', error.statusCode ? error.message : 'Permintaan adopsi gagal.');
  }
}
