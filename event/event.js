import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';

/* ===== Khusus halaman user /event/ ===== */
const CATS = ['Konser', 'Event', 'Kegiatan Akhir Pekan'];
const CITIES = ['Banjarmasin', 'Banjarbaru', 'Banjar', 'Barito Kuala', 'Tapin', 'Hulu Sungai Selatan', 'Hulu Sungai Tengah', 'Hulu Sungai Utara', 'Balangan', 'Tabalong', 'Tanah Laut', 'Tanah Bumbu', 'Kotabaru'];
const STATUS = { pending: 'Menunggu persetujuan', approved: 'Tayang', rejected: 'Ditolak' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const options = (list) => list.map((v) => `<option>${v}</option>`).join('');

const input = (label, name, attr = '') => `<label>${label}<input name="${name}" ${attr}></label>`;
const formFields = () => `<input type="hidden" name="id">
${input('Judul event', 'title', 'maxlength="100" required')}
<label>Kategori<select name="category">${options(CATS)}</select></label>
<label>Kabupaten/Kota<select name="city">${options(CITIES)}</select></label>
<div class="group">
  <label class="check"><input type="checkbox" name="useMap">Pilih lokasi lewat peta</label>
  <button class="btn alt sm" type="button" data-map>Buka peta</button>
  ${input('Nama tempat / alamat', 'venue', 'maxlength="120" required')}
  <input type="hidden" name="lat"><input type="hidden" name="lng">
</div>
<div class="group">
  ${input('Tanggal mulai', 'date', 'type="date" required')}
  <label class="check"><input type="checkbox" name="multiDay">Acara lebih dari satu hari</label>
  ${input('Tanggal selesai', 'endDate', 'type="date"')}
</div>
${input('Jam mulai (WITA)', 'time', 'type="time" required')}
<div class="group">
  ${input('Harga tiket', 'price', 'inputmode="numeric" autocomplete="off" placeholder="Rp50.000"')}
  <label class="check"><input type="checkbox" name="isFree">Tiket gratis</label>
</div>
${input('Penyelenggara', 'organizer', 'maxlength="80" required')}
<label>Poster (opsional)<input type="file" name="posterFile" accept="image/jpeg,image/png,image/webp"></label>
<label class="check"><input type="checkbox" name="removeImage">Hapus poster lama</label>
${input('Link info/tiket (https, opsional)', 'url', 'type="url"')}
<label>Deskripsi<textarea name="description" rows="4" maxlength="1500"></textarea></label>`;

function fill(form, data = {}) {
  form.reset();
  [...form.elements].forEach((el) => { if (el.name && el.type !== 'file' && el.type !== 'checkbox') el.value = data[el.name] || (el.tagName === 'SELECT' ? el.options[0].value : ''); });
}

async function compress(file) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('File bukan gambar yang didukung.'); });
  const canvas = document.createElement('canvas');
  for (let size = 1200; size >= 500; size -= 175) {
    const scale = Math.min(1, size / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.8);
    if (data.length <= 400000) return data;
  }
  throw new Error('Gambar terlalu besar. Pilih gambar lain.');
}

async function values(form) {
   const { posterFile, multiDay, isFree, useMap, ...data } = Object.fromEntries(new FormData(form));
  if (!useMap) data.lat = data.lng = '';
  else if (!data.lat) throw new Error('Pilih titik di peta dulu.');
  if (!multiDay) data.endDate = data.date;
  if (isFree) data.price = 'Gratis';
  if (posterFile?.size) data.imageData = await compress(posterFile);
  return data;
}

