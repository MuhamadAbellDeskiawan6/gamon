import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signOut, GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { initializeFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, orderBy, limit, writeBatch, updateDoc, deleteDoc, onSnapshot, deleteField } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyC247K8yyL67aWV95KNQy8CkMZsjgGCudQ',
  authDomain: 'gamon-tawing.firebaseapp.com',
  projectId: 'gamon-tawing',
  storageBucket: 'gamon-tawing.firebasestorage.app',
  messagingSenderId: '370162915989',
  appId: '1:370162915989:web:76779062da83aa0c5c999c',
  measurementId: 'G-DDRQKDZXV7'
};
// App DEFAULT (tanpa nama) agar sesi login Marketplace/Jasa dipakai bersama.
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const ADMIN_EMAIL = 'muhamadabelldeskiawan@gmail.com';
const DRAFT_KEY = 'siaga_draft_v1';

/* ---------- helper ---------- */
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r5 = (n) => Math.round(n * 1e5) / 1e5;
const ico = (name) => `<span class="material-symbols-outlined" aria-hidden="true">${esc(name)}</span>`;
const todayWita = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const fmtDate = (ms) => new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const fmtDur = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return h ? `${h}j ${m}m` : `${m}m ${s % 60}d`; };
const fmtKm = (m) => `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`;
const PHONE_RE = /^\+?[0-9\s().-]{8,20}$/;
const MODE_LABEL = { darurat: 'Darurat', biasa: 'Biasa', latihan: 'Latihan/patroli' };

