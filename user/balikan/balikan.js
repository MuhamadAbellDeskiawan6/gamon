import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';

const firebaseConfig = {
  apiKey: 'AIzaSyC247K8yyL67aWV95KNQy8CkMZsjgGCudQ',
  authDomain: 'gamon-tawing.firebaseapp.com',
  projectId: 'gamon-tawing',
  storageBucket: 'gamon-tawing.firebasestorage.app',
  messagingSenderId: '370162915989',
  appId: '1:370162915989:web:76779062da83aa0c5c999c',
  measurementId: 'G-DDRQKDZXV7'
};

const auth = getAuth(initializeApp(firebaseConfig));
const page = document.body.dataset.page;

function authErrorMessage(error) {
  const code = String(error?.code || '');
  if (code === 'auth/email-already-in-use') return 'Email ini sudah terdaftar. Silakan masuk.';
  if (code === 'auth/invalid-email') return 'Format email tidak valid.';
  if (code === 'auth/weak-password') return 'Password minimal 6 karakter.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Email atau password tidak sesuai.';
  }
  if (code === 'auth/popup-blocked') return 'Popup diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.';
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Email ini sudah memakai metode masuk lain. Coba masuk dengan email dan password.';
  }
  if (code === 'auth/unauthorized-domain') return 'Domain ini belum diizinkan di Firebase Authentication.';
  if (code === 'auth/operation-not-allowed') return 'Login Google belum diaktifkan di Firebase Console.';
  if (code === 'auth/too-many-requests') return 'Terlalu banyak percobaan. Coba lagi nanti.';
  if (code === 'auth/network-request-failed') return 'Koneksi gagal. Periksa jaringan lalu coba lagi.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
  if (code === 'google-email-unverified') return 'Akun Google ini tidak memiliki email yang terverifikasi.';
  return 'Autentikasi gagal. Coba lagi.';
}

let popupDialog = null;
let popupResolve = null;
let popupTimer = null;

function finishPopup() {
  clearTimeout(popupTimer);
  const resolve = popupResolve;
  popupResolve = null;
  if (resolve) resolve();
}

function createPopup() {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'popup-title');
  dialog.setAttribute('aria-describedby', 'popup-text');
  dialog.innerHTML = `
    <div class="popup-icon" aria-hidden="true"></div>
    <h2 id="popup-title"></h2>
    <p id="popup-text"></p>
    <button type="button" class="button">Oke</button>`;
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (!dialog.open) finishPopup();
  });
  document.body.appendChild(dialog);
  return dialog;
}

function showPopup(text, type = 'success', { autoClose = 0 } = {}) {
  const titles = { success: 'Berhasil!', error: 'Gagal', info: 'Info' };
  popupDialog = popupDialog || createPopup();
  finishPopup();

  popupDialog.className = `popup is-${type}`;
  popupDialog.querySelector('h2').textContent = titles[type] || titles.info;
  popupDialog.querySelector('p').textContent = text;
  if (!popupDialog.open) popupDialog.showModal();

  return new Promise((resolve) => {
    popupResolve = resolve;
    if (autoClose) popupTimer = setTimeout(() => popupDialog.close(), autoClose);
  });
}

function setMessage(element, message, isError = false) {
  element.textContent = message || '';
  element.hidden = !message;
  element.classList.toggle('is-error', isError);
  if (message) showPopup(message, isError ? 'error' : 'success');
}

function setButtonLoading(button, loading, label = 'Memproses...') {
  if (loading) {
    if (!button.dataset.idleLabel) button.dataset.idleLabel = button.textContent.trim();
    button.disabled = true;
    button.classList.add('is-loading');
    button.setAttribute('aria-busy', 'true');
    button.textContent = label;
    return;
  }

  if (button.dataset.idleLabel) {
    button.textContent = button.dataset.idleLabel;
    delete button.dataset.idleLabel;
  }
  button.disabled = false;
  button.classList.remove('is-loading');
  button.removeAttribute('aria-busy');
}