/* ===== Popup dan loading ===== */
const style = document.createElement('style');
style.textContent = `
.ui-box{box-sizing:border-box;width:min(340px,calc(100vw - 32px));text-align:center;font-family:Raleway,system-ui,sans-serif;box-shadow:0 20px 60px #0005}
.ev-page .ui-box{margin:auto;padding:28px 24px}
.ui-box::backdrop{background:#0f172a99;backdrop-filter:blur(3px)}
.ui-box[open]{animation:ui-pop .2s ease-out}
.ui-box h3{margin:16px 0 8px;font-size:1.2rem;font-weight:800}
.ui-box p{margin:0;line-height:1.5;overflow-wrap:anywhere}
.ui-icon{width:56px;height:56px;margin:auto;border-radius:50%;display:grid;place-items:center;font-size:28px;font-weight:800;color:#fff}
.ui-success,.ui-ask{background:var(--ui-accent,#db2777);color:var(--ui-on,#fff)}.ui-error{background:#dc2626}
.ui-row{display:flex;gap:12px;margin-top:24px}
.ui-row button{flex:1;min-height:44px;margin:0;cursor:pointer}
.ui-spin{width:44px;height:44px;margin:16px auto;border-radius:50%;border:4px solid #8884;border-top-color:var(--ui-accent,#db2777);animation:ui-turn .8s linear infinite}
@keyframes ui-turn{to{transform:rotate(360deg)}}
@keyframes ui-pop{from{opacity:0;transform:scale(.92)}}
@media(prefers-reduced-motion:reduce){.ui-box[open]{animation:none}.ui-spin{animation-duration:2s}}`;
document.head.append(style);

const spinner = '<div class="ui-spin" role="status" aria-label="Memuat"></div>';

function box(html) {
  const el = document.createElement('dialog');
  el.className = 'ui-box card';
  el.innerHTML = html;
  document.body.append(el);
  el.showModal();
  return el;
}

function popup(type, title, message, buttons) {
  return new Promise((resolve) => {
    const el = box(`<div class="ui-icon ui-${type}" aria-hidden="true">${{ success: '✓', error: '!', ask: '?' }[type]}</div><h3></h3><p></p><form method="dialog" class="ui-row">${buttons}</form>`);
    el.querySelector('h3').textContent = title;
    el.querySelector('p').textContent = message;
    el.onclose = () => { el.remove(); resolve(el.returnValue === 'yes'); };
  });
}

const success = (title, message) => popup('success', title, message, '<button class="btn" value="yes">Oke</button>');
const failure = (message) => popup('error', 'Belum berhasil', message, '<button class="btn" value="yes">Mengerti</button>');
const ask = (title, message, yes) => popup('ask', title, message, `<button class="btn alt" value="no">Batal</button><button class="btn" value="yes">${yes}</button>`);

/* Tampilkan loading selama task berjalan. Mengembalikan true jika berhasil. */
async function busy(message, task) {
  const el = box(`${spinner}<p></p>`);
  el.querySelector('p').textContent = message;
  el.oncancel = (e) => e.preventDefault();
  try {
    await task();
    el.close(); el.remove();
    return true;
  } catch (e) {
    el.close(); el.remove();
    if (e.code !== 'auth/popup-closed-by-user') await failure(e.message);
    return false;
  }
}

/* ===== Halaman ===== */
const auth = getAuth(initializeApp({
  apiKey: 'AIzaSyC247K8yyL67aWV95KNQy8CkMZsjgGCudQ',
  authDomain: 'gamon-tawing.firebaseapp.com',
  projectId: 'gamon-tawing',
  appId: '1:370162915989:web:76779062da83aa0c5c999c'
}));
const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const form = $('form');
let events = [], mine = [], lastList = '', lastMine = '';

// Spinner dan ikon popup mengikuti warna tombol utama halaman.
const main = getComputedStyle(document.querySelector('[data-login]'));
if (main.backgroundColor !== 'rgba(0, 0, 0, 0)') {
  document.documentElement.style.setProperty('--ui-accent', main.backgroundColor);
  document.documentElement.style.setProperty('--ui-on', main.color);
}

async function api(action, body) {
  const headers = {};
  if (auth.currentUser) headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api/admin/${action}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!json.success) throw new Error(json.message || 'Permintaan gagal.');
  return json.data;
}

const fmt = (s, o) => new Date(`${s}T00:00:00Z`).toLocaleDateString('id-ID', { ...o, timeZone: 'UTC' });
function weekend() {
  const now = new Date(Date.now() + 8 * 3600e3);
  const d = now.getUTCDay();
  const at = (n) => new Date(now.getTime() + n * 864e5).toISOString().slice(0, 10);
  const sat = d === 0 ? -1 : 6 - d;
  return [at(sat), at(sat + 1)];
}

// Satu event = satu kartu ringkas; ketuk untuk membuka popup detail.
const keyOf = (e) => String(e.id ?? `${e.title}|${e.date}|${e.venue}`);