function toast(message, bad = false) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`;
  el.textContent = message;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('Koneksi terlalu lama. Coba lagi.'), { code: 'timeout' })), ms))]);
}
function hav(a, b) {
  const R = 6371000, k = Math.PI / 180;
  const dLa = (b.la - a.la) * k, dLo = (b.lo - a.lo) * k;
  const s = Math.sin(dLa / 2) ** 2 + Math.cos(a.la * k) * Math.cos(b.la * k) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/* ---------- state ---------- */
let me = null, booted = false;
let drivers = [], activeGroups = [], ownedGroups = [], ownerVehicles = [], ownerDrivers = [];
const vehicleCache = {};
let trip = null, watchId = null, tickId = null, wakeLock = null, audioCtx = null;

/* ---------- auth (hanya Google) ---------- */
function gateError(msg) { $('gateMsg').textContent = msg || ''; }

onAuthStateChanged(auth, async (user) => {
  const email = String(user?.email || '').toLowerCase();
  if (user && email === ADMIN_EMAIL) {
    await signOut(auth).catch(() => {});
    gateError('Email admin tidak dipakai untuk akun pengguna. Masuk dengan akun Google lain. Admin membuka /admin/menyasah.html.');
    return;
  }
  if (user && !user.emailVerified) {
    await signOut(auth).catch(() => {});
    gateError('Email akun Google ini belum terverifikasi. Gunakan akun Google lain.');
    return;
  }
  if (!user) {
    me = null;
    $('app').hidden = true; $('gate').hidden = false;
    $('who').hidden = true; $('btnLogout').hidden = true;
    acctSet(null);
    pubStart();
    tourAuto();
    return;
  }
  gateError('');
  pubStop();
  tourStop(true);
  me = user;
  acctSet(user);
  $('gate').hidden = true; $('app').hidden = false;
  $('who').hidden = false; $('who').textContent = user.displayName || user.email;
  $('btnLogout').hidden = false;
  if (!booted) { booted = true; await boot(); }
  tourAuto();
});

$('btnGoogle').addEventListener('click', async () => {
  const btn = $('btnGoogle');
  gateError('');
  btn.disabled = true; btn.textContent = 'Membuka Google…';
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = String(err.code || '');
    const msgs = {
      'auth/popup-blocked': 'Popup diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.',
      'auth/unauthorized-domain': 'Domain ini belum diizinkan di Firebase (Authentication > Settings > Authorized domains).',
      'auth/operation-not-allowed': 'Login Google belum diaktifkan di Firebase Console.',
      'auth/network-request-failed': 'Koneksi gagal. Coba lagi.',
      'auth/account-exists-with-different-credential': 'Email ini terdaftar dengan metode lain. Coba akun Google lain.'
    };
    if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      gateError(msgs[code] || `Masuk gagal (${code || 'unknown'}).`);
      console.error('[menyasah] login Google gagal:', err);
    }
  } finally {
    btn.disabled = false; btn.textContent = 'Masuk dengan Google';
  }
});

$('btnLogout').addEventListener('click', async () => {
  if (trip && !trip.endedAt && !(await ask({ title: 'Perjalanan masih berjalan', text: 'Jika Anda keluar sekarang, pemantauan kecepatan berhenti. Tetap keluar?', ok: 'Ya, keluar', cancel: 'Kembali', tone: 'bad', icon: '!' }))) return;
  await signOut(auth);
  location.reload();
});

/* ---------- boot & tabs ---------- */
async function boot() {
  document.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => showTab(btn.dataset.tab)));
  $('selGroup').addEventListener('change', onGroupChange);
  $('btnStart').addEventListener('click', startTrip);
  $('btnStop').addEventListener('click', async () => {
    if (await ask({ title: 'Akhiri perjalanan?', text: 'Pemantauan berhenti dan ringkasan perjalanan akan ditampilkan.', ok: 'Ya, akhiri', cancel: 'Lanjutkan', tone: 'bad', icon: '■' })) stopTrip();
  });
  $('btnSave').addEventListener('click', saveTrip);
  $('btnDiscard').addEventListener('click', async () => {
    if (await ask({ title: 'Buang perjalanan ini?', text: 'Data perjalanan tidak disimpan dan tidak bisa dikembalikan.', ok: 'Ya, buang', cancel: 'Batal', tone: 'bad', icon: '🗑' })) { localStorage.removeItem(DRAFT_KEY); resetToSetup(); }
  });
  $('btnDraftReview').addEventListener('click', reviewDraft);
  $('btnDraftDrop').addEventListener('click', () => { localStorage.removeItem(DRAFT_KEY); $('draftBanner').hidden = true; });
  $('formDriver').addEventListener('submit', submitDriver);
  $('formGroup').addEventListener('submit', submitGroup);
  $('ownerBox').addEventListener('submit', submitVehicle);
  $('ownerBox').addEventListener('click', toggleVehicle);
    $('formChat').addEventListener('submit', sendChat);
  $('chatList').addEventListener('click', chatDelClick);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('beforeunload', (e) => { if (trip && !trip.endedAt) { e.preventDefault(); e.returnValue = ''; } });
  navInit();
   tabsArrowsInit();
  shareInit();
  fireInit();
  liveEnsure(true);
  document.addEventListener('visibilitychange', () => liveEnsure(true));
  checkDraft();
  await refreshAll();
}
function showTab(name) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
        document.querySelector('.tab.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    setTimeout(() => window.tabsArrowsUpdate?.(), 350);
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  chatOpen = name === 'chat';
  if (name === 'history') loadHistory();
  if (name === 'fire') fireTabOpen();
  if (name === 'chat') chatTabOpen();
  if (name === 'trip' && map) setTimeout(() => map.invalidateSize(), 50);
}
async function refreshAll() {
  try {
    await Promise.all([loadDrivers(), loadOwned(), loadActiveGroups()]);
    if (ownedGroups.length) await Promise.all([loadOwnerVehicles(), loadOwnerDrivers()]);
  } catch (err) {
    console.error('[menyasah] gagal memuat data:', err);
    toast(`Data gagal dimuat (${err.code || 'unknown'}).`, true);
  }
  renderSetup(); renderGroupPanel();
}

/* ---------- loaders ---------- */
const docs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
async function loadDrivers() { drivers = docs(await getDocs(query(collection(db, 'siaga_drivers'), where('uid', '==', me.uid)))); }
async function loadActiveGroups() { activeGroups = docs(await getDocs(query(collection(db, 'siaga_groups'), where('status', '==', 'active')))); }
async function loadOwned() { ownedGroups = docs(await getDocs(query(collection(db, 'siaga_groups'), where('ownerId', '==', me.uid)))); }
async function loadOwnerVehicles() { ownerVehicles = docs(await getDocs(query(collection(db, 'siaga_vehicles'), where('ownerId', '==', me.uid)))); }
async function loadOwnerDrivers() { ownerDrivers = docs(await getDocs(query(collection(db, 'siaga_drivers'), where('groupOwnerId', '==', me.uid)))); }
async function loadVehicles(gid) {
  const list = docs(await getDocs(query(collection(db, 'siaga_vehicles'), where('groupId', '==', gid), where('active', '==', true))));
  vehicleCache[gid] = list;
  return list;
}

/* ---------- status SIM ---------- */
function driverState(d) {
  if (!d) return { ok: false, msg: 'Anda belum terdaftar sebagai pengemudi di kelompok ini. Buka tab "Kelompok & SIM".' };
  if (d.simStatus === 'rejected') return { ok: false, msg: 'Verifikasi SIM ditolak admin. Perbarui data SIM atau hubungi admin.' };
  if (d.simStatus !== 'verified') return { ok: false, msg: 'SIM Anda belum diverifikasi admin, perjalanan belum bisa dimulai.' };
  if (String(d.simExpiry) < todayWita()) return { ok: false, msg: `SIM Anda sudah kedaluwarsa (${d.simExpiry}). Perbarui data SIM.` };
  return { ok: true, msg: `SIM ${d.simClass} terverifikasi, berlaku sampai ${d.simExpiry}.` };
}
function simBadge(d) {
  const st = driverState(d);
  if (st.ok) return '<span class="badge ok">Terverifikasi</span>';
  if (d.simStatus === 'rejected') return '<span class="badge bad">Ditolak</span>';
  if (d.simStatus === 'verified') return '<span class="badge bad">SIM kedaluwarsa</span>';
  return '<span class="badge">Menunggu verifikasi</span>';
}

/* ---------- setup (pilih kelompok & kendaraan) ---------- */
function renderSetup() {
  const sel = $('selGroup');
  if (!drivers.length) {
    sel.innerHTML = '<option value="">Belum terdaftar di kelompok mana pun</option>';
    sel.disabled = true;
    $('selVehicle').innerHTML = '<option value="">-</option>';
    $('btnStart').disabled = true;
    const box = $('driverStatus');
    box.className = 'notice';
    box.textContent = 'Daftar dulu sebagai pengemudi di tab "Kelompok & SIM".';
    return;
  }
  sel.disabled = false;
  const prev = sel.value;
  sel.innerHTML = drivers.map((d) => `<option value="${esc(d.groupId)}">${esc(d.groupName)}</option>`).join('');
  if (prev && drivers.some((d) => d.groupId === prev)) sel.value = prev;
  onGroupChange();
}
async function onGroupChange() {
  const gid = $('selGroup').value;
  const st = driverState(drivers.find((d) => d.groupId === gid));
  const box = $('driverStatus');
  box.className = `notice ${st.ok ? 'ok' : 'bad'}`;
  box.textContent = st.msg;
  $('btnStart').disabled = true;
  let vehicles = [];
  try { vehicles = await loadVehicles(gid); } catch (err) { console.error('[menyasah] kendaraan gagal dimuat:', err); }
  $('selVehicle').innerHTML = vehicles.length
    ? vehicles.map((v) => `<option value="${esc(v.id)}">${esc(v.label)} (${esc(v.plate)})</option>`).join('')
    : '<option value="">Belum ada kendaraan. Minta pengelola menambahkan.</option>';
  $('btnStart').disabled = !st.ok || !vehicles.length;
}

/* ---------- perjalanan ---------- */
function beep(freq, ms) {
  try {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
    osc.frequency.value = freq; osc.type = 'square'; gain.gain.value = 0.15;
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + ms / 1000);
  } catch (e) { /* abaikan */ }
}
async function lockScreen() {
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* abaikan */ }
}
function onVisibility() {
  if (document.visibilityState === 'visible' && trip && !trip.endedAt) {
    lockScreen();
    driverAlertFlash();
    toast('Layar sempat tidak aktif. GPS bisa terputus; durasi putus dicatat di laporan.', true);
  }
}

async function startTrip() {
  if (readDraft()) { toast('Selesaikan dulu perjalanan sebelumnya yang belum tersimpan.', true); checkDraft(); return; }
  if (!navigator.geolocation) { toast('Perangkat ini tidak mendukung GPS.', true); return; }
  const gid = $('selGroup').value, vid = $('selVehicle').value;
  const drv = drivers.find((d) => d.groupId === gid);
  const st = driverState(drv);
  if (!st.ok) { toast(st.msg, true); return; }
  const vehicle = (vehicleCache[gid] || []).find((v) => v.id === vid);
  if (!vehicle) { toast('Pilih kendaraan.', true); return; }

  // peringatan keselamatan sebelum perjalanan dimulai
  $('btnStart').disabled = true;
  const agreed = await ask({
    title: 'Fokus berkendara!',
    text: 'Jangan main HP saat kendaraan berjalan.\n\n'
      + '1. Letakkan HP di holder atau dashboard sebelum berangkat.\n'
      + '2. Atau minta teman di sebelah untuk memegang HP.\n'
      + '3. Jangan mengetik, membuka obrolan, atau menyentuh layar saat melaju. Berhenti dulu di tempat aman jika perlu.\n\n'
      + 'Keselamatan Anda dan pengguna jalan lain lebih penting daripada cepat sampai.',
    ok: 'Mengerti, mulai', cancel: 'Batal', tone: 'warn', icon: '⚠'
  });
  if (!agreed) { $('btnStart').disabled = false; return; }

  try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch (e) { audioCtx = null; }
  $('btnStart').disabled = true;
  let group = null;
  try { const snap = await getDoc(doc(db, 'siaga_groups', gid)); group = snap.exists() ? snap.data() : null; } catch (e) { group = null; }
  if (!group || group.status !== 'active') { toast('Kelompok tidak aktif. Hubungi admin.', true); $('btnStart').disabled = false; return; }

  if (nav.dest) {
    $('btnStart').textContent = 'Menyiapkan rute…';
    for (let i = 0; i < 40 && nav.busy; i += 1) await new Promise((r) => setTimeout(r, 500));
    if (!nav.routes.length) await findRoute();
    $('btnStart').textContent = 'Mulai Perjalanan';
    if (!nav.routes.length && !(await ask({ title: 'Rute belum termuat', text: 'Rute ke tujuan belum berhasil dimuat. Mulai perjalanan tanpa garis rute? Rute akan dicoba lagi otomatis.', ok: 'Mulai saja', cancel: 'Tunggu', tone: 'warn', icon: '?' }))) {
      $('btnStart').disabled = false;
      return;
    }
  }
  trip = {
    groupId: gid, groupName: group.name, groupOwnerId: group.ownerId,
    vehicleId: vid, vehicleLabel: vehicle.label, driverName: drv.name,
    mode: $('selMode').value, speedWarn: Number(group.speedWarn) || 60, speedMax: Number(group.speedMax) || 80,
    startedAt: Date.now(), endedAt: 0, distanceM: 0, movingS: 0, maxKmh: 0,
    overWarnS: 0, overMaxS: 0, overMaxCount: 0, gapS: 0, gpsPoints: 0,
    events: [], path: [], last: null, lastKmh: 0, overMax: false, lastSample: 0, sampleEvery: 5000, lastAlert: 0, lastFix: 0
  };
  $('setup').hidden = true; $('live').hidden = false; $('summary').hidden = true;
  Object.assign(trip, navPlanSnapshot());
    navOnStart();
  liveStart();
  $('limitInfo').textContent = `Peringatan di atas ${trip.speedWarn} km/jam · batas maksimal ${trip.speedMax} km/jam`;
  paint();
  watchId = navigator.geolocation.watchPosition(onPos, onGeoError, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  tickId = setInterval(tick, 1000);
  lockScreen();
  persist();
}

function onGeoError(err) {
  if (err.code === 1) {
    toast('Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser.', true);
    if (trip && !trip.gpsPoints) { cleanupWatch(); localStorage.removeItem(DRAFT_KEY); resetToSetup(); }
  } else {
    $('spdState').textContent = 'Sinyal GPS hilang. Pastikan Anda di area terbuka…';
  }
}

function onPos(p) {
  if (!trip || trip.endedAt) return;
  const c = p.coords, now = p.timestamp || Date.now();
  if (c.accuracy > 60) { $('spdState').textContent = `Sinyal GPS lemah (±${Math.round(c.accuracy)} m). Di laptop akurasi memang rendah, gunakan HP.`; navWeak(c); return; }
  const pt = { la: c.latitude, lo: c.longitude, t: now };
  let kmh = 0, dist = 0, dt = 0;
  if (trip.last) {
    dt = (now - trip.last.t) / 1000;
    if (dt <= 0) return;
    dist = hav(trip.last, pt);
    const calc = (dist / dt) * 3.6;
    if (calc > 250 && dt < 15) return; // lompatan GPS tak wajar
    if (dt > 15) trip.gapS += Math.round(dt);
    kmh = c.speed != null && c.speed >= 0 ? c.speed * 3.6 : calc;
    if (dist < Math.max(2, c.accuracy * 0.3) && kmh < 3) { kmh = 0; dist = 0; }
  } else {
    kmh = c.speed != null && c.speed >= 0 ? c.speed * 3.6 : 0;
    trip.lastSample = 0;
  }
  const dtc = Math.min(dt, 10);
  trip.gpsPoints += 1; trip.lastFix = now;
  trip.distanceM += dist;
  if (kmh >= 3) trip.movingS += dtc;
  trip.lastKmh = kmh;
  if (kmh > trip.maxKmh) trip.maxKmh = kmh;
  if (kmh > trip.speedWarn) trip.overWarnS += dtc;
  if (kmh > trip.speedMax) {
    trip.overMaxS += dtc;
    if (!trip.overMax) {
      trip.overMax = true; trip.overMaxCount += 1;
      if (trip.events.length < 30) trip.events.push({ t: Math.round((now - trip.startedAt) / 1000), la: r5(pt.la), lo: r5(pt.lo), s: Math.round(kmh) });
    }
  } else if (kmh <= trip.speedMax - 3) {
    trip.overMax = false;
  }
  if (now - trip.lastSample >= trip.sampleEvery) {
    trip.path.push({ la: r5(pt.la), lo: r5(pt.lo), s: Math.round(kmh), t: Math.round((now - trip.startedAt) / 1000) });
    trip.lastSample = now;
    if (trip.path.length >= 300) { trip.path = trip.path.filter((_, i) => i % 2 === 0); trip.sampleEvery *= 2; }
  }
  trip.last = pt;
  navOnPos(pt, c.heading);
  liveSend(pt, kmh);
  alertIfNeeded(kmh, now);
  paint();
}

function alertIfNeeded(kmh, now) {
  const level = kmh > trip.speedMax ? 2 : kmh > trip.speedWarn ? 1 : 0;
  if (level && now - trip.lastAlert > (level === 2 ? 2500 : 6000)) {
    trip.lastAlert = now;
    beep(level === 2 ? 880 : 520, level === 2 ? 350 : 200);
    if (navigator.vibrate) navigator.vibrate(level === 2 ? [300, 100, 300] : [150]);
  }
}

function paint() {
  if (!trip) return;
  const kmh = trip.lastKmh;
  const level = kmh > trip.speedMax ? 2 : kmh > trip.speedWarn ? 1 : 0;
  $('speedBox').dataset.level = String(level);
  $('spd').textContent = String(Math.round(kmh));
  const stale = trip.lastFix && Date.now() - trip.lastFix > 10000;
  overAlert(kmh, Boolean(stale));
  $('spdState').textContent = !trip.gpsPoints ? 'Menunggu sinyal GPS…'
    : stale ? 'Sinyal GPS terhenti, periksa lokasi/layar…'
    : level === 2 ? 'MELEBIHI BATAS. PELANKAN SEKARANG!'
    : level === 1 ? 'Mendekati batas. Kurangi kecepatan.'
    : 'Kecepatan aman.';
  $('stDist').textContent = fmtKm(trip.distanceM);
  $('stDur').textContent = fmtDur((Date.now() - trip.startedAt) / 1000);
  $('stMax').textContent = `${Math.round(trip.maxKmh)} km/jam`;
  $('stOver').textContent = `${Math.round(trip.overMaxS)} dtk`;
}
let tickCount = 0;
function tick() { paint(); tickCount += 1; if (tickCount % 5 === 0) persist(); }

function cleanupWatch() {
  liveStop();
  hideOver();
  navOnStop();
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  clearInterval(tickId); tickId = null;
  try { wakeLock?.release(); } catch (e) { /* abaikan */ }
  wakeLock = null;
}

function finalize(t) {
  t.durationS = Math.min(86400, Math.max(0, Math.round((t.endedAt - t.startedAt) / 1000)));
  t.distanceM = Math.min(2000000, Math.round(t.distanceM));
  t.maxKmh = Math.min(250, Math.round(t.maxKmh));
  t.avgKmh = t.movingS >= 5 ? Math.min(250, Math.round((t.distanceM / t.movingS) * 3.6)) : 0;
  t.overWarnS = Math.round(t.overWarnS); t.overMaxS = Math.round(t.overMaxS);
  t.gapS = Math.round(t.gapS);
  return t;
}

function stopTrip() {
  cleanupWatch();
  trip.endedAt = Date.now();
  finalize(trip);
  if (trip.distanceM < 50 && trip.durationS < 30) {
    toast('Perjalanan terlalu singkat, tidak disimpan.');
    localStorage.removeItem(DRAFT_KEY); resetToSetup(); return;
  }
  persist();
  showSummary(trip);
}

function showSummary(t) {
  $('mapWrap').hidden = true;
  showTab('trip');
  $('setup').hidden = true; $('live').hidden = true; $('summary').hidden = false;
  $('sumError').hidden = true;
  $('sumStats').className = 'stats four';
  $('sumStats').innerHTML = [
    ['Jarak', fmtKm(t.distanceM)], ['Durasi', fmtDur(t.durationS)],
    ['Maks', `${t.maxKmh} km/jam`], ['Rata-rata bergerak', `${t.avgKmh} km/jam`],
    [`Di atas ${t.speedWarn}`, `${t.overWarnS} dtk`], [`Di atas ${t.speedMax}`, `${t.overMaxS} dtk (${t.overMaxCount}x)`],
    ['GPS terputus', `${t.gapS} dtk`], ['Jenis', MODE_LABEL[t.mode] || t.mode]
  ].map(([a, b]) => `<div class="stat"><small>${esc(a)}</small><b>${esc(b)}</b></div>`).join('');
}

function resetToSetup() {
  $('mapWrap').hidden = false; navSetupView();
  trip = null; tickCount = 0;
  $('live').hidden = true; $('summary').hidden = true; $('setup').hidden = false;
  $('draftBanner').hidden = true; $('sumNote').value = '';
  renderSetup();
}

async function saveTrip() {
  if (!trip || !trip.endedAt) return;
  const btn = $('btnSave');
  btn.disabled = true; btn.textContent = 'Menyimpan…'; $('sumError').hidden = true;
  const t = trip;
  const payload = {
    uid: me.uid, groupId: t.groupId, groupName: t.groupName, groupOwnerId: t.groupOwnerId,
    vehicleId: t.vehicleId, vehicleLabel: t.vehicleLabel, driverName: t.driverName, mode: t.mode,
    startedAt: t.startedAt, endedAt: t.endedAt, durationS: t.durationS, distanceM: t.distanceM,
    maxKmh: t.maxKmh, avgKmh: t.avgKmh, speedWarn: t.speedWarn, speedMax: t.speedMax,
    overWarnS: t.overWarnS, overMaxS: t.overMaxS, overMaxCount: t.overMaxCount, gapS: t.gapS,
    gpsPoints: t.gpsPoints, events: t.events, path: t.path,
    note: $('sumNote').value.trim().slice(0, 200), createdAt: Date.now()
  };
  if (Array.isArray(t.plan) && t.plan.length) payload.plan = t.plan;
  if (t.destLabel) payload.destLabel = String(t.destLabel).slice(0, 80);
  try {
    await withTimeout(setDoc(doc(collection(db, 'siaga_trips')), payload), 20000);
    localStorage.removeItem(DRAFT_KEY);
    toast('Perjalanan tersimpan di riwayat kelompok.');
    resetToSetup();
  } catch (err) {
    console.error('[menyasah] gagal menyimpan perjalanan:', err);
    const msg = err.code === 'permission-denied'
      ? 'Ditolak server: pastikan SIM Anda terverifikasi, kelompok aktif, dan kendaraan masih aktif.'
      : err.message || 'Gagal menyimpan. Data aman di perangkat, coba lagi.';
    $('sumError').textContent = msg; $('sumError').hidden = false;
  } finally {
    btn.disabled = false; btn.textContent = 'Simpan perjalanan';
  }
}

/* ---------- draft (pemulihan jika browser tertutup) ---------- */
function persist() {
  if (!trip || !me) return;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...trip, uid: me.uid, savedAt: Date.now() })); } catch (e) { /* abaikan */ }
}
function readDraft() {
  try { const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return d && d.uid === me.uid ? d : null; } catch (e) { return null; }
}
function checkDraft() {
  const d = readDraft();
  if (!d || (trip && !trip.endedAt)) { $('draftBanner').hidden = true; return; }
  $('draftInfo').textContent = ` ${d.groupName} · ${d.vehicleLabel} · ${fmtDate(d.startedAt)}`;
  $('draftBanner').hidden = false;
}
function reviewDraft() {
  const d = readDraft();
  if (!d) return;
  if (!d.endedAt) d.endedAt = d.savedAt || Date.now();
  trip = finalize(d);
  $('draftBanner').hidden = true;
  showSummary(trip);
}

/* ---------- riwayat ---------- */
function mapsLink(path) {
  const pts = Array.isArray(path) ? path : [];
  if (pts.length < 2) return '';
  const pick = (i) => `${pts[i].la},${pts[i].lo}`;
  const mid = [];
  const n = Math.min(8, pts.length - 2);
  for (let i = 1; i <= n; i += 1) mid.push(pick(Math.round((i * (pts.length - 1)) / (n + 1))));
  return `https://www.google.com/maps/dir/?api=1&origin=${pick(0)}&destination=${pick(pts.length - 1)}${mid.length ? `&waypoints=${mid.join('|')}` : ''}&travelmode=driving`;
}
let historyMap = new Map();
async function loadHistory() {
  const box = $('historyList');
  box.innerHTML = '<p class="hint">Memuat…</p>';
  try {
    const jobs = [getDocs(query(collection(db, 'siaga_trips'), where('uid', '==', me.uid)))];
    if (ownedGroups.length) jobs.push(getDocs(query(collection(db, 'siaga_trips'), where('groupOwnerId', '==', me.uid))));
    const map2 = new Map();
    (await Promise.all(jobs)).forEach((snap) => docs(snap).forEach((t) => map2.set(t.id, t)));
    const list = [...map2.values()].sort((a, b) => b.startedAt - a.startedAt).slice(0, 60);
    historyMap = new Map(list.map((t) => [t.id, t]));
    box.innerHTML = list.length ? list.map((t) => {
      const bad = t.overMaxS > 0;
      const link = mapsLink(t.path);
      return `<div class="trip"><div class="trip-head"><strong>${esc(t.groupName)} · ${esc(t.vehicleLabel)}</strong>
        <span class="badge ${bad ? 'bad' : 'ok'}">${bad ? `Melewati batas ${t.overMaxCount}x` : 'Sesuai batas'}</span></div>
        <div class="trip-meta">${esc(fmtDate(t.startedAt))} · ${esc(t.driverName)} · ${esc(MODE_LABEL[t.mode] || t.mode)}</div>
        <div class="trip-meta">${fmtKm(t.distanceM)} · ${fmtDur(t.durationS)} · maks ${t.maxKmh} km/jam · rata-rata ${t.avgKmh} km/jam · di atas ${t.speedMax}: ${t.overMaxS} dtk${t.gapS ? ` · GPS putus ${t.gapS} dtk` : ''}</div>
        ${t.note ? `<div class="trip-meta">Catatan: ${esc(t.note)}</div>` : ''}
        <div class="actions">${link ? `<a class="btn sm alt" href="${link}" target="_blank" rel="noopener noreferrer">Rute di Google Maps</a>` : ''}
        <button class="btn sm" type="button" data-share="${esc(t.id)}">Kartu perjalanan</button></div></div>`;
    }).join('') : '<p class="hint">Belum ada perjalanan tersimpan.</p>';
  } catch (err) {
    console.error('[menyasah] riwayat gagal dimuat:', err);
    box.innerHTML = `<p class="notice bad">Riwayat gagal dimuat (${esc(err.code || 'unknown')}).</p>`;
  }
}
/* ---------- tab kelompok & SIM ---------- */
function renderGroupPanel() {
  $('drvGroup').innerHTML = activeGroups.length
    ? activeGroups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}${g.area ? ` · ${esc(g.area)}` : ''}</option>`).join('')
    : '<option value="">Belum ada kelompok aktif</option>';
  const f = $('formDriver').elements;
  if (!f.dname.value) f.dname.value = me.displayName || '';
  $('myDrivers').innerHTML = drivers.length
    ? drivers.map((d) => `<div class="row"><div><strong>${esc(d.groupName)}</strong><small>${esc(d.name)} · SIM ${esc(d.simClass)} · s.d. ${esc(d.simExpiry)}</small></div>${simBadge(d)}</div>`).join('')
    : '<p class="hint">Belum ada pendaftaran.</p>';

  const box = $('ownerBox');
  if (!ownedGroups.length) { box.innerHTML = ''; return; }
  const label = { pending: ['Menunggu persetujuan admin', ''], active: ['Aktif', 'ok'], rejected: ['Ditolak', 'bad'], suspended: ['Ditangguhkan', 'bad'] };
  box.innerHTML = ownedGroups.map((g) => {
    const [txt, cls] = label[g.status] || [g.status, ''];
    const vehicles = ownerVehicles.filter((v) => v.groupId === g.id);
    const roster = ownerDrivers.filter((d) => d.groupId === g.id);
    const body = g.status !== 'active' ? '<p class="hint">Kendaraan bisa ditambahkan setelah kelompok aktif.</p>' : `
      <h3 style="margin-top:14px">Kendaraan</h3>
      ${vehicles.map((v) => `<div class="row"><div><strong>${esc(v.label)}</strong><small>${esc(v.plate)} · ${esc(v.type)}</small></div>
        <button class="btn sm alt" type="button" data-toggle-vehicle="${esc(v.id)}" data-active="${v.active ? '1' : '0'}">${v.active ? 'Nonaktifkan' : 'Aktifkan'}</button></div>`).join('') || '<p class="hint">Belum ada kendaraan.</p>'}
      <form data-add-vehicle="${esc(g.id)}" style="margin-top:12px">
        <label>Nama armada<input name="label" maxlength="40" placeholder="Armada 01" required></label>
        <label>Plat nomor<input name="plate" maxlength="12" placeholder="DA 1234 XX" required></label>
        <label>Jenis<select name="vtype"><option value="pemadam">Mobil pemadam</option><option value="rescue">Rescue / ambulans</option><option value="pickup">Pickup / ringan</option><option value="motor">Motor</option></select></label>
        <button class="btn sm" type="submit">Tambah kendaraan</button>
      </form>
      <h3 style="margin-top:14px">Pengemudi terdaftar</h3>
      ${roster.map((d) => `<div class="row"><div><strong>${esc(d.name)}</strong><small>SIM ${esc(d.simClass)} · s.d. ${esc(d.simExpiry)}</small></div>${simBadge(d)}</div>`).join('') || '<p class="hint">Belum ada pengemudi.</p>'}`;
    return `<div class="card"><h2>${esc(g.name)} <span class="badge ${cls}">${esc(txt)}</span></h2>
      <p class="hint">${esc(g.area || '')} · peringatan ${g.speedWarn} / maks ${g.speedMax} km/jam</p>${body}</div>`;
  }).join('');
}

async function submitDriver(e) {
  e.preventDefault();
  const f = e.target.elements;
  const gid = f.group.value;
  const group = activeGroups.find((g) => g.id === gid);
  const name = f.dname.value.trim(), phone = f.dphone.value.trim(), expiry = f.simExpiry.value;
  if (!group) return toast('Pilih kelompok.', true);
  if (name.length < 2) return toast('Nama minimal 2 karakter.', true);
  if (!PHONE_RE.test(phone)) return toast('Nomor HP belum valid.', true);
  if (!expiry || expiry < todayWita()) return toast('Masa berlaku SIM sudah lewat atau belum diisi.', true);
  const id = `${me.uid}_${gid}`;
  const auto = await autoVerifyOn();
  const base = { name, phone, simClass: f.simClass.value, simExpiry: expiry, simStatus: auto ? 'verified' : 'unverified', updatedAt: Date.now() };
  if (auto) base.auto = true;
  try {
    if (drivers.some((d) => d.id === id)) await updateDoc(doc(db, 'siaga_drivers', id), auto ? base : { ...base, auto: deleteField() });
    else await setDoc(doc(db, 'siaga_drivers', id), { uid: me.uid, groupId: gid, groupName: group.name, groupOwnerId: group.ownerId, ...base, createdAt: Date.now() });
    toast(auto ? 'Terdaftar dan otomatis terverifikasi.' : 'Terkirim. Tunggu verifikasi SIM oleh admin.');
    await loadDrivers(); renderSetup(); renderGroupPanel();
  } catch (err) {
    console.error('[menyasah] daftar pengemudi gagal:', err);
    toast(`Gagal mendaftar (${err.code || 'unknown'}).`, true);
  }
}

async function submitGroup(e) {
  e.preventDefault();
  const f = e.target.elements;
  const name = f.gname.value.trim(), phone = f.gphone.value.trim();
  if (name.length < 3) return toast('Nama kelompok minimal 3 karakter.', true);
  if (!PHONE_RE.test(phone)) return toast('Nomor HP belum valid.', true);
  const now = Date.now();
  const auto = await autoVerifyOn();
  const data = {
    name, area: f.garea.value.trim(), contactPhone: phone, ownerId: me.uid,
    status: auto ? 'active' : 'pending', speedWarn: 60, speedMax: 80, createdAt: now, updatedAt: now
  };
  if (auto) data.auto = true;
  try {
    await setDoc(doc(collection(db, 'siaga_groups')), data);
    e.target.reset();
    toast(auto ? 'Kelompok langsung aktif (verifikasi otomatis).' : 'Kelompok diajukan. Menunggu persetujuan admin.');
    await Promise.all([loadOwned(), loadActiveGroups()]); renderGroupPanel();
  } catch (err) {
    console.error('[menyasah] ajukan kelompok gagal:', err);
    toast(`Gagal mengajukan (${err.code || 'unknown'}).`, true);
  }
}

async function submitVehicle(e) {
  const form = e.target.closest('[data-add-vehicle]');
  if (!form) return;
  e.preventDefault();
  const f = form.elements;
  const label = f.label.value.trim(), plate = f.plate.value.trim().toUpperCase();
  if (label.length < 2 || plate.length < 3) return toast('Isi nama armada dan plat nomor.', true);
  try {
    await setDoc(doc(collection(db, 'siaga_vehicles')), {
      groupId: form.dataset.addVehicle, ownerId: me.uid, label, plate, type: f.vtype.value, active: true, createdAt: Date.now()
    });
    toast('Kendaraan ditambahkan.');
    await loadOwnerVehicles(); renderGroupPanel();
  } catch (err) {
    console.error('[menyasah] tambah kendaraan gagal:', err);
    toast(`Gagal menambah kendaraan (${err.code || 'unknown'}).`, true);
  }
}

async function toggleVehicle(e) {
  const btn = e.target.closest('[data-toggle-vehicle]');
  if (!btn) return;
  try {
    await updateDoc(doc(db, 'siaga_vehicles', btn.dataset.toggleVehicle), { active: btn.dataset.active !== '1' });
    await loadOwnerVehicles(); renderGroupPanel();
  } catch (err) {
    toast(`Gagal mengubah kendaraan (${err.code || 'unknown'}).`, true);
  }
}

/* =====================================================================
 * PETA & RUTE (Leaflet + OpenStreetMap, rute OSRM, cari tempat Nominatim)
 * Catatan: tidak ada data macet real-time pada layanan gratis.
 * ===================================================================== */
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';
const BJM_CENTER = [-3.3194, 114.5908];
let map = null, routeLines = [], destMarker = null, meMarker = null;
const nav = { dest: null, routes: [], sel: 0, steps: [], stepIdx: 1, off: 0, lastReroute: 0, follow: true, busy: false };

function navInit() {
  if (map) return;
  if (typeof L === 'undefined') { $('mapWrap').hidden = true; return; } // Leaflet gagal dimuat: fitur lain tetap jalan
  map = L.map('map').setView(BJM_CENTER, 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  map.on('click', (e) => { if (!trip || trip.endedAt) setDest(e.latlng.lat, e.latlng.lng, 'Pin di peta'); });
  map.on('dragstart', () => { if (trip && !trip.endedAt) { nav.follow = false; $('btnRecenter').hidden = false; } });
  $('btnRecenter').addEventListener('click', () => {
    nav.follow = true; $('btnRecenter').hidden = true;
    if (trip?.last) map.setView([trip.last.la, trip.last.lo], 17);
  });
  $('btnLocate').addEventListener('click', () => locateMe(false));
  $('btnDestSearch').addEventListener('click', () => searchPlace(true));
  $('destQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchPlace(true); } });
  $('destQ').addEventListener('input', () => {
    clearTimeout(searchTimer);
    const v = $('destQ').value.trim();
    if (v.length < 3) { $('destResults').innerHTML = ''; return; }
    searchTimer = setTimeout(() => searchPlace(false), 400);
  });
  $('btnRoute').addEventListener('click', findRoute);
  $('routeChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-route]');
    if (b) selectRoute(Number(b.dataset.route));
  });
  setTimeout(() => map.invalidateSize(), 100);
  locateMe(true); // coba otomatis saat dibuka (diam jika gagal)
}

function clearRoutes() {
  routeLines.forEach((l) => l.remove());
  routeLines = []; nav.routes = []; nav.steps = [];
  $('routeBox').hidden = true;
}

function setDest(la, lo, label) {
  if (!map) return;
    nav.dest = { la, lo, label };
  nav.fireId = '';
  if (destMarker) destMarker.remove();
  destMarker = L.marker([la, lo]).addTo(map);
  map.panTo([la, lo]);
  clearRoutes();
  $('btnRoute').disabled = false;
  $('destInfo').textContent = `Tujuan: ${label || `${la.toFixed(5)}, ${lo.toFixed(5)}`}`;
  findRoute(); // langsung cari & gambar rute
}

let searchSeq = 0, searchTimer = null;

function parseMapsLink(s) {
  if (!/^https?:\/\//i.test(s)) return null;
  const m = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
    || s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
    || s.match(/[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const la = Number(m[1]), lo = Number(m[2]);
  return Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? { la, lo } : null;
}

async function searchPlace(full) {
  const q = $('destQ').value.trim();
  const box = $('destResults');
  if (!q) { box.innerHTML = ''; return; }

  const link = parseMapsLink(q);
  if (link) { setDest(link.la, link.lo, 'Titik dari link Google Maps'); box.innerHTML = ''; return; }
  if (/^https?:\/\//i.test(q)) {
    box.innerHTML = '<p class="notice bad">Link ini tidak berisi koordinat (kemungkinan link pendek). Buka linknya, lalu salin link panjang dari address bar.</p>';
    return;
  }
  if (q.length < 3) return;

  const seq = ++searchSeq;
  box.innerHTML = '<p class="hint">Mencari…</p>';
  const c = map.getCenter();
  const origin = { la: c.lat, lo: c.lng };
  const enc = encodeURIComponent(q);

  const photon = fetch(`https://photon.komoot.io/api/?q=${enc}&limit=8&lat=${c.lat}&lon=${c.lng}`)
    .then((r) => r.json())
    .then((j) => (j.features || [])
      .filter((f) => !f.properties.countrycode || f.properties.countrycode === 'ID')
      .map((f) => {
        const p = f.properties;
        const road = [p.street, p.housenumber].filter(Boolean).join(' ');
        const sub = [road, p.district || p.locality, p.city, p.state].filter(Boolean).join(', ');
        return { name: p.name || road || 'Tempat', sub, la: f.geometry.coordinates[1], lo: f.geometry.coordinates[0] };
      }));
  // Nominatim hanya saat tombol Cari / Enter (aturan pemakaian: tidak untuk autocomplete)
  const nomi = full
    ? fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&countrycodes=id&accept-language=id&viewbox=114.30,-3.00,114.90,-3.60&bounded=0&q=${enc}`)
      .then((r) => r.json())
      .then((arr) => arr.map((p) => {
        const parts = String(p.display_name).split(',').map((x) => x.trim());
        return { name: p.name || parts[0], sub: parts.slice(1, 4).join(', '), la: Number(p.lat), lo: Number(p.lon) };
      }))
    : Promise.resolve([]);

  const [a, b] = await Promise.allSettled([withTimeout(photon, 10000), withTimeout(nomi, 12000)]);
  if (seq !== searchSeq) return; // ada pencarian yang lebih baru

  const seen = new Set();
  const list = [...(a.value || []), ...(b.value || [])]
    .filter((p) => Number.isFinite(p.la) && Number.isFinite(p.lo))
    .filter((p) => { const k = `${p.la.toFixed(4)},${p.lo.toFixed(4)}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .map((p) => ({ ...p, d: hav(origin, p) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, 8);

  if (!list.length) {
    box.innerHTML = `<p class="hint">Tidak ditemukan di peta kami. Data tempat kami dari OpenStreetMap, jadi sebagian toko belum ada.</p>
      <a class="btn sm alt" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${enc}">Cari di Google Maps</a>
      <p class="hint">Cara: cari di Google Maps, salin link panjang dari address bar, tempel di kolom ini. Atau ketuk peta untuk menaruh pin.</p>`;
    return;
  }
  const dist = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
  box.innerHTML = list.map((p, i) =>
    `<button type="button" class="place" data-i="${i}"><b>${esc(p.name)}</b> · ${dist(p.d)}<br><small>${esc(p.sub)}</small></button>`).join('')
    + `<p class="hint">Tidak ada tempatnya? <a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${enc}">Cari di Google Maps</a>, lalu tempel link-nya di sini.</p>`;
  box.onclick = (e) => {
    const bt = e.target.closest('[data-i]');
    if (!bt) return;
    const p = list[Number(bt.dataset.i)];
    setDest(p.la, p.lo, [p.name, p.sub.split(',')[0]].filter(Boolean).join(', '));
    box.innerHTML = '';
  };
}

function getHere() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Perangkat tidak mendukung GPS.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ la: p.coords.latitude, lo: p.coords.longitude, acc: p.coords.accuracy }),
      (e) => reject(new Error(e.code === 1 ? 'Izin lokasi ditolak. Klik ikon gembok di address bar, izinkan Lokasi.' : 'Lokasi tidak ditemukan. Coba di area terbuka.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}
function stepText(s) {
  const m = s.maneuver || {};
  const mods = { left: 'kiri', right: 'kanan', 'slight left': 'serong kiri', 'slight right': 'serong kanan', 'sharp left': 'tajam ke kiri', 'sharp right': 'tajam ke kanan', straight: 'lurus', uturn: 'putar balik' };
  const mod = mods[m.modifier] || '';
  const road = s.name ? ` ke ${s.name}` : '';
  if (m.type === 'depart') return `Mulai${road}`;
  if (m.type === 'arrive') return 'Tiba di tujuan';
  if (m.type === 'roundabout' || m.type === 'rotary') return `Masuk bundaran, ambil jalan keluar ke-${m.exit || 1}${road}`;
  if (m.modifier === 'uturn') return `Putar balik${road}`;
  if (m.type === 'fork') return `Ambil jalur ${mod}${road}`;
  if (m.type === 'merge') return `Gabung ${mod}${road}`;
  if (m.type === 'new name' || m.type === 'continue' || m.modifier === 'straight') return `Lurus${road}`;
  return mod ? `Belok ${mod}${road}` : `Lanjut${road}`;
}

async function fetchRoutes(from, to) {
  const url = `${OSRM_URL}/${from.lo},${from.la};${to.lo},${to.la}?alternatives=true&steps=true&overview=full&geometries=geojson`;
  const res = await withTimeout(fetch(url), 15000);
  const data = await res.json();
  if (data.code !== 'Ok' || !data.routes?.length) throw new Error('Rute tidak ditemukan.');
  const routes = data.routes.map((r) => ({
    coords: r.geometry.coordinates.map(([lo, la]) => [la, lo]),
    dur: r.duration, dist: r.distance,
    steps: r.legs.flatMap((l) => l.steps).map((s) => ({ la: s.maneuver.location[1], lo: s.maneuver.location[0], text: stepText(s) }))
  }));
  const shortest = routes.reduce((best, r, i) => (r.dist < routes[best].dist ? i : best), 0);
  routes.forEach((r, i) => { r.label = i === 0 ? 'Tercepat' : (i === shortest && shortest !== 0 ? 'Terpendek' : `Alternatif ${i}`); });
  return routes;
}

async function findRoute() {
  if (!nav.dest) return;
  if (nav.busy) { nav.again = true; return; } // tujuan berganti saat proses: ulangi setelah selesai
  nav.busy = true;
  const btn = $('btnRoute');
  const dest = nav.dest;
  btn.disabled = true; btn.textContent = 'Mencari rute…';
  try {
    const here = await getHere();
    const routes = await fetchRoutes(here, dest);
    if (nav.dest !== dest) return; // tujuan sudah diganti, hasil dibuang
    nav.routes = routes;
    nav.sel = 0;
    drawRoutes(true);
    $('routeBox').hidden = false;
    $('gmapsLink').href = `https://www.google.com/maps/dir/?api=1&origin=${here.la},${here.lo}&destination=${dest.la},${dest.lo}&travelmode=driving`;
  } catch (err) {
    toast(err.message || 'Rute gagal dimuat. Tekan "Cari rute" untuk mencoba lagi.', true);
  } finally {
    nav.busy = false;
    btn.disabled = !nav.dest;
    btn.textContent = 'Cari rute dari lokasi saya';
    if (nav.again) { nav.again = false; findRoute(); }
  }
}

function drawRoutes(fit) {
  routeLines.forEach((l) => l.remove());
  routeLines = [];
  nav.routes.forEach((r, i) => {
    if (i === nav.sel) return;
    const line = L.polyline(r.coords, { color: '#8a99ab', weight: 6, opacity: 0.8 }).addTo(map);
    line.on('click', () => { if (!trip || trip.endedAt) selectRoute(i); });
    routeLines.push(line);
  });
  const sel = nav.routes[nav.sel];
  const main = L.polyline(sel.coords, { color: '#1a73e8', weight: 8, opacity: 0.95 }).addTo(map);
  routeLines.push(main);
  if (fit) map.fitBounds(main.getBounds(), { padding: [30, 30] });
  nav.steps = sel.steps; nav.stepIdx = 1;
  $('routeChips').innerHTML = nav.routes.map((r, i) =>
    `<button type="button" class="chip ${i === nav.sel ? 'on' : ''}" data-route="${i}">${esc(r.label)}<small>${Math.max(1, Math.round(r.dur / 60))} mnt · ${(r.dist / 1000).toFixed(1)} km</small></button>`).join('');
}
function selectRoute(i) { nav.sel = i; drawRoutes(false); }

/* ----- saat perjalanan berjalan ----- */
function navOnStart() {
  if (!map) return;
  $('mapWrap').hidden = false;
  $('mapWrap').classList.add('live'); document.body.classList.add('is-live');
  driverMode(true);
  nav.follow = true; nav.off = 0; nav.lastReroute = Date.now();
  nav.stepIdx = 1; nav.idx = 0; nav.prev = null; nav.hd = null;
  $('btnRecenter').hidden = true; $('btnLocate').hidden = true;
  const hasRoute = nav.routes.length > 0;
  liveRoute();
  if (live.trail) { live.trail.remove(); live.trail = null; }
  if (!hasRoute) live.trail = L.polyline([], { color: '#ff5c7a', weight: 5, opacity: 0.9 }).addTo(map);
  $('navBanner').hidden = !hasRoute;
  if (hasRoute) { $('navDist').textContent = ''; $('navText').textContent = 'Menunggu sinyal GPS…'; $('navSub').textContent = ''; }
  setTimeout(() => { map.invalidateSize(); if (live.rest) map.fitBounds(live.rest.getBounds(), { padding: [30, 30] }); }, 150);
}

function navOnPos(pt, heading) {
  if (!map) return;
  const ll = [pt.la, pt.lo];
  let hd = Number.isFinite(heading) ? heading : null;
  if (hd === null && nav.prev && hav(nav.prev, pt) > 3) hd = bearing(nav.prev, pt);
  if (hd !== null) nav.hd = hd;
  nav.prev = pt;
  showMe(pt.la, pt.lo, 0, nav.hd ?? null);
  if (live.trail) live.trail.addLatLng(ll);
  if (nav.follow) {
    const k = trip ? trip.lastKmh : 0;
    map.setView(ll, k > 50 ? 15 : k > 25 ? 16 : 17, { animate: true });
  }

  if (nav.dest && !nav.routes.length) { ensureLiveRoute(pt); return; }
  const route = nav.routes[nav.sel];
  if (!route || !live.rest) return;
  ensureCum(route);

  // posisi terdekat pada rute (cari ke depan dulu, baru seluruh rute jika jauh)
  let best = nav.idx, bd = Infinity;
  const scan = (from, to) => {
    for (let i = from; i <= to; i += 1) {
      const d = hav(pt, { la: route.coords[i][0], lo: route.coords[i][1] });
      if (d < bd) { bd = d; best = i; }
    }
  };
  scan(nav.idx, Math.min(route.coords.length - 1, nav.idx + 80));
  if (bd > 70) scan(0, route.coords.length - 1);
  if (bd <= 70) nav.idx = best;
  live.done.setLatLngs(route.coords.slice(0, nav.idx + 1));
  live.rest.setLatLngs([ll, ...route.coords.slice(nav.idx + 1)]);

  // banner belokan
  if (nav.steps.length) {
    while (nav.stepIdx < nav.steps.length - 1 && hav(pt, nav.steps[nav.stepIdx]) < 30) nav.stepIdx += 1;
    const step = nav.steps[nav.stepIdx];
    const d = hav(pt, step);
    $('navDist').textContent = d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`;
    $('navText').textContent = step.text;
  }
  const total = route.cum[route.cum.length - 1] || 1;
  const remain = Math.max(0, total - route.cum[nav.idx]);
  const etaS = route.dur * (remain / total);
  const arrive = new Date(Date.now() + etaS * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  $('navSub').textContent = `Sisa ${remain >= 1000 ? `${(remain / 1000).toFixed(1)} km` : `${Math.round(remain)} m`} · tiba ±${arrive} (tanpa macet)`;

  // keluar jalur?
  nav.off = bd > 70 ? nav.off + 1 : 0;
  if (nav.off >= 4 && Date.now() - nav.lastReroute > 20000 && !nav.busy) reroute(pt);
}

async function reroute(pt) {
  nav.busy = true; nav.lastReroute = Date.now();
  $('navText').textContent = 'Keluar jalur. Menghitung ulang rute…';
  try {
    const routes = await fetchRoutes(pt, nav.dest);
    nav.routes = [routes[0]]; nav.sel = 0; nav.off = 0;
    liveRoute();
    $('routeChips').innerHTML = '';
  } catch (err) {
    $('navText').textContent = 'Rute baru gagal dimuat. Ikuti jalan, mencoba lagi…';
  } finally { nav.busy = false; }
}

function navOnStop() {
  document.body.classList.remove('is-live');
  driverMode(false);
  $('mapWrap').classList.remove('live');
  $('navBanner').hidden = true;
  nav.follow = false;
}

function navSetupView() {
  if (!map) return;
  liveClear();
  routeLines.forEach((l) => l.remove()); routeLines = [];
  if (meMarker) { meMarker.remove(); meMarker = null; }
  if (accCircle) { accCircle.remove(); accCircle = null; }
  if (destMarker) { destMarker.remove(); destMarker = null; }
  nav.dest = null; nav.fireId = ''; nav.routes = []; nav.steps = []; nav.idx = 0;
  $('routeBox').hidden = true; $('btnRoute').disabled = true;
  $('destInfo').textContent = 'Atau ketuk peta untuk menaruh pin tujuan.';
  $('btnLocate').hidden = false; $('btnRecenter').hidden = true;
  setTimeout(() => map.invalidateSize(), 100);
  locateMe(true);
}

/* ===== lokasi saya ===== */
let accCircle = null;

function showMe(la, lo, acc, heading) {
  if (!map) return;
  if (!meMarker) {
    const icon = L.divIcon({
      className: '', iconSize: [40, 40], iconAnchor: [20, 20],
      html: '<div class="me-arrow nohd"><svg viewBox="0 0 40 40" width="40" height="40"><path d="M20 2 L29 16 H11 Z" fill="#1a73e8" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="20" r="9" fill="#1a73e8" stroke="#fff" stroke-width="3"/></svg></div>'
    });
    meMarker = L.marker([la, lo], { icon, zIndexOffset: 1000 }).addTo(map);
  } else meMarker.setLatLng([la, lo]);
  const el = meMarker.getElement()?.querySelector('.me-arrow');
  if (el) {
    const has = Number.isFinite(heading);
    el.classList.toggle('nohd', !has);
    if (has) el.style.transform = `rotate(${Math.round(heading)}deg)`;
  }
  if (accCircle) { accCircle.remove(); accCircle = null; }
  if (acc > 15) accCircle = L.circle([la, lo], { radius: acc, color: '#1a73e8', weight: 1, fillOpacity: 0.12 }).addTo(map);
}

function navWeak(c) {
  showMe(c.latitude, c.longitude, c.accuracy);
  if (nav.follow && map) map.setView([c.latitude, c.longitude], 15);
}

async function locateMe(silent) {
  if (!map) return;
  const btn = $('btnLocate'), info = $('locInfo');
  btn.disabled = true; btn.textContent = 'Mencari…';
  try {
    const p = await getHere();
    showMe(p.la, p.lo, p.acc);
    map.setView([p.la, p.lo], p.acc > 500 ? 14 : 16);
    const a = Math.round(p.acc);
    info.textContent = a > 60
      ? `Lokasi kasar (±${a} m). Perangkat ini kemungkinan tidak punya GPS. Untuk perjalanan sungguhan pakai HP.`
      : `Lokasi ditemukan (±${a} m).`;
  } catch (err) {
    if (!silent) toast(err.message, true);
    info.textContent = silent ? '' : err.message;
  } finally {
    btn.disabled = false; btn.textContent = 'Lokasi saya';
  }
}

/* ===== lapisan rute saat perjalanan (gaya ojol) ===== */
const live = { casing: null, done: null, rest: null, trail: null };
function liveClear() {
  Object.keys(live).forEach((k) => { if (live[k]) { live[k].remove(); live[k] = null; } });
}
function ensureCum(r) {
  if (r.cum) return;
  r.cum = [0];
  for (let i = 1; i < r.coords.length; i += 1) {
    r.cum[i] = r.cum[i - 1] + hav({ la: r.coords[i - 1][0], lo: r.coords[i - 1][1] }, { la: r.coords[i][0], lo: r.coords[i][1] });
  }
}
function liveRoute() {
  ['casing', 'done', 'rest'].forEach((k) => { if (live[k]) { live[k].remove(); live[k] = null; } });
  routeLines.forEach((l) => l.remove()); routeLines = [];
  const r = nav.routes[nav.sel];
  if (!r) return;
  ensureCum(r);
  live.casing = L.polyline(r.coords, { color: '#ffffff', weight: 13, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
  live.done = L.polyline([], { color: '#9aa7b5', weight: 8, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
  live.rest = L.polyline(r.coords, { color: '#1a73e8', weight: 8, opacity: 1, lineCap: 'round', lineJoin: 'round' }).addTo(map);
  nav.steps = r.steps; nav.stepIdx = 1; nav.idx = 0;
}
function bearing(a, b) {
  const k = Math.PI / 180;
  const y = Math.sin((b.lo - a.lo) * k) * Math.cos(b.la * k);
  const x = Math.cos(a.la * k) * Math.sin(b.la * k) - Math.sin(a.la * k) * Math.cos(b.la * k) * Math.cos((b.lo - a.lo) * k);
  return (Math.atan2(y, x) / k + 360) % 360;
}

/* ===== kartu perjalanan (gaya Strava) ===== */
let shareT = null, shareImg = null;

function loadImg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Foto tidak bisa dibaca.')); };
    img.src = url;
  });
}
function shareInit() {
  $('btnShare').addEventListener('click', () => openShare(trip));
  $('historyList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-share]');
    if (b) openShare(historyMap.get(b.dataset.share));
  });
  $('btnShClose').addEventListener('click', () => { $('shareModal').hidden = true; });
  $('btnShCam').addEventListener('click', () => $('fileCam').click());
  $('btnShGal').addEventListener('click', () => $('fileGal').click());
  $('btnShNone').addEventListener('click', () => { shareImg = null; drawShareCard(shareT, null); });
  ['fileCam', 'fileGal'].forEach((id) => $(id).addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { shareImg = await loadImg(file); await drawShareCard(shareT, shareImg); }
    catch (err) { toast(err.message || 'Foto gagal dibuka.', true); }
  }));
  $('btnShDl').addEventListener('click', () => exportCard(false));
  $('btnShShare').addEventListener('click', () => exportCard(true));
}
async function openShare(t) {
  if (!t) return;
  shareT = t; shareImg = null;
  $('shareModal').hidden = false;
  await drawShareCard(t, null);
}
async function exportCard(share) {
  const cv = $('shareCanvas');
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
  if (!blob) { toast('Gambar gagal dibuat.', true); return; }
  const name = `menyasah-api-${new Date(shareT.startedAt).toISOString().slice(0, 10)}.jpg`;
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Menyasah Api' }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function projectPath(pts, box) {
  const lat0 = pts.reduce((s, p) => s + p.la, 0) / pts.length;
  const kx = Math.cos(lat0 * Math.PI / 180);
  const xs = pts.map((p) => p.lo * kx), ys = pts.map((p) => -p.la);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = (maxX - minX) || 1e-6, h = (maxY - minY) || 1e-6;
  const sc = Math.min(box.w / w, box.h / h);
  const ox = box.x + (box.w - w * sc) / 2, oy = box.y + (box.h - h * sc) / 2;
  return pts.map((p, i) => ({ x: ox + (xs[i] - minX) * sc, y: oy + (ys[i] - minY) * sc, s: p.s || 0 }));
}
async function drawShareCard(t, img) {
  const cv = $('shareCanvas'), ctx = cv.getContext('2d'), W = 1080, H = 1920;
  try { await Promise.all([document.fonts.load('800 80px "Bricolage Grotesque"'), document.fonts.load('600 32px "Inter"')]); } catch (e) { /* abaikan */ }
  const FD = '"Bricolage Grotesque","Inter",system-ui,sans-serif', FB = '"Inter",system-ui,sans-serif';
  ctx.clearRect(0, 0, W, H);
  ctx.shadowColor = 'transparent';

  // latar
  if (img) {
    const s = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  } else {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#12315c'); bg.addColorStop(1, '#0b2342');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  }
  const ov = ctx.createLinearGradient(0, 0, 0, H);
  ov.addColorStop(0, 'rgba(5,15,30,.72)'); ov.addColorStop(0.28, 'rgba(5,15,30,.18)');
  ov.addColorStop(0.6, 'rgba(5,15,30,.25)'); ov.addColorStop(1, 'rgba(5,15,30,.92)');
  ctx.fillStyle = ov; ctx.fillRect(0, 0, W, H);

  const text = (s, x, y, font, color, align = 'left') => {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align;
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 10;
    ctx.fillText(s, x, y); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
  };

  // header (di bawah zona atas story)
  text('MENYASAH API', 90, 300, `700 32px ${FB}`, '#ffd66b');
  text(String(t.groupName || '').slice(0, 24), 90, 372, `800 70px ${FD}`, '#ffffff');
  text(`${t.vehicleLabel || ''} · ${fmtDate(t.startedAt)}`, 90, 422, `500 30px ${FB}`, 'rgba(255,255,255,.88)');
  if (t.destLabel) text(`Tujuan: ${String(t.destLabel).slice(0, 40)}`, 90, 466, `600 28px ${FB}`, 'rgba(255,255,255,.92)');

  // rute: rencana (biru) + jejak aktual (warna kecepatan)
  const clean = (a) => (Array.isArray(a) ? a : []).filter((p) => Number.isFinite(p.la) && Number.isFinite(p.lo));
  const planRaw = clean(t.plan), pathRaw = clean(t.path);
  const sets = [planRaw, pathRaw].filter((a) => a.length >= 2);
  if (sets.length) {
    const proj = projectMulti(sets, { x: 130, y: 560, w: 820, h: 640 });
    const planPts = planRaw.length >= 2 ? proj[0] : null;
    const pathPts = pathRaw.length >= 2 ? proj[planPts ? 1 : 0] : null;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const trace = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); };

    if (planPts) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 28; trace(planPts);
      ctx.strokeStyle = '#4da3ff'; ctx.lineWidth = 18; trace(planPts);
    }
    if (pathPts) {
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = planPts ? 14 : 26; trace(pathPts);
      ctx.lineWidth = planPts ? 8 : 15;
      for (let i = 1; i < pathPts.length; i += 1) {
        const s = pathPts[i].s;
        ctx.strokeStyle = s > t.speedMax ? '#ff3b5c' : s > t.speedWarn ? '#ffd66b' : '#3ddc84';
        ctx.beginPath(); ctx.moveTo(pathPts[i - 1].x, pathPts[i - 1].y); ctx.lineTo(pathPts[i].x, pathPts[i].y); ctx.stroke();
      }
    }
    const dot = (p, color) => {
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 21, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill();
    };
    const flag = (p) => {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 62); ctx.stroke();
      ctx.fillStyle = '#ff3b5c'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 62); ctx.lineTo(p.x + 44, p.y - 47); ctx.lineTo(p.x, p.y - 32); ctx.closePath(); ctx.stroke(); ctx.fill();
      dot(p, '#ff3b5c');
    };
    const startPt = (pathPts || planPts)[0];
    dot(startPt, '#3ddc84');
    if (planPts) flag(planPts[planPts.length - 1]);
    else dot(pathPts[pathPts.length - 1], '#ff3b5c');

    const leg = [];
    if (planPts) leg.push(['#4da3ff', 'Rute tujuan']);
    if (pathPts) leg.push(['#3ddc84', `≤ ${t.speedWarn}`], ['#ffd66b', `> ${t.speedWarn}`], ['#ff3b5c', `> ${t.speedMax}`]);
    let lx = 90;
    leg.forEach(([c, label]) => {
      ctx.fillStyle = c; ctx.fillRect(lx, 1246, 26, 14);
      text(label, lx + 36, 1260, `600 24px ${FB}`, '#fff');
      lx += 36 + ctx.measureText(label).width + 30;
    });
  } else {
    text('Rute tidak tersedia (data GPS terlalu sedikit)', W / 2, 880, `600 30px ${FB}`, 'rgba(255,255,255,.8)', 'center');
  }

  // statistik
  const km = (t.distanceM / 1000).toFixed(t.distanceM < 10000 ? 2 : 1);
  const stat = (label, value, unit, x, y) => {
    text(label.toUpperCase(), x, y, `600 26px ${FB}`, 'rgba(255,255,255,.78)');
    text(value, x, y + 92, `800 100px ${FD}`, '#ffffff');
    const w = ctx.measureText(value).width;
    text(unit, x + w + 14, y + 92, `600 32px ${FB}`, 'rgba(255,255,255,.85)');
  };
  stat('Jarak', km, 'km', 90, 1340);
  stat('Durasi', fmtDur(t.durationS), '', 580, 1340);
  stat('Rata-rata', String(t.avgKmh), 'km/jam', 90, 1490);
  stat('Maks', String(t.maxKmh), 'km/jam', 580, 1490);

  if (t.overMaxCount > 0) text(`Melewati batas ${t.speedMax} km/jam: ${t.overMaxCount}x`, 90, 1660, `700 28px ${FB}`, '#ff8aa0');
  text('gamonspace.my.id/menyasah', W / 2, 1700, `600 26px ${FB}`, 'rgba(255,255,255,.7)', 'center');
}

/* ===== rute rencana untuk kartu ===== */
function navPlanSnapshot() {
  const r = nav.routes[nav.sel];
  if (!r || !nav.dest) return { plan: [], destLabel: '' };
  const c = r.coords;
  const step = Math.max(1, Math.ceil(c.length / 118));
  const plan = [];
  for (let i = 0; i < c.length; i += step) plan.push({ la: r5(c[i][0]), lo: r5(c[i][1]) });
  const last = c[c.length - 1];
  plan.push({ la: r5(last[0]), lo: r5(last[1]) });
  return { plan: plan.slice(0, 120), destLabel: String(nav.dest.label || '').slice(0, 80) };
}

function projectMulti(sets, box) {
  const all = sets.flat();
  const lat0 = all.reduce((s, p) => s + p.la, 0) / all.length;
  const kx = Math.cos(lat0 * Math.PI / 180);
  const xs = all.map((p) => p.lo * kx), ys = all.map((p) => -p.la);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = (maxX - minX) || 1e-6, h = (maxY - minY) || 1e-6;
  const sc = Math.min(box.w / w, box.h / h);
  const ox = box.x + (box.w - w * sc) / 2, oy = box.y + (box.h - h * sc) / 2;
  return sets.map((set) => set.map((p) => ({ x: ox + (p.lo * kx - minX) * sc, y: oy + (-p.la - minY) * sc, s: p.s || 0 })));
}

/* ===== cadangan: rute belum ada saat perjalanan sudah berjalan ===== */
async function ensureLiveRoute(pt) {
  if (nav.busy || Date.now() - (nav.lastTry || 0) < 15000) return;
  nav.busy = true; nav.lastTry = Date.now();
  $('navBanner').hidden = false;
  $('navDist').textContent = ''; $('navSub').textContent = '';
  $('navText').textContent = 'Memuat rute ke tujuan…';
  try {
    const routes = await fetchRoutes(pt, nav.dest);
    nav.routes = [routes[0]]; nav.sel = 0; nav.off = 0;
    if (live.trail) { live.trail.remove(); live.trail = null; }
    liveRoute();
    if (trip) Object.assign(trip, navPlanSnapshot());
    if (live.rest) map.fitBounds(live.rest.getBounds(), { padding: [30, 30] });
  } catch (err) {
    $('navText').textContent = 'Rute belum termuat, mencoba lagi…';
  } finally {
    nav.busy = false;
  }
}

/* ===== popup peringatan layar penuh ===== */
const OVER_AT_WARN = false; // ubah ke true jika popup juga diinginkan saat melewati batas PERINGATAN (bukan hanya batas maksimal)
let overOn = false;
function showOver() { overOn = true; $('overAlert').hidden = false; }
function hideOver() { overOn = false; $('overAlert').hidden = true; }
function overAlert(kmh, stale) {
  if (!trip || trip.endedAt || stale) { if (overOn) hideOver(); return; }
  const lim = OVER_AT_WARN ? trip.speedWarn : trip.speedMax;
  if (!overOn && kmh > lim) showOver();
  else if (overOn && kmh <= lim - 3) { hideOver(); return; } // hilang otomatis setelah turun 3 km/jam di bawah batas
  if (!overOn) return;
  $('overSpd').textContent = String(Math.round(kmh));
  $('overLimit').textContent = `Batas ${lim} km/jam`;
  $('overBy').textContent = `+${Math.max(0, Math.round(kmh - lim))} km/jam di atas batas`;
}

/* ===== dialog kustom (pengganti confirm/alert bawaan browser) ===== */
// simbol lama dipetakan ke nama ikon, jadi semua pemanggil ask() tidak perlu diubah
const ICON_ALIAS = { '!': 'priority_high', '■': 'stop', '?': 'help', '✓': 'check', '⚠': 'warning', '🗑': 'delete', '🔥': 'local_fire_department' };
function ask({ title, text = '', ok = 'Ya', cancel = 'Batal', tone = 'warn', icon = '?', single = false }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg-wrap';
    wrap.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlgT" data-tone="${esc(tone)}">
      <div class="dlg-ico" aria-hidden="true">${ico(ICON_ALIAS[icon] || icon)}</div>
      <h3 id="dlgT">${esc(title)}</h3>
      ${text ? `<p>${esc(text)}</p>` : ''}
      <div class="dlg-act">
        ${single ? '' : `<button type="button" class="btn alt" data-r="0">${esc(cancel)}</button>`}
        <button type="button" class="btn ${tone === 'bad' ? 'danger' : ''}" data-r="1">${esc(ok)}</button>
      </div></div>`;
    const prev = document.activeElement;
    const done = (v) => {
      document.removeEventListener('keydown', onKey, true);
      wrap.remove();
      if (prev && prev.focus) prev.focus();
      resolve(v);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); done(false); } };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b) done(b.dataset.r === '1');
      else if (e.target === wrap && !single) done(false);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    // fokus ke tombol aman: "batal" untuk tindakan berisiko, "ya" untuk lainnya
    const safe = tone === 'bad' && !single ? wrap.querySelector('[data-r="0"]') : wrap.querySelector('[data-r="1"]');
    safe?.focus();
  });
}