function bindAuthPage() {
  const form = document.getElementById('auth-form');
  const message = document.getElementById('auth-message');
  const button = document.getElementById('submit-button');
  const googleButton = document.getElementById('google-auth-button');
  // Mencegah redirect otomatis memotong popup saat user sedang login
  let manualAuth = false;
  const setAuthBusy = (busy, label) => {
    setButtonLoading(button, busy, label);
    setButtonLoading(googleButton, busy, label);
  };
  const goToDashboard = async () => {
    setAuthBusy(false);
    await showPopup('Berhasil masuk. Mengalihkan ke dashboard…', 'success', { autoClose: 1500 });
    location.replace('dashboard.html');
  };

  if (page === 'login' && new URLSearchParams(location.search).get('verify') === '1') {
    setMessage(message, 'Email akun ini belum terverifikasi. Masuk untuk mengirim ulang tautan verifikasi.', true);
  }

  onAuthStateChanged(auth, (user) => {
    if (user?.emailVerified && !manualAuth) location.replace('dashboard.html');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    manualAuth = true;
    const formData = new FormData(form);
    const email = String(formData.get('email') || '').trim().toLowerCase();
    const password = String(formData.get('password') || '');
    setAuthBusy(true, page === 'register' ? 'Membuat akun...' : 'Memproses...');
    setMessage(message, '');

    if (page === 'register') {
      let createdUser = null;
      try {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        createdUser = credential.user;
        await sendEmailVerification(createdUser);
        await signOut(auth);
        form.reset();
        setMessage(message, 'Akun dibuat. Buka tautan verifikasi yang dikirim ke email sebelum masuk.');
      } catch (error) {
        if (createdUser && auth.currentUser) {
          try {
            await signOut(auth);
          } catch (signOutError) {
            setMessage(message, `Email verifikasi belum selesai dikirim dan sesi belum dapat ditutup: ${authErrorMessage(signOutError)}`, true);
            return;
          }
        }
        const text = createdUser
          ? 'Akun sudah dibuat, tetapi email verifikasi gagal dikirim. Coba masuk untuk meminta tautan baru.'
          : authErrorMessage(error);
        setMessage(message, text, true);
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      await reload(credential.user);
      if (!credential.user.emailVerified) {
        await sendEmailVerification(credential.user);
        await signOut(auth);
        setMessage(message, 'Email belum terverifikasi. Tautan verifikasi baru telah dikirim. Periksa kotak masuk dan folder spam.', true);
        return;
      }
      await goToDashboard();
    } catch (error) {
      if (auth.currentUser && !auth.currentUser.emailVerified) {
        try {
          await signOut(auth);
        } catch (signOutError) {
          setMessage(message, `Sesi belum dapat ditutup: ${authErrorMessage(signOutError)}`, true);
          return;
        }
      }
      setMessage(message, authErrorMessage(error), true);
    } finally {
      setAuthBusy(false);
    }
  });

  googleButton.addEventListener('click', async () => {
    manualAuth = true;
    setAuthBusy(true, 'Menghubungkan...');
    setMessage(message, '');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await signInWithPopup(auth, provider);
      await reload(credential.user);
      const email = String(credential.user.email || '').trim();
      if (!email || !credential.user.emailVerified) {
        await signOut(auth);
        setMessage(message, authErrorMessage({ code: 'google-email-unverified' }), true);
        return;
      }
      await goToDashboard();
    } catch (error) {
      setMessage(message, authErrorMessage(error), true);
    } finally {
      setAuthBusy(false);
    }
  });
}

function setPageMessage(message, isError = false) {
  setMessage(document.getElementById('page-message'), message, isError);
}

function setStatusLine(text, matched = false) {
  document.getElementById('status-label').textContent = text;
  document.getElementById('status-check').hidden = !matched;
  document.getElementById('status-panel').classList.toggle('is-matched', matched);
}

async function callBalikanApi(action, { method = 'POST', body, query } = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sesi tidak ditemukan. Silakan masuk kembali.');

  const headers = { Authorization: `Bearer ${await user.getIdToken()}` };
  const options = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const queryString = query && Object.keys(query).length
    ? `?${new URLSearchParams(query).toString()}`
    : '';
  const response = await fetch(`/api/admin/${encodeURIComponent(action)}${queryString}`, options);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Server mengirim respons yang tidak dapat dibaca.');
  }
  if (!response.ok || result.success !== true) {
    const error = new Error(result.message || 'Permintaan gagal. Coba lagi.');
    error.code = result.code || 'balikan-failed';
    throw error;
  }
  return result.data;
}

async function fetchPublicPage(slug) {
  const response = await fetch(`/api/admin/balikan-page?slug=${encodeURIComponent(slug)}`);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Halaman belum dapat dimuat. Coba lagi.');
  }
  if (!response.ok || result.success !== true) {
    throw new Error('Halaman belum dapat dimuat. Coba lagi.');
  }
  return result.data;
}

function renderOwnedPage(pageData) {
  const panel = document.getElementById('page-panel');
  if (!panel) return;
  panel.hidden = !pageData?.url;
  if (!pageData?.url) return;

  const linkField = document.getElementById('page-link');
  linkField.value = pageData.url;
  document.getElementById('page-open-link').href = pageData.url;
  panel.dataset.announced = pageData.announced === true ? 'true' : 'false';
  panel.dataset.partnerDisplayName = pageData.partnerDisplayName || '';
  const form = document.getElementById('page-form');
  if (form.dataset.slug !== pageData.slug) {
    document.getElementById('page-display-name').value = pageData.displayName || '';
    document.getElementById('page-note').value = pageData.message || '';
    document.getElementById('page-active').checked = pageData.active === true;
    form.dataset.slug = pageData.slug;
  } else {
    document.getElementById('page-active').checked = pageData.active === true;
  }
  updatePagePreview();
}

