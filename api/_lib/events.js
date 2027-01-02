import { getAdminAuth, getAdminDb } from './firebase-admin.js';
import { extractEvent } from './event-extract.js';

const COL = 'events';
const CATS = ['Konser', 'Event', 'Kegiatan Akhir Pekan'];
const CITIES = ['Banjarmasin', 'Banjarbaru', 'Banjar', 'Barito Kuala', 'Tapin', 'Hulu Sungai Selatan', 'Hulu Sungai Tengah', 'Hulu Sungai Utara', 'Balangan', 'Tabalong', 'Tanah Laut', 'Tanah Bumbu', 'Kotabaru'];

const fail = (status, message) => Object.assign(new Error(message), { status });
const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // WITA
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

function link(v, label) {
  const s = text(v, 500);
  if (!s) return '';
  try { if (new URL(s).protocol === 'https:') return s; } catch { /* ditolak di bawah */ }
  throw fail(400, `${label} harus diawali https://`);
}

function clean(b) {
  const d = {
    title: text(b.title, 100), category: b.category, city: b.city, venue: text(b.venue, 120),
    date: text(b.date, 10), endDate: text(b.endDate, 10) || text(b.date, 10), time: text(b.time, 5),
    price: text(b.price, 60), organizer: text(b.organizer, 80), description: text(b.description, 1500),
    url: link(b.url, 'Link info/tiket')
  };
  if (!d.title || !d.venue || !d.organizer) throw fail(400, 'Judul, tempat, dan penyelenggara wajib diisi.');
  if (!CATS.includes(d.category) || !CITIES.includes(d.city)) throw fail(400, 'Kategori atau daerah tidak valid.');
  if (!isDate(d.date) || !isDate(d.endDate) || d.endDate < d.date) throw fail(400, 'Tanggal tidak valid.');
  if (d.endDate < today()) throw fail(400, 'Event sudah lewat.');
  return d;
}

const view = (doc) => { const { ownerId, ownerEmail, ...d } = doc.data(); return { id: doc.id, ...d }; };

export async function handleEventAction(action, req, res, admin) {
  try {
    const method = /-(list|mine|image)$/.test(action) ? 'GET' : 'POST';
    if (req.method !== method) throw fail(405, 'Method Not Allowed');
    res.setHeader('Cache-Control', 'no-store');
    const col = getAdminDb().collection(COL);
    const b = req.body || {};
    const ok = (data) => res.status(200).json({ success: true, data });

    if (action === 'event-list') {
      const snap = await col.where('endDate', '>=', today()).limit(500).get();
      return ok(snap.docs.map(view).filter((e) => e.status === 'approved').sort((a, z) => a.date.localeCompare(z.date)));
    }

    if (action === 'event-image') {
      const key = String(req.query?.id || '');
      const data = /^[A-Za-z0-9]+$/.test(key) ? (await getAdminDb().collection('event_images').doc(key).get()).data()?.data : '';
      if (!data) throw fail(404, 'Gambar tidak ditemukan.');
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.status(200).send(Buffer.from(data.split(',')[1], 'base64'));
    }

    let user = null;
    if (!admin) {
      const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
      user = await getAdminAuth().verifyIdToken(token).catch(() => null);
      if (!user?.email_verified) throw fail(401, 'Silakan masuk dengan Google.');
    }

        if (action.startsWith('event-admin-') && !admin) throw fail(403, 'Khusus admin.');
    if (action === 'event-admin-extract') {
      return ok(await extractEvent(b, { cats: CATS, cities: CITIES, today: today() }));
    }

    if (action === 'event-admin-list') {
      const snap = await col.orderBy('createdAt', 'desc').limit(500).get();
      return ok(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }
    if (action === 'event-mine') {
      const snap = await col.where('ownerId', '==', user.uid).get();
      return ok(snap.docs.map(view).sort((a, z) => z.createdAt - a.createdAt));
    }

    const id = text(b.id, 40);
    if (id && !/^[A-Za-z0-9]+$/.test(id)) throw fail(400, 'ID tidak valid.');
    const ref = id ? col.doc(id) : col.doc();
    const old = id ? (await ref.get()).data() : null;
    if (id && !old) throw fail(404, 'Event tidak ditemukan.');
    if (old && user && old.ownerId !== user.uid) throw fail(403, 'Ini bukan event milikmu.');

    const imageRef = getAdminDb().collection('event_images').doc(ref.id);
    if (action.endsWith('-delete')) {
      if (!id) throw fail(400, 'ID wajib diisi.');
      await Promise.all([ref.delete(), imageRef.delete()]);
    } else if (action === 'event-admin-status') {
      if (!id || !['approved', 'rejected'].includes(b.status)) throw fail(400, 'Status tidak valid.');
      await ref.update({ status: b.status, updatedAt: Date.now() });
    } else {
      const data = clean(b);
      if (user && !old) {
        const mine = await col.where('ownerId', '==', user.uid).get();
        if (mine.docs.filter((d) => d.data().status === 'pending').length >= 5) throw fail(429, 'Maksimal 5 event menunggu persetujuan.');
      }
      const image = String(b.imageData || '');
      if (image && (image.length > 400000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image))) throw fail(400, 'Gambar tidak valid atau terlalu besar.');
      if (image) {
        await imageRef.set({ data: image });
        data.poster = `/api/admin/event-image?id=${ref.id}&v=${Date.now()}`;
      } else if (b.removeImage || !old) {
        await imageRef.delete();
        data.poster = '';
      }
      await ref.set({
        ...data,
        status: admin ? 'approved' : 'pending',
        updatedAt: Date.now(),
        ...(old ? {} : { createdAt: Date.now(), ownerId: admin ? 'admin' : user.uid, ownerEmail: admin ? '' : user.email })
      }, { merge: true });
    }
    return ok({ id: ref.id });
  } catch (e) {
    if (!e.status) console.error('[event]', action, e);
    return res.status(e.status || 500).json({ success: false, message: e.status ? e.message : 'Terjadi kesalahan server.' });
  }
}