/* ===== lapor kebakaran ===== */
let fires = [], fireMap = null, fireMarker = null, firePt = null, fireFirst = true, fireUnsub = null;
const KALSEL = { la: [-4.3, -1.2], lo: [114.3, 116.8] };
const inKalsel = (la, lo) => la >= KALSEL.la[0] && la <= KALSEL.la[1] && lo >= KALSEL.lo[0] && lo <= KALSEL.lo[1];
const ago = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 1 ? 'baru saja' : m < 60 ? `${m} menit lalu` : `${Math.floor(m / 60)} jam lalu`; };

function parsePoint(s) {
  const link = parseMapsLink(s);
  if (link) return link;
  const m = s.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  return m ? { la: Number(m[1]), lo: Number(m[2]) } : null;
}

function setFirePt(la, lo) {
  firePt = { la, lo };
  if (!fireMap) return;
  if (fireMarker) fireMarker.setLatLng([la, lo]); else fireMarker = L.marker([la, lo]).addTo(fireMap);
  fireMap.setView([la, lo], Math.max(fireMap.getZoom(), 16));
  $('fireCoord').textContent = `Titik dipilih: ${la.toFixed(5)}, ${lo.toFixed(5)}`;
}

function fireTabOpen() {
  if (typeof L === 'undefined') return;
  if (!fireMap) {
    const c = map ? map.getCenter() : { lat: BJM_CENTER[0], lng: BJM_CENTER[1] };
    fireMap = L.map('fireMap').setView([c.lat, c.lng], 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(fireMap);
    fireMap.on('click', (e) => setFirePt(e.latlng.lat, e.latlng.lng));
  }
  setTimeout(() => fireMap.invalidateSize(), 60);
}

function fireInit() {
  $('btnFireHere').addEventListener('click', async () => {
    try { const p = await getHere(); setFirePt(p.la, p.lo); }
    catch (err) { toast(err.message, true); }
  });
  $('btnFirePaste').addEventListener('click', () => {
    const p = parsePoint($('firePaste').value.trim());
    if (!p) { toast('Link/koordinat tidak terbaca. Pakai link panjang Google Maps atau format -3.33, 114.59.', true); return; }
    setFirePt(p.la, p.lo); $('firePaste').value = '';
  });
  $('formFire').addEventListener('submit', submitFire);
  const onClick = async (e) => {
    const go = e.target.closest('[data-firego]');
    const done = e.target.closest('[data-firedone]');
    if (go) {
      const f = fires.find((x) => x.id === go.dataset.firego);
      if (!f) return;
      if (trip && !trip.endedAt) { toast('Selesaikan atau akhiri perjalanan yang sedang berjalan dulu.', true); return; }
      showTab('trip');
      setDest(f.la, f.lo, `Kebakaran: ${f.address}`.slice(0, 80));
      nav.fireId = f.id;
      toast('Tujuan diatur ke lokasi laporan. Rute sedang dicari.');
    }
    if (done) {
      if (!(await ask({ title: 'Tandai laporan selesai?', text: 'Laporan akan hilang dari daftar semua pengguna.', ok: 'Ya, selesai', cancel: 'Batal', tone: 'warn', icon: '✓' }))) return;
      try { await updateDoc(doc(db, 'siaga_fires', me.uid), { status: 'selesai', updatedAt: Date.now() }); }
      catch (err) { toast(`Gagal (${err.code || 'unknown'}).`, true); }
    }
  };
  $('fireList').addEventListener('click', onClick);
  $('fireAlerts').addEventListener('click', onClick);

  fireUnsub = onSnapshot(query(collection(db, 'siaga_fires'), where('expiresAt', '>', Date.now())), (snap) => {
    if (!fireFirst) {
      snap.docChanges().forEach((ch) => {
        const d = ch.doc.data();
        if (ch.type !== 'removed' && d.status === 'active' && d.uid !== me.uid) {
          toast(`Laporan kebakaran baru: ${d.address}`, true);
          beep(700, 300);
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        }
      });
    }
    fireFirst = false;
    fires = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderFires();
  }, (err) => {
    console.error('[menyasah] laporan kebakaran gagal dimuat:', err);
    $('fireList').innerHTML = `<p class="notice bad">Laporan gagal dimuat (${esc(err.code || 'unknown')}).</p>`;
  });
  setInterval(renderFires, 60000); // sembunyikan yang kedaluwarsa & segarkan "x menit lalu"
}

function renderFires() {
  const now = Date.now();
  const list = fires.filter((f) => f.status === 'active' && f.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt);
  const busy = Boolean(trip && !trip.endedAt);
  const card = (f) => `<div class="fire"><h3>${ico('local_fire_department')} ${esc(f.address)}</h3>
    <small>${esc(ago(f.createdAt))} · pelapor: ${esc(f.reporterName)}</small>
    <small><b>${esc(fireUnits(f))}</b></small>
    ${f.note ? `<small>${esc(f.note)}</small>` : ''}
    <div class="actions">
      <button class="btn sm" type="button" data-firego="${esc(f.id)}" ${busy ? 'disabled' : ''}>Tuju lokasi</button>
      <a class="btn sm alt" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${f.la},${f.lo}">Lihat di Google Maps</a>
      ${f.uid === me?.uid ? `<button class="btn sm alt" type="button" data-firedone="1">Tandai selesai</button>` : ''}
    </div></div>`;
  $('fireList').innerHTML = list.length ? list.map(card).join('') : '<p class="hint">Tidak ada laporan aktif.</p>';
  $('fireAlerts').innerHTML = list.length
    ? `<div class="card" style="background:#fff3f5"><h2>Laporan kebakaran aktif (${list.length})</h2>${list.slice(0, 3).map(card).join('')}${list.length > 3 ? '<p class="hint">Laporan lainnya ada di tab Lapor Kebakaran.</p>' : ''}</div>`
    : '';
      liveEnsure(list.length > 0);
  checkEnough();
  const mine = list.find((f) => f.uid === me?.uid);
  $('myFire').innerHTML = mine ? '<p class="hint">Anda punya laporan aktif. Laporan baru akan menimpanya (jeda minimal 2 menit).</p>' : '';
}

async function submitFire(e) {
  e.preventDefault();
  const f = e.target.elements;
  const address = f.faddr.value.trim(), note = f.fnote.value.trim();
  if (address.length < 3) return toast('Isi alamat atau patokan lokasi.', true);
  if (!firePt) return toast('Tandai titik lokasi dulu (ketuk peta atau pakai lokasi saya).', true);
  if (!inKalsel(firePt.la, firePt.lo)) return toast('Titik harus berada di Kalimantan Selatan.', true);
  const ok = await ask({
    title: 'Kirim laporan kebakaran?',
    text: 'Pastikan kebakaran ini nyata dan titiknya benar. Laporan palsu membahayakan pengguna jalan dan ada konsekuensi hukum. Untuk keadaan darurat, hubungi 113.',
    ok: 'Ya, kirim', cancel: 'Periksa lagi', tone: 'bad', icon: '🔥'
  });
  if (!ok) return;
  const btn = $('btnFireSend');
  btn.disabled = true; btn.textContent = 'Mengirim…';
  const now = Date.now();
  try {
    await withTimeout(setDoc(doc(db, 'siaga_fires', me.uid), {
      uid: me.uid, reporterName: String(me.displayName || me.email || 'Pengguna').slice(0, 60),
      la: r5(firePt.la), lo: r5(firePt.lo), address: address.slice(0, 120), note: note.slice(0, 200),
      status: 'active', createdAt: now, updatedAt: now, expiresAt: now + 10800000
    }), 15000);
    e.target.reset(); firePt = null;
    if (fireMarker) { fireMarker.remove(); fireMarker = null; }
    $('fireCoord').textContent = 'Belum ada titik dipilih.';
    toast('Laporan terkirim ke semua pengguna.');
  } catch (err) {
    console.error('[menyasah] kirim laporan gagal:', err);
    toast(err.code === 'permission-denied'
      ? 'Ditolak: tunggu 2 menit dari laporan sebelumnya, atau periksa jam perangkat Anda.'
      : `Gagal mengirim (${err.code || err.message || 'unknown'}).`, true);
  } finally {
    btn.disabled = false; btn.textContent = 'Kirim laporan';
  }
}

/* ===== ikon marker unit (aset sendiri) ===== */
// Alamat dihitung dari lokasi menyasah.js, jadi tetap benar walau URL halaman tanpa garis miring akhir.
const TRUCK_IMG = new URL('img/pemadam.svg', import.meta.url).href;
function unitIconHtml(label, fast) {
  return `<div class="unit-wrap"><div class="unit-ico${fast ? ' fast' : ''}"><img src="${TRUCK_IMG}" alt="" draggable="false"></div><span class="unit-tag">${esc(label)}</span></div>`;
}

/* ===== popup detail unit (dipakai peta publik & peta aplikasi) ===== */
const compass = (hd) => ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'][Math.round(hd / 45) % 8];
const agoSec = (ms) => {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 5 ? 'baru saja' : s < 60 ? `${s} detik lalu` : `${Math.floor(s / 60)} menit lalu`;
};
function unitPopupHtml(u) {
  const warn = 60, max = 80; // batas default kelompok (sama dengan aturan Firestore)
  const k = Number(u.kmh) || 0;
  const lvl = k > max ? 2 : k > warn ? 1 : 0;
  const stTxt = lvl === 2 ? 'Melebihi batas kecepatan' : lvl === 1 ? 'Mendekati batas' : k < 3 ? 'Berhenti / sangat pelan' : 'Kecepatan aman';
  const hd = Number.isFinite(u.hd) && u.hd >= 0 ? `${compass(u.hd)} (${u.hd}°)` : 'Belum diketahui';
  const f = fires.find((x) => x.id === u.fireId && x.status === 'active' && x.expiresAt > Date.now());
  const fireTag = u.fireId
    ? `<div class="fire-tag">${ico('local_fire_department')} Menuju kebakaran${f ? `: ${esc(f.address)}` : ''}</div>`
    : '';
  return `<div class="unit-pop">
    <h4>${esc(u.vehicleLabel)}</h4>
    <p class="sub">${esc(u.groupName)}</p>
    <div class="big ${lvl === 2 ? 'max' : lvl === 1 ? 'warn' : ''}"><b>${Math.round(k)}</b><span>km/jam</span></div>
    <p class="st">${esc(stTxt)}</p>
    <dl>
      <dt>Arah</dt><dd>${esc(hd)}</dd>
      <dt>Posisi</dt><dd>${Number(u.la).toFixed(4)}, ${Number(u.lo).toFixed(4)}</dd>
      <dt>Diperbarui</dt><dd>${esc(agoSec(u.updatedAt))}</dd>
    </dl>
    ${fireTag}
  </div>`;
}
// perbarui isi popup yang sedang terbuka tanpa menutupnya
function refreshPopup(marker, u) {
  if (marker.isPopupOpen && marker.isPopupOpen()) marker.getPopup().setContent(unitPopupHtml(u));
}

/* ===== pantauan armada real-time ===== */
let liveUnits = [], liveUnsub = null, liveMarkers = new Map();
let liveLast = { t: 0, la: 0, lo: 0 }, liveGroup = null;
const LIVE_FRESH_MS = 45000, ONSITE_M = 150;

function liveFresh() { const n = Date.now(); return liveUnits.filter((u) => n - u.updatedAt < LIVE_FRESH_MS); }

const ENOUGH_UNITS = 10; // ambang "unit sudah cukup"; ubah sesuai kebutuhan
function fireCounts(f) {
  const fresh = liveFresh();
  const onsite = fresh.filter((u) => hav({ la: u.la, lo: u.lo }, f) <= ONSITE_M).length;
  const heading = fresh.filter((u) => u.fireId === f.id && hav({ la: u.la, lo: u.lo }, f) > ONSITE_M).length;
  return { onsite, heading, total: onsite + heading };
}
function fireUnits(f) {
  const c = fireCounts(f);
  return `${c.onsite} unit di lokasi · ${c.heading} unit menuju${c.total >= ENOUGH_UNITS ? ' · Unit sudah cukup' : ''}`;
}

function liveEnsure(wanted) {
  // selalu aktif selama sudah login dan tab terlihat; parameter dipertahankan agar pemanggil lama tetap valid
  const need = Boolean(me) && document.visibilityState === 'visible';
  if (need && !liveUnsub) {
    liveUnsub = onSnapshot(collection(db, 'siaga_live'), (snap) => {
      liveUnits = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      drawUnits();
      renderFires();
    }, (err) => console.error('[menyasah] pantauan armada gagal:', err));
    if (!liveTimer) liveTimer = setInterval(drawUnits, 10000);
  } else if (!need && liveUnsub) {
    liveUnsub(); liveUnsub = null; liveUnits = [];
    clearInterval(liveTimer); liveTimer = null;
    drawUnits();
  }
}
let liveTimer = null;

function drawUnits() {
  const fresh = liveFresh();
  const box = $('unitCount');
  if (box) {
    box.hidden = !liveUnsub;
    box.textContent = fresh.length
      ? `${fresh.length} unit aktif sekarang: ${[...new Set(fresh.map((u) => u.groupName))].slice(0, 4).join(', ')}${new Set(fresh.map((u) => u.groupName)).size > 4 ? ', dll.' : ''}`
      : 'Belum ada unit aktif terpantau.';
  }
  if (!map) return;
  const keep = new Set();
  fresh.forEach((u) => {
    if (u.uid === me?.uid) return;
    keep.add(u.uid);
    const label = `${u.vehicleLabel}`.slice(0, 18);
    const fast = u.kmh > 80;
    const html = unitIconHtml(label, fast);
    const icon = L.divIcon({ className: '', html, iconSize: [34, 34], iconAnchor: [17, 17] });
    let m = liveMarkers.get(u.uid);
    if (!m) {
      m = L.marker([u.la, u.lo], { icon, zIndexOffset: 500 }).addTo(map);
      m.bindPopup(unitPopupHtml(u), { autoPanPadding: [30, 30], closeButton: true });
      liveMarkers.set(u.uid, m);
    } else {
      m.setLatLng([u.la, u.lo]);
      m.setIcon(icon);
    }
    refreshPopup(m, u);
  });
  for (const [id, m] of liveMarkers) if (!keep.has(id)) { m.remove(); liveMarkers.delete(id); }
}

async function liveStart() {
  liveGroup = null;
  try { await deleteDoc(doc(db, 'siaga_live', me.uid)); } catch (e) { /* abaikan */ }
  liveGroup = { groupId: trip.groupId, groupName: trip.groupName, vehicleLabel: trip.vehicleLabel };
  liveLast = { t: 0, la: 0, lo: 0 };
  liveEnsure(true);
}

async function liveSend(pt, kmh) {
  if (!liveGroup || !me) return;
  const now = Date.now();
  const moved = liveLast.t ? hav({ la: liveLast.la, lo: liveLast.lo }, pt) : 1e9;
  if (now - liveLast.t < 8000) return;
  if (moved < 15 && now - liveLast.t < 30000) return;
  liveLast = { t: now, la: pt.la, lo: pt.lo };
  try {
    await setDoc(doc(db, 'siaga_live', me.uid), {
      uid: me.uid, groupId: liveGroup.groupId, groupName: String(liveGroup.groupName).slice(0, 60),
      vehicleLabel: String(liveGroup.vehicleLabel).slice(0, 40),
      la: r5(pt.la), lo: r5(pt.lo), kmh: Math.min(250, Math.max(0, Math.round(kmh))),
      hd: Number.isFinite(nav.hd) ? Math.round(nav.hd) : -1,
      fireId: String(nav.fireId || '').slice(0, 40), updatedAt: now
    });
  } catch (err) { console.warn('[menyasah] kirim posisi gagal:', err.code || err.message); }
}

async function liveStop() {
  liveGroup = null;
  try { if (me) await deleteDoc(doc(db, 'siaga_live', me.uid)); } catch (e) { /* abaikan */ }
  liveEnsure(true);
}
window.addEventListener('pagehide', () => { if (me && liveGroup) deleteDoc(doc(db, 'siaga_live', me.uid)).catch(() => {}); });

/* ===== verifikasi otomatis (diatur admin) ===== */
async function autoVerifyOn() {
  try {
    const s = await getDoc(doc(db, 'siaga_settings', 'main'));
    return s.exists() && s.data().autoVerify === true;
  } catch (e) { return false; }
}

/* ===== pemberitahuan "unit sudah cukup" (hanya informasi) ===== */
const enoughShown = new Set(JSON.parse(sessionStorage.getItem('menyasah_enough') || '[]'));
let enoughBusy = false;
async function checkEnough() {
  if (enoughBusy || !me) return;
  const now = Date.now();
  const f = fires.find((x) => x.status === 'active' && x.expiresAt > now && !enoughShown.has(x.id + ':' + x.createdAt) && fireCounts(x).total >= ENOUGH_UNITS);
  if (!f) return;
  enoughBusy = true;
  enoughShown.add(f.id + ':' + f.createdAt);
  try { sessionStorage.setItem('menyasah_enough', JSON.stringify([...enoughShown])); } catch (e) { /* abaikan */ }
  const c = fireCounts(f);
  beep(600, 250);
  if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
  await ask({
    title: 'Unit sudah cukup di lokasi',
    text: `Di ${f.address} terpantau ${c.onsite} unit di lokasi dan ${c.heading} unit menuju. Bantuan tambahan mungkin tidak diperlukan. Ini hanya informasi: Anda tetap boleh berangkat atau melanjutkan, dan konfirmasikan dengan operator BPK bila ragu.`,
    ok: 'Mengerti', single: true, tone: 'ok', icon: '✓'
  });
  enoughBusy = false;
}

/* ===== pantauan publik (tanpa login) ===== */
let pubMap = null, pubUnsub = null, pubTimer = null, pubUnits = [];
const pubMarkers = new Map();

function pubFresh() { const n = Date.now(); return pubUnits.filter((u) => n - u.updatedAt < LIVE_FRESH_MS); }

function pubStart() {
  if (me) return;
  $('pubBox').hidden = false;
  if (typeof L === 'undefined') { $('pubCount').textContent = 'Peta belum bisa dimuat.'; return; }
  if (!pubMap) {
    pubMap = L.map('pubMap').setView(BJM_CENTER, 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(pubMap);
  }
  setTimeout(() => pubMap.invalidateSize(), 100);
  if (pubUnsub) return;
  pubUnsub = onSnapshot(collection(db, 'siaga_live'), (snap) => {
    pubUnits = snap.docs.map((d) => d.data());
    pubDraw();
  }, (err) => {
    console.error('[menyasah] pantauan publik gagal:', err);
    $('pubCount').textContent = `Pantauan belum bisa dimuat (${err.code || 'unknown'}).`;
  });
  if (!pubTimer) pubTimer = setInterval(pubDraw, 10000);
}

function pubStop() {
  $('pubBox').hidden = true;
  if (pubUnsub) { pubUnsub(); pubUnsub = null; }
  clearInterval(pubTimer); pubTimer = null;
  pubUnits = [];
  for (const m of pubMarkers.values()) m.remove();
  pubMarkers.clear();
}

function pubDraw() {
  const fresh = pubFresh();
  const groups = [...new Set(fresh.map((u) => u.groupName))];
  $('pubCount').textContent = fresh.length
    ? `${fresh.length} unit aktif sekarang: ${groups.slice(0, 4).join(', ')}${groups.length > 4 ? ', dll.' : ''}`
    : 'Belum ada unit aktif terpantau.';
  if (!pubMap) return;
  const keep = new Set();
  fresh.forEach((u) => {
    keep.add(u.uid);
    const fast = u.kmh > 80;
    const html = unitIconHtml(String(u.vehicleLabel).slice(0, 18), fast);
    const icon = L.divIcon({ className: '', html, iconSize: [34, 34], iconAnchor: [17, 17] });
    let m = pubMarkers.get(u.uid);
    if (m) {
      m.setLatLng([u.la, u.lo]);
      m.setIcon(icon);
    } else {
      m = L.marker([u.la, u.lo], { icon }).addTo(pubMap);
      m.bindPopup(unitPopupHtml(u), { autoPanPadding: [30, 30], closeButton: true });
      pubMarkers.set(u.uid, m);
    }
    refreshPopup(m, u);
  });
  for (const [id, m] of pubMarkers) if (!keep.has(id)) { m.remove(); pubMarkers.delete(id); }
}

document.addEventListener('visibilitychange', () => {
  if (me) return;
  if (document.visibilityState === 'visible') pubStart();
  else if (pubUnsub) { pubUnsub(); pubUnsub = null; clearInterval(pubTimer); pubTimer = null; }
});

/* ===== obrolan bersama (baca publik, kirim setelah login) ===== */
let chatMsgs = [], chatUnsub = null, chatFirst = true, chatOpen = false, chatUnread = 0, chatLastSent = 0;

function chatEnsure() {
  const need = document.visibilityState === 'visible';
  if (need && !chatUnsub) {
    chatFirst = true;
    chatUnsub = onSnapshot(query(collection(db, 'siaga_chat'), orderBy('createdAt', 'desc'), limit(60)), (snap) => {
      if (!chatFirst && me && !chatOpen) {
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'added' && ch.doc.data().uid !== me.uid) chatUnread += 1;
        });
        chatBadge();
      }
      chatFirst = false;
      chatMsgs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
      renderChat();
    }, (err) => {
      console.error('[menyasah] obrolan gagal dimuat:', err);
      const html = `<p class="notice bad">Obrolan belum bisa dimuat (${esc(err.code || 'unknown')}).</p>`;
      ['pubChatList', 'chatList'].forEach((id) => { if ($(id)) $(id).innerHTML = html; });
    });
  } else if (!need && chatUnsub) {
    chatUnsub(); chatUnsub = null;
  }
}

