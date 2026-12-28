import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';

const auth = getAuth(initializeApp({
  apiKey: 'AIzaSyC247K8yyL67aWV95KNQy8CkMZsjgGCudQ',
  authDomain: 'gamon-tawing.firebaseapp.com',
  projectId: 'gamon-tawing',
  appId: '1:370162915989:web:76779062da83aa0c5c999c'
}));
const $ = (id) => document.getElementById(id);
const slug = location.pathname.match(/^\/b\/([^/]+)\/?$/)?.[1];
let state = {}, timer = null, lastAt = 0, unread = 0, polling = false;
const seen = new Set();

function toast(text, bad) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`;
  el.textContent = text;
  $('toasts').append(el);
  setTimeout(() => el.remove(), 4500);
}

async function api(action, body, query = '') {
  const headers = { Authorization: `Bearer ${await auth.currentUser.getIdToken()}` };
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api/admin/${action}${query}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) throw new Error(json.message || 'Permintaan gagal. Coba lagi.');
  return json.data;
}

async function run(btn, task, ok) {
  if (btn) btn.disabled = true;
  try { await task(); if (ok) toast(ok); }
  catch (e) { toast(e.message, true); }
  finally { if (btn) btn.disabled = false; }
}

function render(d) {
  state = d;
  const matched = d.status === 'matched';
  const has = d.hasProfile === true;
  const pending = d.legacyPending === true;
  $('st').textContent = matched ? 'Cocok!' : d.status === 'closed' ? 'Proses ditutup' : has ? 'Menunggu' : 'Belum ada profil';
  $('stInfo').textContent = matched ? 'Keputusan menghubungi tetap milikmu.'
    : d.rejected ? 'Profil lama tidak aktif. Hapus di tab Atur untuk mendaftar ulang.'
    : pending ? 'Pendaftaran lama belum aktif. Kirim ulang datamu.'
    : has ? 'Belum ada match. Kami kirim email jika cocok. Cek juga folder Spam.' : 'Isi data di bawah untuk mulai.';
  $('fReg').hidden = has && !pending;
  const name = $('fReg').elements.name;
  name.value ||= d.name || auth.currentUser.displayName || '';

  $('match').hidden = !matched;
  if (matched) {
    const phone = String(d.contact?.phone || '');
    $('cName').textContent = `${d.contact?.name || 'Pasangan'}${phone ? ` (+${phone})` : ''}`;
    $('cWa').hidden = !/^62\d{8,13}$/.test(phone);
    $('cWa').href = `https://wa.me/${phone}`;
    $('anInfo').textContent = d.announced ? 'Sudah diumumkan di kedua halaman.'
      : d.myAgree ? 'Menunggu persetujuan dia.'
      : !d.canAnnounce ? 'Aktifkan halaman balikan kalian berdua dulu.'
      : d.partnerAgree ? 'Dia sudah setuju. Giliranmu.' : 'Tampil publik hanya jika kalian berdua setuju.';
    $('anBtn').textContent = d.myAgree ? 'Batalkan persetujuan' : 'Ya, umumkan';
    $('anBtn').disabled = !d.myAgree && !d.canAnnounce;
  }

  const items = d.reward?.items || [], claim = d.reward?.claim;
  const canClaim = items.length > 0 && (!claim || claim.status === 'cancelled');
  $('fReward').hidden = !(matched && d.announced);
  $('rwInfo').textContent = claim ? ({ pending: 'Menunggu verifikasi admin.', approved: 'Disetujui, hadiah akan dikirim.', delivered: 'Hadiah terkirim.', rejected: 'Klaim ditolak.', cancelled: 'Klaim dibatalkan, bisa diajukan ulang.' }[claim.status] || claim.status) : items.length ? 'Satu klaim per pasangan.' : 'Belum ada hadiah tersedia.';
  $('rwFields').hidden = !canClaim;
  $('fReward').elements.rewardId.replaceChildren(...items.map((i) => new Option(`${i.name} (${i.stock})`, i.id)));

  const page = d.page, f = $('fPage').elements;
  $('fPage').hidden = !page?.url;
  document.querySelector('[data-empty]').hidden = Boolean(page?.url);
  if (page?.url) {
    $('link').value = page.url;
    f.displayName.value = page.displayName || '';
    f.message.value = page.message || '';
    f.active.checked = page.active === true;
  }
  $('fTarget').hidden = !has || pending || d.rejected || d.status === 'closed';
  $('del').closest('.card').hidden = !has;
  syncChat(matched && d.chatAvailable === true);
}

const refresh = async () => render(await api('balikan-status'));
const chatOpen = () => !document.querySelector('[data-panel="chat"]').hidden && !document.hidden;

function badge() {
  $('badge').hidden = !unread;
  $('badge').textContent = unread > 9 ? '9+' : unread;
}

function addMsg(m) {
  if (!m?.id || seen.has(m.id)) return;
  seen.add(m.id);
  lastAt = Math.max(lastAt, Number(m.createdAt) || 0);
  const el = document.createElement('div');
  el.className = `chat-msg${m.mine ? ' mine' : ''}`;
  el.textContent = m.text;
  $('msgs').append(el);
  $('msgs').scrollTop = $('msgs').scrollHeight;
  if (!m.mine && !chatOpen()) { unread += 1; badge(); }
}

