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

function setMessage(element, message, isError = false) {
  element.textContent = message || '';
  element.hidden = !message;
  element.classList.toggle('is-error', isError);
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
  const setAuthBusy = (busy, label) => {
    setButtonLoading(button, busy, label);
    setButtonLoading(googleButton, busy, label);
  };

  if (page === 'login' && new URLSearchParams(location.search).get('verify') === '1') {
    setMessage(message, 'Email akun ini belum terverifikasi. Masuk untuk mengirim ulang tautan verifikasi.', true);
  }

  onAuthStateChanged(auth, (user) => {
    if (user?.emailVerified) location.replace('dashboard.html');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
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
      location.replace('dashboard.html');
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
      location.replace('dashboard.html');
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

async function callBalikanApi(action, { method = 'POST', body } = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sesi tidak ditemukan. Silakan masuk kembali.');

  const headers = { Authorization: `Bearer ${await user.getIdToken()}` };
  const options = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`/api/admin/${encodeURIComponent(action)}`, options);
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

function renderStatus(data) {
  const statusDetail = document.getElementById('status-detail');
  const pending = data.legacyPending === true;
  const hasProfile = data.hasProfile === true;
  const matched = data.status === 'matched';
  const currentUser = auth.currentUser;

  statusDetail.classList.remove('error-text');
  document.getElementById('match-panel').classList.toggle('is-matched', matched);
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

function captureRegistrationDraft() {
  return {
    name: document.getElementById('profile-name').value.trim(),
    ownPhone: document.getElementById('own-phone').value.trim(),
    targetPhone: document.getElementById('target-phone').value.trim(),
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
      adultConfirmed: draft.adultConfirmed,
      consent: draft.consent
    }
  });
  document.getElementById('profile-form').reset();
  if (user.email) document.getElementById('profile-email').value = user.email;
  renderStatus(data);
  setPageMessage(data.status === 'matched'
    ? 'Kalian cocok. Nama dan nomor WhatsApp tersedia di dashboard.'
    : 'Profil aktif. Jika ada kecocokan, nama dan nomor WhatsApp akan langsung dibuka kepada kalian berdua.');
}

function bindDashboard() {
  document.getElementById('refresh-button').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true, 'Memuat...');
    setPageMessage('');
    try {
      await refreshStatus();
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

  refreshStatus().catch(() => {
    setPageMessage('Gagal memuat status. Periksa koneksi lalu coba lagi.', true);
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