function chatBadge() {
  const b = $('chatBadge');
  if (!b) return;
  b.hidden = chatUnread < 1;
  b.textContent = chatUnread > 9 ? '9+' : String(chatUnread);
}

function chatTabOpen() {
  chatUnread = 0; chatBadge();
  renderChat(); // gambar ulang agar penanda "pesan saya" & tombol hapus muncul setelah login
  setTimeout(() => { const el = $('chatList'); if (el) el.scrollTop = el.scrollHeight; }, 30);
}

function chatItem(m, withDel) {
  const mine = Boolean(me && m.uid === me.uid);
  const d = new Date(m.createdAt);
  const when = d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    : fmtDate(m.createdAt);
  const role = m.role === 'jalan'
    ? `<span class="badge bad">${ico('fire_truck')} Sedang jalan</span>`
    : `<span class="badge ok">${ico('visibility')} Memantau</span>`;
  const kind = m.kind === 'image' || m.kind === 'audio' ? m.kind : 'text';
  const media = kind === 'text' ? '' : mediaHtml(m, kind);
  return `<div class="chat-msg${mine ? ' mine' : ''}" data-mid="${esc(m.id)}" data-mine="${mine ? 1 : 0}">
    <div class="chat-head"><b>${esc(m.name)}</b>${role}<span>${esc(when)}</span>${withDel && mine ? `<button type="button" class="chat-del" data-chatdel="${esc(m.id)}">hapus</button>` : ''}</div>
    ${media}${m.text ? `<div class="chat-text">${esc(m.text)}</div>` : ''}</div>`;
}