const placeText = (e) => {
  const hasCity = e.venue.split(',').some((part) => part.trim().replace(/^(Kota|Kabupaten) /, '') === e.city);
  return hasCity ? e.venue : `${e.venue}, ${e.city}`;
};

const row = (e, own) => `<button type="button" class="card ev" data-open="${esc(keyOf(e))}" aria-haspopup="dialog">
  ${e.poster ? `<img class="ev-bg" src="${esc(e.poster)}" alt="" loading="lazy">` : ''}
  <span class="date"><b>${fmt(e.date, { day: 'numeric' })}</b>${fmt(e.date, { month: 'short' })}<span>${fmt(e.date, { year: 'numeric' })}</span></span>
  <span class="info"><strong>${esc(e.title)}</strong>
    <small class="ev-place">${esc(placeText(e))}</small>
    <small>${own ? `<span class="pill ${e.status}">${STATUS[e.status]}</span>` : `${esc(e.category)}${e.price ? `, ${esc(e.price)}` : ''}`}</small></span>
</button>`;

/* ===== Popup detail ===== */
const sheet = document.createElement('dialog');
sheet.className = 'ev-sheet';
sheet.setAttribute('aria-labelledby', 'sheetTitle');
document.body.append(sheet);
history.scrollRestoration = 'manual';
let current = null;