function updatePagePreview() {
  const displayName = document.getElementById('page-display-name');
  if (!displayName) return;
  const name = displayName.value.trim() || 'Nama panggilan';
  document.getElementById('page-preview-title').textContent =
    `${name} membuka kesempatan buat balikan`;
  const message = document.getElementById('page-note').value.trim();
  const previewMessage = document.getElementById('page-preview-message');
  previewMessage.textContent = message;
  previewMessage.hidden = !message;
  const active = document.getElementById('page-active').checked;
  const badge = document.getElementById('page-preview-badge');
  badge.textContent = active ? 'Masih terbuka' : 'Halaman tidak aktif';
}

function currentPageUrl() {
  return document.getElementById('page-link').value;
}

function pageShareText() {
  const announced = document.getElementById('page-panel').dataset.announced === 'true';
  return announced
    ? `Kami balikan! Lihat pengumuman kami: ${currentPageUrl()}`
    : `Aku membuka kesempatan buat balikan. Kalau kamu juga mau, lihat halaman ini: ${currentPageUrl()}`;
}

async function copyPageLink() {
  const url = currentPageUrl();
  if (!url) throw new Error('Link halaman belum tersedia.');
  try {
    await navigator.clipboard.writeText(url);
    return;
  } catch {
    const field = document.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    if (!copied) throw new Error('Link tidak dapat disalin. Salin link secara manual.');
  }
}

function drawWrappedText(context, text, x, y, maxWidth, lineHeight) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  lines.forEach((item, index) => context.fillText(item, x, y + index * lineHeight));
}