function paintChat(el, withDel) {
  if (!el) return;
  const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const first = !el.dataset.init;
  [...el.children].forEach((c) => { if (!c.dataset.mid) c.remove(); });
  if (!chatMsgs.length) {
    el.innerHTML = '<p class="hint">Belum ada pesan. Jadilah yang pertama menyapa.</p>';
    return;
  }
  const have = new Map([...el.children].map((c) => [c.dataset.mid, c]));
  const keep = new Set();
  let prev = null;
  chatMsgs.forEach((m) => {
    keep.add(m.id);
    const mine = me && m.uid === me.uid ? '1' : '0';
    let node = have.get(m.id);
    if (node && node.dataset.mine !== mine) { node.remove(); node = null; }
    if (!node) {
      const t = document.createElement('div');
      t.innerHTML = chatItem(m, withDel);
      node = t.firstElementChild;
      el.insertBefore(node, prev ? prev.nextSibling : el.firstChild);
    }
    prev = node;
  });
  have.forEach((n, id) => { if (!keep.has(id)) n.remove(); });
  if (near || first) el.scrollTop = el.scrollHeight;
  if (el.clientHeight) el.dataset.init = '1';
}

function renderChat() {
  paintChat($('pubChatList'), false);
  paintChat($('chatList'), true);
}