async function poll() {
  if (polling || document.hidden) return;
  polling = true;
  try { (await api('balikan-chat-messages', null, lastAt ? `?after=${lastAt}` : '')).messages.forEach(addMsg); }
  catch { /* dicoba lagi pada putaran berikutnya */ }
  finally { polling = false; }
}

function syncChat(on) {
  $('chat').hidden = !on;
  document.querySelector('[data-nochat]').hidden = on;
  if (on && !timer) { poll(); timer = setInterval(poll, 5000); }
  if (!on && timer) { clearInterval(timer); timer = null; lastAt = 0; unread = 0; seen.clear(); $('msgs').replaceChildren(); badge(); }
}

function submit(id, action, ok, make = (v) => v) {
  $(id).addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const values = Object.fromEntries(new FormData(form));
    form.querySelectorAll('[type=checkbox]').forEach((c) => { values[c.name] = c.checked; });
    run(e.submitter, async () => {
      const data = await api(action, make(values));
      if (id !== 'fPage') form.reset();
      render(data);
    }, ok);
  });
}

function bindApp() {
  submit('fReg', 'balikan-register', 'Profil aktif.', (v) => ({ ...v, notifyEx: Boolean(v.targetEmail) }));
  submit('fPage', 'balikan-page-update', 'Halaman disimpan.');
  submit('fTarget', 'balikan-change-target', 'Nomor target diperbarui.');
  submit('fReward', 'balikan-reward-claim', 'Klaim diajukan.');
  $('fChat').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = e.target.elements.text, text = input.value.trim();
    if (text) run(e.submitter, async () => { addMsg((await api('balikan-chat-send', { text })).message); input.value = ''; });
  });
  document.querySelectorAll('[data-tab]').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((t) => t.classList.toggle('on', t === tab));
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab.dataset.tab; });
    if (tab.dataset.tab === 'chat') { unread = 0; badge(); $('msgs').scrollTop = $('msgs').scrollHeight; }
  }));
  $('refresh').onclick = (e) => run(e.target, refresh, 'Status diperbarui.');
  $('anBtn').onclick = (e) => run(e.target, async () => render(await api('balikan-announce', { agree: !state.myAgree })));
  $('copy').onclick = () => run(null, () => navigator.clipboard.writeText($('link').value), 'Link disalin.');
  $('share').onclick = async () => {
    const text = state.announced ? 'Kami balikan!' : 'Aku membuka kesempatan buat balikan.';
    if (navigator.share) await navigator.share({ text, url: $('link').value }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${$('link').value}`)}`, '_blank', 'noopener');
  };
  $('reset').onclick = (e) => { if (confirm('Ganti link? Link lama tidak bisa dibuka lagi.')) run(e.target, async () => render(await api('balikan-page-reset', {})), 'Link diganti.'); };
  $('del').onclick = (e) => { if (confirm('Hapus profil Balikan Mantan?')) run(e.target, async () => { await api('balikan-withdraw', {}); await refresh(); }, 'Profil dihapus.'); };
}

async function publicPage() {
  $('lead').textContent = '';
  $('title').textContent = 'Memuat…';
  try {
    const json = await (await fetch(`/api/admin/balikan-page?slug=${encodeURIComponent(decodeURIComponent(slug))}`)).json();
    const d = json.data;
    if (!json.success || !['open', 'together'].includes(d.state)) throw new Error();
    const together = d.state === 'together';
    $('title').textContent = together ? `${d.displayNames.join(' & ')} memutuskan balikan` : `${d.displayName} membuka kesempatan buat balikan`;
    $('lead').textContent = together ? `Diumumkan ${new Date(Number(d.announcedAt)).toLocaleDateString('id-ID', { dateStyle: 'long' })}` : d.message || '';
    $('info').hidden = together;
    $('gate').hidden = together;
    $('google').textContent = 'Aku juga mau, masuk dengan Google';
    $('google').onclick = () => { location.href = '/balikan/'; };
  } catch { $('title').textContent = 'Halaman tidak tersedia'; }
}

$('theme').onclick = () => {
  const dark = document.documentElement.getAttribute('data-theme') !== 'dark';
  document.documentElement.toggleAttribute('data-theme', false);
  if (dark) document.documentElement.setAttribute('data-theme', 'dark');
  try { localStorage.setItem('gamon_theme', dark ? 'dark' : 'light'); } catch { /* abaikan */ }
};

if (slug) publicPage();
else {
  bindApp();
  $('google').onclick = (e) => run(e.target, () => signInWithPopup(auth, new GoogleAuthProvider()));
  $('logout').onclick = async () => { await signOut(auth); location.reload(); };
  onAuthStateChanged(auth, (user) => {
    $('gate').hidden = $('info').hidden = Boolean(user);
    $('app').hidden = $('logout').hidden = !user;
    if (user) run(null, refresh);
  });
}