async function downloadStoryImage() {
  if (typeof window.qrcode !== 'function') {
    throw new Error('QR code belum siap. Muat ulang halaman lalu coba lagi.');
  }
  const url = currentPageUrl();
  const displayName = document.getElementById('page-display-name').value.trim() || 'Aku';
  const pagePanel = document.getElementById('page-panel');
  const announced = pagePanel.dataset.announced === 'true';
  const partnerName = pagePanel.dataset.partnerDisplayName || 'dia';
  const headline = announced
    ? `${displayName} & ${partnerName} memutuskan balikan`
    : `${displayName} membuka kesempatan buat balikan`;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak dapat membuat gambar Story.');

  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#d4e9f5');
  gradient.addColorStop(1, '#fff0bf');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = 'center';
  context.fillStyle = '#0b2342';
  context.font = '800 48px Inter, sans-serif';
  context.fillText(announced ? 'KAMI BALIKAN' : 'BALIKAN MANTAN', 540, 300);
  context.font = '800 78px "Bricolage Grotesque", Inter, sans-serif';
  drawWrappedText(context, headline, 540, 510, 900, 100);

  const qr = window.qrcode(0, 'Q');
  qr.addData(url);
  qr.make();
  const modules = qr.getModuleCount();
  const quietZone = 4;
  const cellSize = Math.floor(560 / (modules + quietZone * 2));
  const qrSize = cellSize * (modules + quietZone * 2);
  const qrX = Math.floor((canvas.width - qrSize) / 2);
  const qrY = 990;
  context.fillStyle = '#fff';
  context.fillRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
  context.fillStyle = '#0b2342';
  for (let row = 0; row < modules; row += 1) {
    for (let column = 0; column < modules; column += 1) {
      if (qr.isDark(row, column)) {
        context.fillRect(
          qrX + (column + quietZone) * cellSize,
          qrY + (row + quietZone) * cellSize,
          cellSize,
          cellSize
        );
      }
    }
  }
  context.font = '600 34px Inter, sans-serif';
  context.fillText(url, 540, 1650, 960);
  context.font = '500 30px Inter, sans-serif';
  context.fillText(
    announced ? 'Pengumuman resmi di halaman kami' : 'Pindai QR atau buka link untuk melihat halaman',
    540,
    1720,
    960
  );

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Gambar Story tidak dapat dibuat.');
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'halaman-balikan-story.png';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

/* ===================== CHAT ===================== */
const chat = {
  active: false,
  timer: null,
  busy: false,
  lastAt: 0,
  seen: new Set(),
  unreadIds: new Set(),
  seenAt: 0,
  inView: false,
  observer: null
};
const CHAT_POLL_MS = 5000;
const BASE_DOCUMENT_TITLE = document.title;

function chatSeenKey() {
  return `balikan-chat-seen:${auth.currentUser?.uid || ''}`;
}

function loadChatSeenAt() {
  try {
    return Number(localStorage.getItem(chatSeenKey())) || 0;
  } catch {
    return 0;
  }
}

function saveChatSeenAt(value) {
  try {
    localStorage.setItem(chatSeenKey(), String(value));
  } catch {
    /* penyimpanan browser bisa diblokir; abaikan */
  }
}

function ensureChatFab() {
  let fab = document.getElementById('chat-fab');
  if (fab) return fab;
  fab = document.createElement('button');
  fab.id = 'chat-fab';
  fab.type = 'button';
  fab.className = 'chat-fab';
  fab.hidden = true;
  fab.innerHTML =
    '<span class="chat-fab-icon" aria-hidden="true">💬</span>' +
    '<span id="chat-fab-badge" class="chat-fab-badge">0</span>';
  fab.addEventListener('click', goToChat);
  document.body.appendChild(fab);
  return fab;
}

function renderChatBadge() {
  const fab = ensureChatFab();
  const count = chat.unreadIds.size;
  const show = chat.active && count > 0;
  fab.hidden = !show;
  document.getElementById('chat-fab-badge').textContent = count > 99 ? '99+' : String(count);
  fab.setAttribute('aria-label', `${count} pesan baru. Buka chat`);
  document.title = show ? `(${count > 99 ? '99+' : count}) ${BASE_DOCUMENT_TITLE}` : BASE_DOCUMENT_TITLE;
}

function markChatSeen() {
  if (chat.lastAt > chat.seenAt) {
    chat.seenAt = chat.lastAt;
    saveChatSeenAt(chat.seenAt);
  }
  chat.unreadIds.clear();
  renderChatBadge();
}

function checkChatSeen() {
  if (chat.active && chat.inView && !document.hidden) markChatSeen();
}

function goToChat() {
  const panel = document.getElementById('chat-panel');
  if (!panel || panel.hidden) return;
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  markChatSeen();
  setTimeout(() => document.getElementById('chat-input')?.focus({ preventScroll: true }), 600);
}

function observeChatPanel() {
  if (chat.observer || !('IntersectionObserver' in window)) return;
  const panel = document.getElementById('chat-panel');
  if (!panel) return;
  chat.observer = new IntersectionObserver((entries) => {
    chat.inView = entries[0].isIntersecting;
    checkChatSeen();
  }, { threshold: 0.4 });
  chat.observer.observe(panel);
}

function formatChatTime(timestamp) {
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function appendChatMessages(messages, { forceScroll = false } = {}) {
  const thread = document.getElementById('chat-thread');
  const empty = document.getElementById('chat-empty');
  if (!thread || !Array.isArray(messages)) return;
  const nearBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
  let added = 0;

  messages.forEach((message) => {
    const id = String(message?.id || '');
    if (!id || chat.seen.has(id)) return;
    chat.seen.add(id);
    const createdAt = Number(message.createdAt) || 0;
    chat.lastAt = Math.max(chat.lastAt, createdAt);
    if (!message.mine && createdAt > chat.seenAt) chat.unreadIds.add(id);

    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${message.mine ? 'is-mine' : 'is-theirs'}`;
    const text = document.createElement('p');
    text.textContent = String(message.text || '');
    const time = document.createElement('time');
    time.textContent = formatChatTime(message.createdAt);
    bubble.append(text, time);
    thread.appendChild(bubble);
    added += 1;
  });

  if (added) {
    empty.hidden = true;
    if (forceScroll || nearBottom) thread.scrollTop = thread.scrollHeight;
    checkChatSeen();
    renderChatBadge();
  }
}

function resetChatThread() {
  chat.lastAt = 0;
  chat.seen = new Set();
  chat.unreadIds.clear();
  const thread = document.getElementById('chat-thread');
  thread.querySelectorAll('.chat-bubble').forEach((node) => node.remove());
  document.getElementById('chat-empty').hidden = false;
  renderChatBadge();
}

async function pollChat(initial = false) {
  if (!chat.active || chat.busy || document.hidden) return;
  chat.busy = true;
  try {
    const data = await callBalikanApi('balikan-chat-messages', {
      method: 'GET',
      query: chat.lastAt ? { after: String(chat.lastAt) } : {}
    });
    if (!chat.active) return;
    appendChatMessages(data.messages, { forceScroll: initial });
  } catch (error) {
    if (error.code === 'chat-not-available') {
      stopChat();
      document.getElementById('chat-panel').hidden = true;
      refreshStatus().catch(() => {});
    }
  } finally {
    chat.busy = false;
  }
}

function startChat() {
  stopChat();
  resetChatThread();
  chat.seenAt = loadChatSeenAt();
  observeChatPanel();
  chat.active = true;
  pollChat(true);
  chat.timer = setInterval(() => pollChat(false), CHAT_POLL_MS);
}

function stopChat() {
  chat.active = false;
  if (chat.timer) clearInterval(chat.timer);
  chat.timer = null;
  renderChatBadge();
}

function syncChat(data) {
  const panel = document.getElementById('chat-panel');
  if (!panel) return;
  const available = data.status === 'matched' && data.chatAvailable === true;
  panel.hidden = !available;
  if (!available) {
    if (chat.active) {
      stopChat();
      resetChatThread();
    }
    return;
  }
  const partnerName = String(data.partnerDisplayName || '').trim();
  document.getElementById('chat-partner-name').textContent = partnerName ? `dengan ${partnerName}` : '';
  if (!chat.active) startChat();
}

function bindChat() {
  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const button = document.getElementById('chat-send-button');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    setButtonLoading(button, true, 'Mengirim...');
    try {
      const data = await callBalikanApi('balikan-chat-send', { body: { text } });
      input.value = '';
      appendChatMessages([data.message], { forceScroll: true });
      markChatSeen();
    } catch (error) {
      if (error.code === 'chat-not-available') {
        stopChat();
        document.getElementById('chat-panel').hidden = true;
        refreshStatus().catch(() => {});
      }
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
      input.focus();
    }
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      pollChat(false);
      checkChatSeen();
    }
  });
}

function renderStatus(data) {
  const statusDetail = document.getElementById('status-detail');
  const pending = data.legacyPending === true;
  const hasProfile = data.hasProfile === true;
  const matched = data.status === 'matched';
  const currentUser = auth.currentUser;

  renderOwnedPage(data.page);
  statusDetail.classList.remove('error-text');
  document.getElementById('match-panel').classList.toggle('is-matched', matched);
  document.getElementById('announce-panel').hidden = !matched;
  if (matched) renderAnnouncement(data);
  renderReward(data);
  syncChat(data);
  document.getElementById('register-panel').hidden = hasProfile && !pending;
  document.getElementById('match-panel').hidden = !matched;
  document.getElementById('change-target-panel').hidden =
    !hasProfile || pending || data.rejected || data.status === 'closed';
  document.getElementById('withdraw-panel').hidden = !hasProfile;

  const emailField = document.getElementById('profile-email');
  if (currentUser?.email) emailField.value = currentUser.email;
  const nameField = document.getElementById('profile-name');
  if (!nameField.value && (data.name || currentUser?.displayName || currentUser?.email)) {
    nameField.value = data.name || currentUser.displayName || currentUser.email.split('@')[0];
  }

  const ownPhoneField = document.getElementById('own-phone');
  const targetPhoneField = document.getElementById('target-phone');
  targetPhoneField.required = true;
  ownPhoneField.readOnly = false;
  if (pending && data.pendingPhone && !ownPhoneField.value) ownPhoneField.value = data.pendingPhone;
  document.getElementById('register-button').textContent =
    pending ? 'Simpan ulang dan aktifkan' : 'Daftar dan aktifkan';

  if (!hasProfile) {
    setStatusLine('Belum ada profil');
    statusDetail.textContent = 'Isi data untuk mulai menggunakan Balikan Mantan. Nomor yang didaftarkan tidak diverifikasi.';
    return;
  }
  if (pending) {
    setStatusLine('Menunggu');
    statusDetail.textContent = 'Pendaftaran lama belum aktif. Perbarui data dan kirim ulang untuk mengaktifkannya.';
    return;
  }
  if (data.rejected) {
    setStatusLine('Menunggu');
    statusDetail.textContent = 'Profil lama tidak aktif. Hapus profil jika ingin memulai pendaftaran baru.';
    return;
  }
  if (matched) {
    setStatusLine('Cocok!', true);
    statusDetail.textContent = 'Nama dan nomor WhatsApp pasangan tersedia di bawah. Keputusan untuk menghubungi tetap sepenuhnya milikmu.';
    const name = String(data.contact?.name || 'Nama tidak tersedia');
    const phone = String(data.contact?.phone || '');
    document.getElementById('contact-name').textContent = name;
    document.getElementById('contact-phone').textContent = phone ? `+${phone}` : '';
    const contactLink = document.getElementById('contact-link');
    if (/^62\d{8,13}$/.test(phone)) {
      contactLink.href = `https://wa.me/${phone}`;
      contactLink.hidden = false;
    } else {
      contactLink.hidden = true;
    }
    return;
  }
  if (data.status === 'closed') {
    setStatusLine('Proses sudah ditutup');
    statusDetail.textContent = 'Tidak ada informasi kontak yang ditampilkan. Kamu tetap dapat menghapus profil.';
    return;
  }

  setStatusLine('Menunggu');
  statusDetail.textContent = 'Belum ada match. Biarkan ajuanmu tetap aktif. Kami kirim email jika ada match. Simpan muhamadabelldeskiawan@gmail.com ke kontak dan cek folder Spam.';
}

function renderAnnouncement(data) {
  const ownName = data.page?.displayName || 'Nama panggilan belum tersedia';
  const partnerName = data.partnerDisplayName || 'Nama panggilan belum tersedia';
  document.getElementById('announce-my-name').textContent = ownName;
  document.getElementById('announce-partner-name').textContent = partnerName;

  const status = document.getElementById('announce-status');
  if (data.announced === true) {
    status.textContent = 'Kalian sudah mengumumkan balikan di kedua halaman.';
  } else if (data.myAgree === true) {
    status.textContent = 'Menunggu persetujuan dia.';
  } else if (data.partnerAgree === true) {
    status.textContent = 'Dia sudah setuju. Setujui juga agar pengumuman tampil di kedua halaman.';
  } else {
    status.textContent = 'Belum ada yang menyetujui pengumuman.';
  }

  const canAnnounce = data.canAnnounce === true;
  document.getElementById('announce-yes-button').hidden = data.myAgree === true;
  document.getElementById('announce-yes-button').disabled = !canAnnounce;
  document.getElementById('announce-cancel-button').hidden = data.myAgree !== true;
  document.getElementById('announce-blocked').hidden = canAnnounce;
}

function renderReward(data) {
  const panel = document.getElementById('reward-panel');
  const form = document.getElementById('reward-claim-form');
  const select = document.getElementById('reward-select');
  const status = document.getElementById('reward-claim-status');
  const items = Array.isArray(data.reward?.items) ? data.reward.items : [];
  const claim = data.reward?.claim || null;
  const previousValue = select.value;
  const labels = {
    pending: 'Klaim hadiah sedang menunggu verifikasi admin.',
    approved: 'Klaim disetujui. Admin akan mengirim hadiah.',
    delivered: 'Hadiah sudah ditandai terkirim.',
    rejected: 'Klaim hadiah ditolak.',
    cancelled: 'Klaim sebelumnya dibatalkan karena match atau pengumuman berubah. Kamu dapat mengajukan ulang.'
  };
  panel.hidden = data.status !== 'matched' || data.announced !== true;
  status.textContent = claim ? (labels[claim.status] || 'Status klaim hadiah tersedia.') :
    (items.length ? 'Belum ada klaim hadiah.' : 'Saat ini belum ada hadiah dengan stok tersedia.');
  const options = items.map((item) => {
    const option = document.createElement('option');
    option.value = String(item.id || '');
    option.textContent = `${String(item.name || 'Hadiah')} (${Number(item.stock || 0)} tersedia)`;
    return option;
  });
  if (!options.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Belum ada hadiah tersedia';
    options.push(option);
  }
  select.replaceChildren(...options);
  if (items.some((item) => String(item.id) === previousValue)) select.value = previousValue;
  form.hidden = Boolean(claim && claim.status !== 'cancelled') || !items.length;
  select.disabled = !items.length;
}

async function submitAnnouncementConsent(agree, button) {
  setButtonLoading(button, true, agree ? 'Menyimpan persetujuan...' : 'Membatalkan...');
  setPageMessage('');
  try {
    const data = await callBalikanApi('balikan-announce', { body: { agree } });
    renderStatus(data);
    if (!agree) {
      setPageMessage('Persetujuan dibatalkan dan pengumuman dicabut.');
    } else if (data.announced) {
      setPageMessage('Pengumuman balikan tampil di kedua halaman.');
    } else {
      setPageMessage('Persetujuan tersimpan. Menunggu persetujuan dia.');
    }
  } catch (error) {
    setPageMessage(error.message, true);
  } finally {
    setButtonLoading(button, false);
  }
}

async function refreshStatus() {
  const statusDetail = document.getElementById('status-detail');
  setStatusLine('Memuat status…');
  statusDetail.textContent = '';
  try {
    const data = await callBalikanApi('balikan-status', { method: 'GET' });
    renderStatus(data);
    return data;
  } catch (error) {
    setStatusLine('Status belum dapat dimuat');
    statusDetail.textContent = error.message;
    statusDetail.classList.add('error-text');
    throw error;
  }
}
function syncNotifyEx() {
  const check = document.getElementById('notify-ex');
  const field = document.getElementById('target-email-field');
  const input = document.getElementById('target-email');
  if (!check || !field || !input) return;
  field.hidden = !check.checked;
  input.required = check.checked;
  if (!check.checked) input.value = '';
}
function captureRegistrationDraft() {
  return {
    name: document.getElementById('profile-name').value.trim(),
    ownPhone: document.getElementById('own-phone').value.trim(),
    targetPhone: document.getElementById('target-phone').value.trim(),
    notifyEx: document.getElementById('notify-ex').checked,
    targetEmail: document.getElementById('target-email').value.trim().toLowerCase(),
    adultConfirmed: document.getElementById('adult-confirmed').checked,
    consent: document.getElementById('consent').checked
  };
}

async function submitProfileRegistration(draft) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sesi tidak ditemukan. Silakan masuk kembali.');
  const data = await callBalikanApi('balikan-register', {
    body: {
      name: draft.name,
      ownPhone: draft.ownPhone,
      targetPhone: draft.targetPhone,
      notifyEx: draft.notifyEx === true,
      targetEmail: draft.notifyEx === true ? draft.targetEmail : '',
      adultConfirmed: draft.adultConfirmed,
      consent: draft.consent
    }
  });
  document.getElementById('profile-form').reset();
  syncNotifyEx();
  if (user.email) document.getElementById('profile-email').value = user.email;
  renderStatus(data);

  let message = data.status === 'matched'
    ? 'Kalian cocok. Nama dan nomor WhatsApp tersedia di dashboard.'
    : 'Profil aktif. Jika ada kecocokan, nama dan nomor WhatsApp akan langsung dibuka kepada kalian berdua.';
  if (data.exEmailStatus === 'sent') {
    message += ' Email undangan berisi link halamanmu sudah dikirim ke mantan.';
  } else if (data.exEmailStatus === 'skipped') {
    message += ' Email undangan tidak dikirim karena alamat itu sudah menerima undangan dalam 30 hari terakhir.';
  } else if (data.exEmailStatus === 'failed') {
    message += ' Email undangan gagal terkirim, tetapi pendaftaranmu tetap aktif.';
  }
  setPageMessage(message);
}

function bindDashboard() {
    document.getElementById('refresh-button').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Memuat...');
    setPageMessage('');
    try {
      await refreshStatus();
      setPageMessage('Status berhasil diperbarui.');
    } catch {
      setPageMessage('Gagal memperbarui status. Periksa koneksi lalu coba lagi.', true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('logout-button').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Keluar...');
    try {
      await signOut(auth);
            await showPopup('Kamu berhasil keluar.', 'success', { autoClose: 1500 });
      location.replace('masuk.html');
    } catch {
      setButtonLoading(button, false);
      setPageMessage('Gagal keluar. Coba lagi.', true);
    }
  });

  document.getElementById('profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('register-button');
    setButtonLoading(button, true, 'Menyimpan...');
    setPageMessage('');
    try {
      const draft = captureRegistrationDraft();
      if (!draft.adultConfirmed || !draft.consent) {
        throw new Error('Centang persetujuan usia 18+ dan persetujuan privasi terlebih dahulu.');
      }
      if (draft.notifyEx && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(draft.targetEmail)) {
        throw new Error('Isi email mantan dengan format yang valid, atau hilangkan centang email.');
      }
      await submitProfileRegistration(draft);
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('change-target-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = document.getElementById('change-target-button');
    const targetPhone = String(new FormData(form).get('targetPhone') || '').trim();
    setButtonLoading(button, true, 'Menyimpan...');
    setPageMessage('');
    try {
      const data = await callBalikanApi('balikan-change-target', { body: { targetPhone } });
      form.reset();
      renderStatus(data);
      setPageMessage('Nomor target diperbarui.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('withdraw-button').addEventListener('click', async (event) => {
    if (!window.confirm('Hapus profil Balikan Mantan dan tutup kecocokan terkait? Akun Gamon Space tidak akan dihapus.')) return;
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Menghapus profil...');
    setPageMessage('');
    try {
      await callBalikanApi('balikan-withdraw');
      document.getElementById('profile-form').reset();
      await refreshStatus();
      setPageMessage('Profil Balikan Mantan telah dihapus.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('page-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = document.getElementById('page-save-button');
    setButtonLoading(button, true, 'Menyimpan...');
    setPageMessage('');
    try {
      const data = await callBalikanApi('balikan-page-update', {
        body: {
          displayName: document.getElementById('page-display-name').value,
          message: document.getElementById('page-note').value,
          active: document.getElementById('page-active').checked
        }
      });
      renderStatus(data);
      setPageMessage('Halaman balikan berhasil disimpan.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('page-copy-button').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Menyalin...');
    try {
      await copyPageLink();
      setPageMessage('Link halaman berhasil disalin.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

    document.getElementById('page-share-button').addEventListener('click', async () => {
    const url = currentPageUrl();
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: document.getElementById('page-panel').dataset.announced === 'true'
            ? 'Kami balikan'
            : 'Halaman balikan',
          text: pageShareText(),
          url
        });
        setPageMessage('Halaman berhasil dibagikan.');
        return;
      }
      await copyPageLink();
      setPageMessage('Link halaman berhasil disalin untuk dibagikan.');
    } catch (error) {
      if (error.name === 'AbortError') return;
      setPageMessage(error.message || 'Halaman tidak dapat dibagikan.', true);
    }
  });

    document.getElementById('page-whatsapp-button').addEventListener('click', () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(pageShareText())}`, '_blank', 'noopener,noreferrer');
    showPopup('Membuka WhatsApp. Pilih kontak lalu kirim pesannya.', 'info');
  });

  document.getElementById('page-story-button').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Membuat gambar...');
    try {
      await downloadStoryImage();
      setPageMessage('Gambar Story berhasil diunduh.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('page-reset-button').addEventListener('click', async (event) => {
    if (!window.confirm('Ganti link halaman? Link lama akan langsung tidak bisa dibuka.')) return;
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Mengganti link...');
    setPageMessage('');
    try {
      const data = await callBalikanApi('balikan-page-reset');
      renderStatus(data);
      setPageMessage('Link halaman berhasil diganti. Link lama sudah tidak aktif.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  document.getElementById('announce-yes-button').addEventListener('click', (event) => {
    submitAnnouncementConsent(true, event.currentTarget);
  });

  document.getElementById('announce-cancel-button').addEventListener('click', (event) => {
    submitAnnouncementConsent(false, event.currentTarget);
  });

  document.getElementById('reward-claim-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = document.getElementById('reward-claim-button');
    setButtonLoading(button, true, 'Mengajukan klaim...');
    setPageMessage('');
    try {
      const data = await callBalikanApi('balikan-reward-claim', {
        body: {
          rewardId: document.getElementById('reward-select').value,
          contactName: document.getElementById('reward-contact-name').value.trim(),
          contactPhone: document.getElementById('reward-contact-phone').value.trim(),
          consent: document.getElementById('reward-consent').checked
        }
      });
      renderStatus(data);
      setPageMessage('Klaim hadiah berhasil diajukan dan menunggu verifikasi admin.');
    } catch (error) {
      setPageMessage(error.message, true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  ['page-display-name', 'page-note', 'page-active'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updatePagePreview);
    document.getElementById(id).addEventListener('change', updatePagePreview);
  });

  bindChat();
  document.getElementById('notify-ex').addEventListener('change', syncNotifyEx);
  syncNotifyEx();

  refreshStatus().catch(() => {
    setPageMessage('Gagal memuat status. Periksa koneksi lalu coba lagi.', true);
  });
}

function bindPublicPage() {
  let started = false;
  onAuthStateChanged(auth, async (user) => {
    if (started) return;
    started = true;
    if (user) {
      document.querySelectorAll('#public-unavailable > a, #public-content .public-secondary').forEach((link) => {
        link.href = '/user/balikan/dashboard.html';
        link.textContent = 'Buka dashboard';
      });
    }
    const match = location.pathname.match(/^\/b\/([^/]+)\/?$/);
    const unavailable = document.getElementById('public-unavailable');
    const content = document.getElementById('public-content');
    try {
      const slug = match ? decodeURIComponent(match[1]) : '';
      const data = await fetchPublicPage(slug);
      if (data.state === 'inactive') {
        unavailable.hidden = false;
        return;
      }
      const together = data.state === 'together';
      if (
        (together && (!Array.isArray(data.displayNames) || data.displayNames.length !== 2)) ||
        (!together && data.state !== 'open')
      ) {
        unavailable.hidden = false;
        return;
      }
      const heading = together
        ? `${data.displayNames[0]} & ${data.displayNames[1]} memutuskan balikan`
        : `${data.displayName} membuka kesempatan buat balikan`;
      document.getElementById('public-title').textContent = heading;
      document.getElementById('public-open-badge').hidden = together;
      document.getElementById('public-together-badge').hidden = !together;
      document.getElementById('public-hearts').hidden = !together;
      document.getElementById('public-open-content').hidden = together;
      const message = document.getElementById('public-message');
      message.textContent = together ? '' : data.message || '';
      message.hidden = together || !data.message;
      const announcementDate = document.getElementById('public-announced-date');
      if (together) {
        const date = new Date(Number(data.announcedAt));
        announcementDate.textContent = `Diumumkan ${new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(date)}`;
      }
      announcementDate.hidden = !together;
      document.title = `${heading} | Balikan Mantan`;
      content.hidden = false;
    } catch {
      unavailable.hidden = false;
      showPopup('Halaman belum dapat dimuat. Periksa koneksi lalu coba lagi.', 'error');
    }
  });
}

if (page === 'login' || page === 'register') {
  bindAuthPage();
}

if (page === 'dashboard') {
  let started = false;
  onAuthStateChanged(auth, async (user) => {
    if (started) return;
    if (!user) {
      location.replace('masuk.html');
      return;
    }

    started = true;
    try {
      await reload(user);
      if (!user.emailVerified) {
        await signOut(auth);
        location.replace('masuk.html?verify=1');
        return;
      }
      if (user.email) document.getElementById('profile-email').value = user.email;
      bindDashboard();
    } catch (error) {
      setPageMessage(authErrorMessage(error), true);
      started = false;
    }
  });
}

if (page === 'public') {
  bindPublicPage();
}