// "Sedang jalan" hanya jika posisi sudah terkirim ke pantauan armada baru-baru ini
// (sama dengan syarat di firestore.rules: dokumen siaga_live masih segar).
function isLiveNow() {
  return Boolean(trip && !trip.endedAt && liveGroup && liveLast.t && Date.now() - liveLast.t < 70000);
}

async function postChat({ text = '', kind = 'text', data = '', dur = 0 }) {
  if (!me) return false;
  if (trip && !trip.endedAt && trip.lastKmh > 5) { toast('Jangan mengirim pesan saat kendaraan melaju. Tunggu sampai berhenti.', true); return false; }
  if (Date.now() - chatLastSent < 3000) { toast('Tunggu beberapa detik sebelum mengirim lagi.', true); return false; }
  const now = Date.now();
  const batch = writeBatch(db);
  const msg = {
    uid: me.uid,
    name: String(me.displayName || 'Pengguna').slice(0, 60),
    text: String(text).slice(0, 300),
    role: isLiveNow() ? 'jalan' : 'pantau',
    createdAt: now
  };
  batch.set(doc(db, 'siaga_chat_rate', me.uid), { at: now });
  let mid = '';
  if (kind !== 'text') {
    const mref = doc(collection(db, 'siaga_chat_media'));
    mid = mref.id;
    batch.set(mref, { uid: me.uid, kind, data, createdAt: now });
    msg.kind = kind; msg.mediaId = mid;
    if (kind === 'audio') msg.dur = dur;
    mediaCache.set(mid, data); // tampil langsung di perangkat pengirim
  }
  batch.set(doc(collection(db, 'siaga_chat')), msg);
  const btn = $('btnChatSend');
  btn.disabled = true;
  try {
    await withTimeout(batch.commit(), 20000);
    chatLastSent = now;
    const el = $('chatList'); if (el) el.scrollTop = el.scrollHeight;
    return true;
  } catch (err) {
    if (mid) mediaCache.delete(mid);
    console.error('[menyasah] kirim pesan gagal:', err);
    toast(err.code === 'permission-denied'
      ? 'Pesan ditolak: beri jeda beberapa detik antar pesan, atau periksa jam perangkat Anda.'
      : `Gagal mengirim (${err.code || err.message || 'unknown'}).`, true);
    return false;
  } finally {
    btn.disabled = false;
  }
}