const longDate = (s) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const mapsUrl = (e) => {
  const target = e.lat && e.lng ? `${e.lat},${e.lng}` : `${e.venue}, Kalimantan Selatan`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(target)}`;
};

const detail = (e, own) => {
  const actions = `${e.url ? `<a class="btn" href="${esc(e.url)}" target="_blank" rel="noopener nofollow ugc">Info/tiket</a>` : ''}
    ${own ? '<button class="btn alt" type="button" data-edit>Edit</button><button class="btn danger" type="button" data-del>Hapus</button>' : ''}`.trim();
  return `<button class="sheet-close" type="button" data-close aria-label="Tutup">✕</button>
  <div class="sheet-body">
    ${e.poster ? `<img class="sheet-poster" src="${esc(e.poster)}" alt="Poster ${esc(e.title)}">` : ''}
    <div class="sheet-content">
      ${own ? `<span class="pill ${e.status}">${STATUS[e.status]}</span>` : `<span class="pill">${esc(e.category)}</span>`}
      <h2 id="sheetTitle">${esc(e.title)}</h2>
      <dl>
        <dt>Waktu</dt>
        <dd>${longDate(e.date)}${e.endDate !== e.date ? ` sampai ${longDate(e.endDate)}` : ''}${e.time ? `<br>${esc(e.time)} WITA` : ''}</dd>
        <dt>Lokasi</dt>
        <dd>${esc(placeText(e))}<br><a href="${esc(mapsUrl(e))}" target="_blank" rel="noopener">Buka di Google Maps</a></dd>
        <dt>Tiket</dt>
        <dd>${esc(e.price || 'Belum dicantumkan')}</dd>
        <dt>Oleh</dt>
        <dd>${esc(e.organizer)}</dd>
      </dl>
      ${e.description ? `<p class="desc">${esc(e.description)}</p>` : ''}
    </div>
  </div>
  ${actions ? `<div class="sheet-actions">${actions}</div>` : ''}`;
};

function openDetail(e, own) {
  if (!e) return;
  current = e;
  sheet.innerHTML = detail(e, own);
  sheet.showModal();
  sheet.querySelector('.sheet-body').scrollTop = 0;
  history.pushState({ sheet: true }, '');
}

// Tombol Back di HP menutup popup, bukan keluar dari halaman.
sheet.addEventListener('close', () => { if (history.state?.sheet) history.back(); });
window.addEventListener('popstate', () => { if (sheet.open) sheet.close(); });

sheet.onclick = async (ev) => {
  if (ev.target === sheet || ev.target.closest('[data-close]')) return sheet.close();
  const data = current;
  if (ev.target.closest('[data-edit]')) {
    sheet.close();
    openForm(data);
    return;
  }
  if (!ev.target.closest('[data-del]')) return;
  if (!await ask('Hapus event ini?', 'Event yang dihapus tidak bisa dikembalikan.', 'Hapus')) return;
  sheet.close();
  if (!await busy('Menghapus event…', () => api('event-delete', { id: data.id }))) return;
  await success('Event dihapus', 'Daftar event akan diperbarui.');
  await reload();
};

// Daftar publik tampil bertahap supaya halaman tidak terlalu panjang.
const PER_PAGE = 10;
let limit = PER_PAGE;
const filtered = () => {
  const [sat, sun] = weekend();
  return events.filter((e) => (!$('fCat').value || e.category === $('fCat').value)
    && (!$('fCity').value || e.city === $('fCity').value)
    && (!$('fWhen').value || (e.date <= sun && e.endDate >= sat)));
};
const moreButton = (rest) => (rest > 0 ? `<button class="btn alt" type="button" data-more>Tampilkan lebih banyak (${rest} lagi)</button>` : '');
const grouped = (list) => list.map((e, i) => {
  const isNewMonth = e.date.slice(0, 7) !== list[i - 1]?.date.slice(0, 7);
  return (isNewMonth ? `<h3 class="month">${fmt(e.date, { month: 'long', year: 'numeric' })}</h3>` : '') + row(e);
}).join('');
function render() {
  const shown = filtered();
  const empty = events.length
    ? `<p class="notice">Tidak ada yang cocok dengan filter.</p><button class="btn" type="button" data-reset>Tampilkan semua (${events.length})</button>`
    : '<p class="notice">Belum ada event tayang. Kamu bisa memasang yang pertama.</p>';
  $('list').innerHTML = grouped(shown.slice(0, limit)) + moreButton(shown.length - limit) || empty;
}

async function load() {
  const next = await api('event-list');
  const key = JSON.stringify(next);
  if (key === lastList) return;
  lastList = key;
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // WITA
  events = next
    .filter((e) => (e.endDate || e.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  render();
}
async function loadMine() {
  const next = auth.currentUser ? await api('event-mine') : [];
  const key = JSON.stringify(next);
  if (key === lastMine) return;
  lastMine = key;
  mine = next;
  $('mine').innerHTML = mine.map((e) => row(e, true)).join('') || '<p class="notice">Kamu belum memasang event.</p>';
}
const refresh = () => Promise.all([load(), loadMine()]);
async function reload() {
  lastList = '';
  lastMine = '';
  $('list').innerHTML = spinner;
  $('mine').innerHTML = spinner;
  await refresh().catch(() => { $('list').textContent = $('mine').textContent = 'Daftar gagal dimuat. Muat ulang halaman.'; });
}

function show(name) {
  all('[data-tab]').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  all('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  window.scrollTo(0, 0);
}
// Ketikan angka otomatis jadi format rupiah.
const rupiah = (v) => {
  const digits = v.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
  return digits ? `Rp${Number(digits).toLocaleString('id-ID')}` : '';
};

// Tampilkan atau sembunyikan kolom sesuai checkbox.
function syncForm() {
  const { date, endDate, multiDay, price, isFree } = form.elements;
  endDate.closest('label').hidden = endDate.disabled = !multiDay.checked;
  endDate.required = multiDay.checked;
  endDate.min = date.value;
  price.closest('label').hidden = price.disabled = isFree.checked;
  price.required = !isFree.checked;
      const { useMap, lat, venue } = form.elements;
  const mapButton = form.querySelector('[data-map]');
  mapButton.hidden = !useMap.checked;
  mapButton.textContent = lat.value ? 'Ubah titik di peta' : 'Buka peta';
  venue.closest('label').hidden = useMap.checked && !lat.value;
  venue.required = !venue.closest('label').hidden;
}

/* ===== Pilih lokasi di peta ===== */
const addTag = (tag, props) => new Promise((resolve, reject) => {
  const el = Object.assign(document.createElement(tag), props, { onload: resolve });
  el.onerror = () => { el.remove(); reject(new Error('Peta gagal dimuat. Periksa koneksi internet.')); };
  document.head.append(el);
});
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min';
const loadLeaflet = () => Promise.all([
  addTag('link', { rel: 'stylesheet', href: `${LEAFLET}.css` }),
  addTag('script', { src: `${LEAFLET}.js` })
]);

async function osm(path, params) {
  const query = new URLSearchParams({ format: 'jsonv2', 'accept-language': 'id', ...params });
  const res = await fetch(`https://nominatim.openstreetmap.org/${path}?${query}`);
  if (!res.ok) throw new Error('Pencarian gagal.');
  return res.json();
}
const shortName = (place) => (place.display_name || '').split(',').slice(0, 3).join(',');