async function sendChat(e) {
  e.preventDefault();
  const inp = $('chatInput');
  const text = inp.value.replace(/\s+/g, ' ').trim();
  if (!text) return;
  if (await postChat({ text })) inp.value = '';
}

async function chatDelClick(e) {
  const b = e.target.closest('[data-chatdel]');
  if (!b) return;
  if (!(await ask({ title: 'Hapus pesan ini?', text: 'Pesan hilang dari obrolan untuk semua orang.', ok: 'Ya, hapus', cancel: 'Batal', tone: 'bad', icon: '🗑' }))) return;
  const id = b.dataset.chatdel;
  const m = chatMsgs.find((x) => x.id === id);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'siaga_chat', id));
    if (m?.mediaId) batch.delete(doc(db, 'siaga_chat_media', m.mediaId));
    await batch.commit();
  } catch (err) {
    try { await deleteDoc(doc(db, 'siaga_chat', id)); } // cadangan: media sudah tidak ada
    catch (err2) { toast(`Gagal menghapus (${err2.code || 'unknown'}).`, true); }
  }
}


/* ===== obrolan: gambar & voice note ===== */
const mediaCache = new Map();
const CHAT_MEDIA_MAX = 230000;           // batas di klien; aturan Firestore 300000
const REC_MAX = 30;                      // detik
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const AUDIO_RE = /^data:audio\/(webm|ogg|mp4|mpeg|aac|x-m4a|wav)(;codecs=[A-Za-z0-9.,-]+)?;base64,[A-Za-z0-9+/=]+$/;
const fmtSec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const blobToDataUrl = (b) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result));
  fr.onerror = () => rej(fr.error);
  fr.readAsDataURL(b);
});

function mediaHtml(m, kind) {
  const url = mediaCache.get(m.mediaId);
  if (!url) {
    const label = kind === 'image' ? `${ico('image')} Ketuk untuk melihat gambar` : `${ico('mic')} Pesan suara ${fmtSec(Number(m.dur) || 0)} · ketuk untuk memuat`;
    return `<button type="button" class="chat-media" data-chatmedia="${esc(m.mediaId)}" data-kind="${kind}" data-dur="${Number(m.dur) || 0}">${label}</button>`;
  }
  return kind === 'image'
    ? `<img class="chat-img" src="${url}" alt="Gambar kiriman" data-zoom="1">`
    : `<audio class="chat-audio" controls preload="metadata" src="${url}"></audio>`;
}

function showImg(src) {
  const w = document.createElement('div');
  w.className = 'overlay';
  w.innerHTML = `<img class="lightbox" src="${src}" alt="Gambar">`;
  w.addEventListener('click', () => w.remove());
  document.body.appendChild(w);
}

async function chatMediaClick(e) {
  const z = e.target.closest('[data-zoom]');
  if (z) { showImg(z.getAttribute('src')); return; }
  const b = e.target.closest('[data-chatmedia]');
  if (!b || b.disabled) return;
  const id = b.dataset.chatmedia, kind = b.dataset.kind;
  b.disabled = true; b.textContent = 'Memuat…';
  try {
    let url = mediaCache.get(id);
    if (!url) {
      const s = await withTimeout(getDoc(doc(db, 'siaga_chat_media', id)), 15000);
      if (!s.exists()) throw Object.assign(new Error('Media sudah dihapus.'), { code: 'gone' });
      const d = s.data();
      const okFmt = d.kind === kind && typeof d.data === 'string' && (kind === 'image' ? IMG_RE : AUDIO_RE).test(d.data);
      if (!okFmt) throw Object.assign(new Error('Media tidak valid.'), { code: 'invalid' });
      url = d.data;
      mediaCache.set(id, url);
    }
    // ganti tombol di semua daftar (publik & tab) yang menampilkan media ini
    document.querySelectorAll(`[data-chatmedia="${CSS.escape(id)}"]`).forEach((btn) => {
      const t = document.createElement('div');
      t.innerHTML = mediaHtml({ mediaId: id, dur: btn.dataset.dur }, kind);
      btn.replaceWith(t.firstElementChild);
    });
  } catch (err) {
    b.disabled = false;
    b.textContent = err.code === 'gone' ? 'Media sudah dihapus' : 'Gagal memuat, ketuk untuk coba lagi';
    if (err.code === 'gone' || err.code === 'invalid') b.disabled = true;
  }
}

/* --- gambar --- */
let pendingImg = '';
async function compressImage(file) {
  const img = await loadImg(file);
  let side = 1000, q = 0.72;
  for (let i = 0; i < 6; i += 1) {
    const s = Math.min(1, side / Math.max(img.width, img.height));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * s));
    cv.height = Math.max(1, Math.round(img.height * s));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL('image/jpeg', q);
    if (url.length <= CHAT_MEDIA_MAX) return url;
    side *= 0.8; q = Math.max(0.45, q - 0.08);
  }
  throw new Error('Gambar terlalu besar. Pilih gambar lain.');
}
function prevClose() { pendingImg = ''; $('chatPrev').hidden = true; $('chatPrevImg').removeAttribute('src'); }

/* --- voice note --- */
let rec = null, recBusy = false;
function recMime() {
  if (!window.MediaRecorder) return '';
  return ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
}
async function recStart() {
  if (rec || recBusy || !me) return;
  if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) { toast('Perangkat ini belum mendukung rekam suara.', true); return; }
  if (trip && !trip.endedAt && trip.lastKmh > 5) { toast('Jangan merekam saat kendaraan melaju. Tunggu sampai berhenti.', true); return; }
  recBusy = true; $('btnChatMic').disabled = true;
  const fail = (msg) => { recBusy = false; $('btnChatMic').disabled = false; toast(msg, true); };
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (err) { fail('Izin mikrofon ditolak. Aktifkan di pengaturan browser.'); return; }
  const mime = recMime();
  let mr;
  try { mr = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 }); }
  catch (err) { stream.getTracks().forEach((t) => t.stop()); fail('Perekam suara gagal dimulai.'); return; }
  // Safari (MP4/AAC) sering mengabaikan bitrate rendah, jadi durasinya dibatasi lebih pendek
  const maxSec = /webm|ogg/.test(mime) ? REC_MAX : 10;
  const r = { mr, stream, chunks: [], t0: Date.now(), send: false, timer: null };
  rec = r;
  mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) r.chunks.push(ev.data); };
  mr.onstop = recFinish;
  mr.start();
  r.timer = setInterval(() => {
    const s = (Date.now() - r.t0) / 1000;
    $('recTime').textContent = `${fmtSec(s)} / ${fmtSec(maxSec)}`;
    if (s >= maxSec) recStop(true);
  }, 250);
  $('recTime').textContent = `0:00 / ${fmtSec(maxSec)}`;
  $('chatRec').hidden = false;
}
function recStop(send) {
  if (!rec) return;
  rec.send = send;
  clearInterval(rec.timer);
  if (rec.mr.state !== 'inactive') rec.mr.stop();
}
async function recFinish() {
  const r = rec;
  if (!r) return;
  clearInterval(r.timer);
  r.stream.getTracks().forEach((t) => t.stop());
  rec = null;
    recBusy = false;
  $('chatRec').hidden = true;
  $('btnChatMic').disabled = false;
  if (!r.send) return;
  const dur = Math.min(REC_MAX, Math.round((Date.now() - r.t0) / 1000));
  if (dur < 1 || !r.chunks.length) { toast('Rekaman terlalu singkat.', true); return; }
  try {
    const data = await blobToDataUrl(new Blob(r.chunks, { type: r.mr.mimeType || 'audio/webm' }));
    if (!AUDIO_RE.test(data)) { toast('Format rekaman tidak didukung perangkat ini.', true); return; }
    if (data.length > CHAT_MEDIA_MAX) { toast('Rekaman terlalu besar. Rekam lebih singkat.', true); return; }
    await postChat({ kind: 'audio', data, dur });
  } catch (err) {
    toast('Rekaman gagal diproses.', true);
  }
}

/* --- pasang event --- */
$('btnChatImg').addEventListener('click', () => {
  if (trip && !trip.endedAt && trip.lastKmh > 5) { toast('Jangan memilih gambar saat kendaraan melaju. Tunggu sampai berhenti.', true); return; }
  $('chatFile').click();
});
$('chatFile').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!/^image\//.test(file.type)) { toast('File harus berupa gambar.', true); return; }
  try {
    pendingImg = await compressImage(file);
    $('chatPrevImg').src = pendingImg;
    $('chatPrev').hidden = false;
  } catch (err) { toast(err.message || 'Gambar gagal dibuka.', true); }
});
$('btnPrevCancel').addEventListener('click', prevClose);
$('btnPrevSend').addEventListener('click', async () => {
  if (!pendingImg) return;
  const text = $('chatInput').value.replace(/\s+/g, ' ').trim();
  if (await postChat({ kind: 'image', data: pendingImg, text })) { $('chatInput').value = ''; prevClose(); }
});
$('btnChatMic').addEventListener('click', recStart);
$('btnRecCancel').addEventListener('click', () => recStop(false));
$('btnRecSend').addEventListener('click', () => recStop(true));
$('pubChatList').addEventListener('click', chatMediaClick);
$('chatList').addEventListener('click', chatMediaClick);

chatEnsure();
document.addEventListener('visibilitychange', chatEnsure);

/* ===== panduan singkat (product tour) ===== */
const TOUR_KEY = 'siaga_tour_v1';
const TOUR_PUB = [
  { el: '#pubMap', title: 'Pantauan langsung', text: 'Peta ini menampilkan unit pemadam yang sedang berjalan sekarang. Ketuk ikon {truk} untuk melihat kecepatan dan arahnya.' },
  { el: '#pubChatList', title: 'Obrolan langsung', text: 'Baca obrolan para relawan di sini. Foto dan pesan suara tampil setelah diketuk.' },
  { el: '#btnGoogle', title: 'Ingin ikut serta?', text: 'Masuk dengan Google untuk mengirim pesan, melapor kebakaran, atau memulai perjalanan sebagai pengemudi.' }
];
const TOUR_APP = [
  { el: '[data-tab="group"]', title: 'Mulai dari sini', text: 'Daftar sebagai pengemudi dan isi data SIM. Admin memverifikasi, lalu Anda bisa memulai perjalanan. Ketua BPK juga mendaftarkan kelompok dan armada di tab ini.' },
  { tab: 'trip', el: '#setup', title: 'Mulai perjalanan', text: 'Pilih kelompok dan kendaraan, tentukan tujuan bila perlu, lalu tekan Mulai Perjalanan. Kecepatan dipantau lewat GPS, jadi biarkan layar tetap menyala.' },
  { tab: 'trip', el: '#mapWrap', title: 'Peta unit aktif', text: 'Unit yang sedang jalan muncul sebagai {truk}. Ketuk untuk melihat kecepatan dan arahnya. Ketuk peta untuk menaruh pin tujuan.' },
  { el: '[data-tab="fire"]', title: 'Lapor kebakaran', text: 'Kirim titik lokasi kebakaran ke semua pengguna. Jangan kirim laporan palsu. Untuk keadaan darurat, hubungi 113 lebih dulu.' },
  { el: '[data-tab="chat"]', title: 'Obrolan bersama', text: 'Ngobrol dengan relawan lain lewat teks, foto, atau pesan suara. Pesan tidak bisa dikirim saat kendaraan melaju.' }
];
let tour = null; // { mode, i, steps }
// {truk} di dalam teks panduan diganti gambar mobil pemadam yang sama dengan di peta
const tourRich = (t) => esc(t).replace(/\{truk\}/g, `<img src="${TRUCK_IMG}" alt="mobil pemadam">`);

const tourKeyOf = (mode) => (mode === 'app' ? `${TOUR_KEY}_app_${me ? me.uid : ''}` : `${TOUR_KEY}_pub`);
function tourSeen(mode) { try { return localStorage.getItem(tourKeyOf(mode)) === '1'; } catch (e) { return true; } }
function tourMark(mode) { try { localStorage.setItem(tourKeyOf(mode), '1'); } catch (e) { /* abaikan */ } }
const tourVisible = (sel) => { const el = document.querySelector(sel); return el && el.getClientRects().length ? el : null; };

function tourAuto() {
  const mode = me ? 'app' : 'pub';
  if (tour || tourSeen(mode)) return;
  if (mode === 'app' && trip && !trip.endedAt) return;
  setTimeout(() => {
    if (!tour && !tourSeen(mode) && (mode === 'app') === Boolean(me) && !(trip && !trip.endedAt)) startTour(mode);
  }, 900);
}

function startTour(mode) {
  if (tour) return;
  if (mode === 'app' && trip && !trip.endedAt) { toast('Panduan tidak bisa dibuka saat perjalanan berjalan.', true); return; }
  tour = { mode, i: -1, steps: mode === 'app' ? TOUR_APP : TOUR_PUB };
  const root = document.createElement('div');
  root.id = 'tour'; root.className = 'tour';
  root.innerHTML = `<div class="tour-spot" id="tourSpot"></div>
    <div class="tour-card" id="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourTitle">
      <div class="tour-top"><span id="tourCount"></span><button type="button" class="tour-skip" id="tourSkip">Lewati</button></div>
      <h3 id="tourTitle"></h3><p id="tourText"></p>
      <div class="tour-dots" id="tourDots"></div>
      <div class="tour-act"><button type="button" class="btn sm alt" id="tourPrev">Kembali</button><button type="button" class="btn sm" id="tourNext">Lanjut</button></div>
    </div>`;
  document.body.appendChild(root);
  $('tourSkip').addEventListener('click', () => tourStop(true));
  $('tourPrev').addEventListener('click', () => tourGo(-1));
  $('tourNext').addEventListener('click', tourNext);
  document.addEventListener('keydown', tourKeys, true);
  window.addEventListener('resize', tourPlace);
  window.addEventListener('scroll', tourPlace, true);
  tourGo(1);
}

function tourNext() {
  if (!tour) return;
  if (tour.i >= tour.steps.length - 1) tourStop(true); else tourGo(1);
}

function tourGo(dir) {
  if (!tour) return;
  let i = tour.i + dir;
  while (i >= 0 && i < tour.steps.length) {
    const s = tour.steps[i];
    if (s.tab) showTab(s.tab);
    if (tourVisible(s.el)) break;
    i += dir; // elemen tidak terlihat: lewati langkah ini
  }
  if (i >= tour.steps.length) { tourStop(true); return; }
  if (i < 0) return;
  tour.i = i;
  const s = tour.steps[i];
  $('tourCount').textContent = `${i + 1} / ${tour.steps.length}`;
  $('tourTitle').textContent = s.title;
  $('tourText').innerHTML = tourRich(s.text);
  $('tourDots').innerHTML = tour.steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
  $('tourPrev').hidden = i === 0;
  $('tourNext').textContent = i >= tour.steps.length - 1 ? 'Selesai' : 'Lanjut';
  tourVisible(s.el).scrollIntoView({ block: 'center', inline: 'nearest' });
  tourPlace();
  setTimeout(tourPlace, 150);
  $('tourNext').focus({ preventScroll: true });
}

function tourPlace() {
  if (!tour || tour.i < 0) return;
  const s = tour.steps[tour.i];
  const el = s && tourVisible(s.el);
  const spot = $('tourSpot'), card = $('tourCard');
  if (!el || !spot || !card) return;
  const r = el.getBoundingClientRect();
  const pad = 6, vw = window.innerWidth, vh = window.innerHeight;
  if (!spot.dataset.ready) spot.style.transition = 'none'; // posisi pertama tanpa animasi
  spot.style.left = `${r.left - pad}px`; spot.style.top = `${r.top - pad}px`;
  spot.style.width = `${r.width + pad * 2}px`; spot.style.height = `${r.height + pad * 2}px`;
  if (!spot.dataset.ready) { void spot.offsetWidth; spot.style.transition = ''; spot.dataset.ready = '1'; }
  const cw = Math.min(340, vw - 24);
  card.style.width = `${cw}px`;
  const ch = card.offsetHeight;
  let top;
  if (r.bottom + pad + 14 + ch <= vh - 8) top = r.bottom + pad + 14;      // di bawah elemen
  else if (r.top - pad - 14 - ch >= 8) top = r.top - pad - 14 - ch;        // di atas elemen
  else top = vh - ch - 12;                                                 // elemen tinggi: kartu di dasar layar
  card.style.top = `${Math.max(8, top)}px`;
  card.style.left = `${Math.min(Math.max(12, r.left), vw - cw - 12)}px`;
}

function tourKeys(e) {
  if (!tour || document.querySelector('.dlg-wrap')) return;
  if (e.key === 'Escape') { e.preventDefault(); tourStop(true); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); tourNext(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); tourGo(-1); }
}

function tourStop(mark) {
  if (!tour) return;
  const t = tour;
  tour = null;
  if (mark) tourMark(t.mode);
  const root = $('tour'); if (root) root.remove();
  document.removeEventListener('keydown', tourKeys, true);
  window.removeEventListener('resize', tourPlace);
  window.removeEventListener('scroll', tourPlace, true);
  if (t.mode === 'app' && me) { showTab('trip'); window.scrollTo({ top: 0 }); }
}

document.querySelectorAll('[data-tour-btn]').forEach((b) => b.addEventListener('click', () => { acctClose(); if (!tour) startTour(me ? 'app' : 'pub'); }));

/* ===== panah penanda tab bisa digeser ===== */
function tabsArrowsInit() {
  const tabs = $('tabs'), l = $('tabsLeft'), r = $('tabsRight');
  if (!tabs || !l || !r) return;
  const wrap = tabs.parentElement;
    const track = $('tabsTrack'), thumb = $('tabsThumb');
  const update = () => {
    const max = tabs.scrollWidth - tabs.clientWidth;
    const hasL = tabs.scrollLeft > 4;
    const hasR = max > 4 && tabs.scrollLeft < max - 4;
    l.hidden = !hasL;
    r.hidden = !hasR;
    wrap.classList.toggle('has-left', hasL);
    wrap.classList.toggle('has-right', hasR);
    if (track && thumb) {
      track.hidden = max <= 4;
      if (max > 4) {
        const w = Math.max(20, (tabs.clientWidth / tabs.scrollWidth) * 100);
        thumb.style.width = `${w}%`;
        thumb.style.transform = `translateX(${(tabs.scrollLeft / max) * (100 / w * (100 - w))}%)`;
      }
    }
  };
  l.addEventListener('click', () => tabs.scrollBy({ left: -160, behavior: 'smooth' }));
  r.addEventListener('click', () => tabs.scrollBy({ left: 160, behavior: 'smooth' }));
  tabs.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.tabsArrowsUpdate = update;
  setTimeout(update, 50);
}

/* ===== mode pengemudi (peta layar penuh) ===== */
let hudRO = null, drvFlashT = null;
function driverMode(on) {
  document.body.classList.toggle('driver-mode', on);
  const pill = $('driverAlert');
  if (pill) { pill.hidden = !on; pill.classList.remove('warn'); }
  clearTimeout(drvFlashT);
  if (hudRO) { hudRO.disconnect(); hudRO = null; }
  document.documentElement.style.removeProperty('--hud-h');
  if (on) {
    window.scrollTo(0, 0);
    // tinggi panel bawah dipakai untuk menaikkan atribusi peta dan tombol "Pusatkan"
    if (window.ResizeObserver) {
      hudRO = new ResizeObserver(() => document.documentElement.style.setProperty('--hud-h', `${$('live').offsetHeight + 16}px`));
      hudRO.observe($('live'));
    }
  }
  if (map) setTimeout(() => map.invalidateSize(), 60);
}
function driverAlertFlash() {
  const pill = $('driverAlert');
  if (!pill || pill.hidden) return;
  pill.classList.add('warn');
  clearTimeout(drvFlashT);
  drvFlashT = setTimeout(() => pill.classList.remove('warn'), 10000);
}

/* ===== menu akun (avatar) ===== */
function acctSet(user) {
  const acct = $('acct'), pub = $('btnTourPub');
  if (!acct || !pub) return;
  acct.hidden = !user;
  pub.hidden = Boolean(user);
  acctClose();
  if (!user) return;
  const name = String(user.displayName || user.email || 'Pengguna');
  $('acctMail').textContent = user.email || '';
  $('acctInitial').textContent = name.trim().charAt(0).toUpperCase() || '?';
  const img = $('acctImg');
  if (user.photoURL) {
    img.onerror = () => { img.hidden = true; };
    img.src = user.photoURL;
    img.hidden = false;
  } else {
    img.hidden = true;
  }
}
function acctClose(refocus) {
  const card = $('acctCard'), btn = $('btnAcct');
  if (!card || card.hidden) return;
  card.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  if (refocus) btn.focus();
}
function acctToggle() {
  const card = $('acctCard'), btn = $('btnAcct');
  if (!card.hidden) { acctClose(); return; }
  card.hidden = false; // animasi mobil pemadam diputar ulang tiap kartu dibuka
  btn.setAttribute('aria-expanded', 'true');
}
$('btnAcct').addEventListener('click', (e) => { e.stopPropagation(); acctToggle(); });
$('acctCard').addEventListener('click', (e) => { if (e.target.closest('.acct-item')) acctClose(); });
document.addEventListener('click', (e) => { if (!e.target.closest('#acct')) acctClose(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('acctCard').hidden && !document.querySelector('.dlg-wrap')) acctClose(true); });