const mapBox = document.createElement('dialog');
mapBox.className = 'map-box';
mapBox.setAttribute('aria-label', 'Pilih lokasi di peta');
mapBox.innerHTML = `<div class="map-search">
    <input type="search" placeholder="Cari nama tempat atau jalan" aria-label="Cari tempat">
    <button class="btn sm" type="button" data-find>Cari</button>
  </div>
  <div class="map-results"></div>
  <div class="map-view"></div>
  <p class="hint map-info"></p>
  <div class="actions">
    <button class="btn alt" type="button" data-cancel>Batal</button>
    <button class="btn" type="button" data-ok>Pakai titik ini</button>
  </div>`;
document.body.append(mapBox);
const q = (selector) => mapBox.querySelector(selector);
let map, marker, picked, pickedName;

function setPoint(latlng, name = '') {
  picked = latlng;
  pickedName = name;
  if (!marker) {
    marker = L.marker(latlng, { draggable: true }).addTo(map);
    marker.on('dragend', () => setPoint(marker.getLatLng()));
  } else marker.setLatLng(latlng);
  q('[data-ok]').disabled = false;
  q('.map-info').textContent = name || 'Titik dipilih. Geser pin kalau kurang pas.';
}

async function openMap() {
  if (!window.L && !await busy('Memuat peta…', loadLeaflet)) return;
  mapBox.showModal();
  if (!map) {
    map = L.map(q('.map-view'));
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
    map.on('click', (ev) => setPoint(ev.latlng.wrap()));
  }
  marker?.remove();
  marker = picked = null;
  q('[data-ok]').disabled = true;
  q('.map-results').innerHTML = q('input').value = '';
  q('.map-info').textContent = 'Cari tempat, atau ketuk langsung di peta.';
  map.invalidateSize();
  const { lat, lng } = form.elements;
  if (lat.value) {
    const saved = L.latLng(Number(lat.value), Number(lng.value));
    map.setView(saved, 16);
    setPoint(saved);
  } else map.setView([-3.38, 114.72], 10);
}

async function searchPlace() {
  const text = q('input').value.trim();
  if (!text || q('[data-find]').disabled) return;
  q('[data-find]').disabled = true;
  q('.map-results').innerHTML = '';
  q('.map-info').textContent = 'Mencari…';
  try {
    const found = await osm('search', { q: text, countrycodes: 'id', viewbox: '114.2,-1.2,116.7,-4.9', bounded: 1, limit: 5 });
    q('.map-info').textContent = found.length ? 'Pilih salah satu hasil.' : 'Tidak ketemu. Ketuk langsung di peta.';
    found.forEach((place) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = shortName(place);
      item.onclick = () => {
        const point = L.latLng(Number(place.lat), Number(place.lon));
        map.setView(point, 17);
        setPoint(point, shortName(place));
        q('.map-results').innerHTML = '';
      };
      q('.map-results').append(item);
    });
  } catch {
    q('.map-info').textContent = 'Pencarian gagal. Ketuk langsung di peta.';
  }
  q('[data-find]').disabled = false;
}

q('[data-find]').onclick = searchPlace;
q('input').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); searchPlace(); } };
q('[data-cancel]').onclick = () => mapBox.close();
q('[data-ok]').onclick = async () => {
  const { lat, lng, venue } = form.elements;
  const point = picked, name = pickedName;
  const newLat = point.lat.toFixed(6), newLng = point.lng.toFixed(6);
  mapBox.close();
  if (Number(newLat) === Number(lat.value) && Number(newLng) === Number(lng.value)) return;
  let found = name;
  if (!found) await busy('Mengambil alamat…', async () => {
    found = await osm('reverse', { lat: newLat, lon: newLng }).then(shortName).catch(() => '');
  });
  lat.value = newLat;
  lng.value = newLng;
  venue.value = found.slice(0, 120);
  syncForm();
};

form.addEventListener('click', (ev) => { if (ev.target.matches('[data-map]')) openMap(); });

function openForm(data) {
  fill(form, data);
  const { multiDay, isFree, price } = form.elements;
  const oldPrice = (data?.price || '').trim();
  multiDay.checked = Boolean(data?.endDate && data.endDate !== data.date);
  isFree.checked = /^gratis$/i.test(oldPrice);
  price.value = /^(rp\.?\s*)?[\d.]+$/i.test(oldPrice) ? rupiah(oldPrice) : '';
    form.elements.useMap.checked = Boolean(data?.lat && data?.lng);
  syncForm();
  $('formTitle').textContent = data ? 'Edit event' : 'Pasang event';
  form.hidden = false;
  form.elements.removeImage.closest('label').hidden = !data?.poster;
  $('add').hidden = $('mine').hidden = true;
  form.scrollIntoView({ block: 'start' });
}
function closeForm() {
  form.hidden = true;
  $('add').hidden = $('mine').hidden = false;
}
const resetFilters = () => { limit = PER_PAGE; ['fWhen', 'fCat', 'fCity'].forEach((id) => { $(id).value = ''; }); };

// Poster yang gagal dimuat dibuang, supaya kartunya tampil polos.
document.addEventListener('error', (ev) => { if (ev.target.matches?.('.ev img, .ev-sheet img')) ev.target.remove(); }, true);
$('fCat').innerHTML += options(CATS);
$('fCity').innerHTML += options(CITIES);
['fWhen', 'fCat', 'fCity'].forEach((id) => { $(id).onchange = () => { limit = PER_PAGE; render(); }; });
form.innerHTML = `<h2 id="formTitle">Pasang event</h2>${formFields()}<p class="hint">Event tayang setelah disetujui admin. Edit akan ditinjau ulang.</p><div class="actions"><button class="btn">Kirim</button><button class="btn alt" type="button" id="cancel">Batal</button></div>`;
form.oninput = (ev) => {
  if (ev.target.name === 'price') ev.target.value = rupiah(ev.target.value);
  syncForm();
};
all('[data-tab]').forEach((t) => { t.onclick = () => show(t.dataset.tab); });
all('[data-login]').forEach((b) => { b.onclick = () => busy('Menunggu login Google…', () => signInWithPopup(auth, new GoogleAuthProvider())); });
$('add').onclick = () => openForm();
$('cancel').onclick = () => { closeForm(); window.scrollTo(0, 0); };
$('logout').onclick = async () => {
  if (!await ask('Keluar akun?', 'Kamu perlu masuk lagi untuk memasang event.', 'Keluar')) return;
  if (await busy('Sedang keluar…', () => signOut(auth))) location.reload();
};
form.onsubmit = async (ev) => {
  ev.preventDefault();
  if (!await busy('Mengirim event…', async () => { await api('event-save', await values(form)); })) return;
  await success('Event terkirim', 'Event akan tayang setelah disetujui admin.');
  closeForm();
  resetFilters();
  window.scrollTo(0, 0);
  await reload();
};
$('list').onclick = (ev) => {
  const card = ev.target.closest('[data-open]');
  if (card) return openDetail(events.find((e) => keyOf(e) === card.dataset.open));
    if (ev.target.matches('[data-more]')) {
    limit += PER_PAGE;
    render();
    return;
  }
  if (!ev.target.matches('[data-reset]')) return;
  resetFilters();
  render();
};
$('mine').onclick = (ev) => {
  const card = ev.target.closest('[data-open]');
  if (card) openDetail(mine.find((e) => keyOf(e) === card.dataset.open), true);
};
onAuthStateChanged(auth, (user) => {
  all('[data-guest]').forEach((el) => { el.hidden = Boolean(user); });
  all('[data-user]').forEach((el) => { el.hidden = !user; });
  lastMine = '';
  if (user) $('mine').innerHTML = spinner;
  loadMine().catch(() => { $('mine').textContent = 'Event kamu gagal dimuat. Muat ulang halaman.'; });
});
$('list').innerHTML = spinner;
load().catch((e) => { $('list').textContent = e.message; });
// Perbarui otomatis saat kembali ke tab browser ini dan setiap 60 detik.
const autoRefresh = () => { if (!document.hidden) refresh().catch(() => {}); };
document.addEventListener('visibilitychange', autoRefresh);
setInterval(autoRefresh, 60000);