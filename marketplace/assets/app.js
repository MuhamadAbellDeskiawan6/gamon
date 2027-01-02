import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { initializeFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, orderBy, limit, onSnapshot, updateDoc, writeBatch, increment, deleteField, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';


const firebaseConfig = {
  apiKey: 'AIzaSyC247K8yyL67aWV95KNQy8CkMZsjgGCudQ',
  authDomain: 'gamon-tawing.firebaseapp.com',
  projectId: 'gamon-tawing',
  storageBucket: 'gamon-tawing.firebasestorage.app',
  messagingSenderId: '370162915989',
  appId: '1:370162915989:web:76779062da83aa0c5c999c',
  measurementId: 'G-DDRQKDZXV7'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const ADMIN_ACCOUNT_EMAIL = 'muhamadabelldeskiawan@gmail.com';

const STORAGE_KEYS = {
  USERS: 'gamon_marketplace_users',
  PRODUCTS: 'gamon_marketplace_products',
  USER: 'gamon_marketplace_current_user',
  LOGIN_ATTEMPTS: 'gamon_marketplace_login_attempts'
};

const productSeed = [];

const demoUsers = [];

/* =========================================================================
 * WILAYAH LAYANAN: KALIMANTAN SELATAN
 * Struktur: Kota/Kabupaten -> Kecamatan -> [Kelurahan/Desa]
 * Array kosong [] = daftar desa belum diisi, user akan mengetik manual.
 * Untuk menambah desa, cukup isi array kecamatan yang bersangkutan.
 * ========================================================================= */
const KALSEL_PROVINCE = 'Kalimantan Selatan';
const VILLAGE_MANUAL_VALUE = '__manual__';

// Saklar fitur "Mantan x Lapar Chicken".
// false = disembunyikan dari semua tampilan user (kode, admin, dan API tetap ada).
// Ubah ke true jika kerja sama dengan Lapar Chicken sudah resmi.
const LC_FEATURE_ENABLED = false;

const KALSEL_REGIONS = {
  'Kota Banjarmasin': {
    'Banjarmasin Selatan': ['Basirih Selatan', 'Kelayan Barat', 'Kelayan Dalam', 'Kelayan Selatan', 'Kelayan Tengah', 'Kelayan Timur', 'Mantuil', 'Murung Raya', 'Pekauman', 'Pemurus Baru', 'Pemurus Dalam', 'Pemurus Luar'],
    'Banjarmasin Timur': ['Banua Anyar', 'Karang Mekar', 'Kebun Bunga', 'Kuripan', 'Pekapuran Raya', 'Pengambangan', 'Sungai Bilu', 'Sungai Lulut', 'Tanjung Pagar'],
    'Banjarmasin Barat': ['Basirih', 'Belitung Darat', 'Belitung Utara', 'Kuin Cerucuk', 'Kuin Selatan', 'Pelambuan', 'Telaga Biru', 'Teluk Tiram'],
    'Banjarmasin Tengah': ['Antasan Besar', 'Gadang', 'Kertak Baru Ilir', 'Kertak Baru Ulu', 'Mawar', 'Melayu', 'Pasar Lama', 'Pekapuran Laut', 'Seberang Mesjid', 'Sungai Baru', 'Teluk Dalam'],
    'Banjarmasin Utara': ['Alalak Selatan', 'Alalak Tengah', 'Alalak Utara', 'Antasan Kecil Timur', 'Kuin Utara', 'Pangeran', 'Sungai Andai', 'Sungai Jingah', 'Sungai Miai', 'Surgi Mufti']
  },
  'Kota Banjarbaru': {
    'Banjarbaru Selatan': [],
    'Banjarbaru Utara': [],
    'Cempaka': [],
    'Landasan Ulin': [],
    'Liang Anggang': []
  },
  'Kabupaten Banjar': {
    'Aluh-Aluh': [], 'Aranio': [], 'Astambul': [], 'Beruntung Baru': [], 'Cintapuri Darussalam': [],
    'Gambut': [], 'Karang Intan': [], 'Kertak Hanyar': [], 'Martapura': [], 'Martapura Barat': [],
    'Martapura Timur': [], 'Mataraman': [], 'Paramasan': [], 'Pengaron': [], 'Sambung Makmur': [],
    'Simpang Empat': [], 'Sungai Pinang': [], 'Sungai Tabuk': [], 'Tatah Makmur': [], 'Telaga Bauntung': []
  },
  'Kabupaten Barito Kuala': {
    'Alalak': [], 'Anjir Muara': [], 'Anjir Pasar': [], 'Bakumpai': [], 'Barambai': [], 'Belawang': [],
    'Cerbon': [], 'Jejangkit': [], 'Kuripan': [], 'Mandastana': [], 'Marabahan': [], 'Mekarsari': [],
    'Rantau Badauh': [], 'Tabukan': [], 'Tamban': [], 'Tabunganen': [], 'Wanaraya': []
  },
  'Kabupaten Tanah Laut': {
    'Bajuin': [], 'Bati-Bati': [], 'Batu Ampar': [], 'Bumi Makmur': [], 'Jorong': [], 'Kintap': [],
    'Kurau': [], 'Panyipatan': [], 'Pelaihari': [], 'Takisung': [], 'Tambang Ulang': []
  },
  'Kabupaten Tapin': {
    'Bakarangan': [], 'Binuang': [], 'Bungur': [], 'Candi Laras Selatan': [], 'Candi Laras Utara': [],
    'Hatungun': [], 'Lokpaikat': [], 'Piani': [], 'Salam Babaris': [], 'Tapin Selatan': [],
    'Tapin Tengah': [], 'Tapin Utara': []
  },
  'Kabupaten Hulu Sungai Selatan': {
    'Angkinang': [], 'Daha Barat': [], 'Daha Selatan': [], 'Daha Utara': [], 'Kalumpang': [],
    'Kandangan': [], 'Loksado': [], 'Padang Batung': [], 'Simpur': [], 'Sungai Raya': [], 'Telaga Langsat': []
  },
  'Kabupaten Hulu Sungai Tengah': {
    'Barabai': [], 'Batang Alai Selatan': [], 'Batang Alai Timur': [], 'Batang Alai Utara': [],
    'Batu Benawa': [], 'Hantakan': [], 'Haruyan': [], 'Labuan Amas Selatan': [], 'Labuan Amas Utara': [],
    'Limpasu': [], 'Pandawan': []
  },
  'Kabupaten Hulu Sungai Utara': {
    'Amuntai Selatan': [], 'Amuntai Tengah': [], 'Amuntai Utara': [], 'Babirik': [], 'Banjang': [],
    'Danau Panggang': [], 'Haur Gading': [], 'Paminggir': [], 'Sungai Pandan': [], 'Sungai Tabukan': []
  },
  'Kabupaten Tabalong': {
    'Banua Lawas': [], 'Bintang Ara': [], 'Haruai': [], 'Jaro': [], 'Kelua': [], 'Muara Harus': [],
    'Muara Uya': [], 'Murung Pudak': [], 'Pugaan': [], 'Tanjung': [], 'Tanta': [], 'Upau': []
  },
  'Kabupaten Tanah Bumbu': {
    'Angsana': [], 'Batulicin': [], 'Karang Bintang': [], 'Kuranji': [], 'Kusan Hilir': [], 'Kusan Hulu': [],
    'Mantewe': [], 'Satui': [], 'Simpang Empat': [], 'Sungai Loban': [], 'Teluk Kepayang': []
  },
  'Kabupaten Balangan': {
    'Awayan': [], 'Batumandi': [], 'Halong': [], 'Juai': [], 'Lampihong': [], 'Paringin': [],
    'Paringin Selatan': [], 'Tebing Tinggi': []
  },
  'Kabupaten Kotabaru': {
    'Hampang': [], 'Kelumpang Barat': [], 'Kelumpang Hilir': [], 'Kelumpang Hulu': [], 'Kelumpang Selatan': [],
    'Kelumpang Tengah': [], 'Kelumpang Utara': [], 'Pamukan Barat': [], 'Pamukan Selatan': [], 'Pamukan Utara': [],
    'Pulau Laut Barat': [], 'Pulau Laut Kepulauan': [], 'Pulau Laut Selatan': [], 'Pulau Laut Tanjung Selayar': [],
    'Pulau Laut Tengah': [], 'Pulau Laut Timur': [], 'Pulau Laut Utara': [], 'Pulau Sebuku': [],
    'Pulau Sembilan': [], 'Sampanahan': [], 'Sungai Durian': []
  }
};

function fillSelectOptions(select, items, placeholder, selectedValue = '') {
  if (!select) return;
  select.innerHTML = '';
  const first = document.createElement('option');
  first.value = '';
  first.textContent = placeholder;
  select.appendChild(first);
  items.forEach((item) => {
    const option = document.createElement('option');
    option.value = item.value;
    option.textContent = item.label;
    select.appendChild(option);
  });
  select.value = items.some((item) => item.value === selectedValue) ? selectedValue : '';
}

// Menghubungkan dropdown Kota -> Kecamatan -> Kelurahan/Desa di dalam form.
// Mengembalikan { getValues, isComplete } atau null jika elemen tidak ada.
function bindKalselAddressSelects(form, saved = {}, onChange = () => {}) {
  const citySelect = form.querySelector('[name="shippingCity"]');
  const districtSelect = form.querySelector('[name="shippingDistrict"]');
  const villageSelect = form.querySelector('[name="shippingVillage"]');
  const villageManual = form.querySelector('[name="shippingVillageManual"]');
  if (!citySelect || !districtSelect || !villageSelect) return null;

  const toItems = (names) => names.map((name) => ({ value: name, label: name }));

  const renderDistricts = (city, selectedDistrict = '') => {
    const districts = Object.keys(KALSEL_REGIONS[city] || {});
    fillSelectOptions(districtSelect, toItems(districts), 'Pilih kecamatan', selectedDistrict);
    districtSelect.disabled = !districts.length;
  };

  const renderVillages = (city, district, selectedVillage = '') => {
    const known = district && KALSEL_REGIONS[city] ? (KALSEL_REGIONS[city][district] || []) : [];

    if (!district) {
      fillSelectOptions(villageSelect, [], 'Pilih kelurahan/desa');
      villageSelect.disabled = true;
      if (villageManual) { villageManual.hidden = true; villageManual.value = ''; }
      return;
    }

    const items = [...toItems(known), { value: VILLAGE_MANUAL_VALUE, label: 'Lainnya (ketik manual)' }];
    let selected = '';
    let manualText = '';
    if (selectedVillage) {
      if (known.includes(selectedVillage)) selected = selectedVillage;
      else { selected = VILLAGE_MANUAL_VALUE; manualText = selectedVillage; }
    } else if (!known.length) {
      selected = VILLAGE_MANUAL_VALUE; // desa belum terdata: langsung tampilkan kolom ketik manual
    }

    fillSelectOptions(villageSelect, items, 'Pilih kelurahan/desa', selected);
    villageSelect.disabled = false;
    if (villageManual) {
      villageManual.hidden = selected !== VILLAGE_MANUAL_VALUE;
      villageManual.value = manualText;
    }
  };

  const getValues = () => {
    const manual = villageSelect.value === VILLAGE_MANUAL_VALUE;
    return {
      province: KALSEL_PROVINCE,
      city: citySelect.value,
      district: districtSelect.value,
      village: manual ? String(villageManual?.value || '').trim() : villageSelect.value
    };
  };

  const isComplete = () => {
    const values = getValues();
    return Boolean(values.city && values.district && values.village);
  };

  fillSelectOptions(citySelect, toItems(Object.keys(KALSEL_REGIONS)), 'Pilih kota/kabupaten', saved.city || '');
  renderDistricts(citySelect.value, saved.district || '');
  renderVillages(citySelect.value, districtSelect.value, saved.village || '');

  citySelect.addEventListener('change', () => {
    renderDistricts(citySelect.value);
    renderVillages(citySelect.value, '');
    onChange();
  });
  districtSelect.addEventListener('change', () => {
    renderVillages(citySelect.value, districtSelect.value);
    onChange();
  });
  villageSelect.addEventListener('change', () => {
    if (villageManual) {
      villageManual.hidden = villageSelect.value !== VILLAGE_MANUAL_VALUE;
      if (villageManual.hidden) villageManual.value = '';
    }
    onChange();
  });
  villageManual?.addEventListener('input', onChange);

  return { getValues, isComplete };
}

const moneyFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
});

function formatRupiahInputValue(value) {
  if (value === null || value === undefined || value === '') return '';

  const digits = String(value).replace(/\D/g, '');
  if (!digits) return '';

  return `Rp ${Number(digits).toLocaleString('id-ID')}`;
}

function bindPriceFieldFormatting(form) {
  if (!form) return;

  const priceInput = form.querySelector('[name="price"]');
  if (!priceInput) return;

  const applyFormat = () => {
    const rawDigits = String(priceInput.value ?? '').replace(/\D/g, '');
    if (!rawDigits) {
      priceInput.value = '';
      return;
    }

    priceInput.value = `Rp ${Number(rawDigits).toLocaleString('id-ID')}`;
  };

  priceInput.addEventListener('input', applyFormat);
  priceInput.addEventListener('blur', applyFormat);
}

const BASE_DOCUMENT_TITLE = document.title;

const FILE_UPLOAD_TIMEOUT_MS = 120000;

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function setButtonLoading(button, isLoading, loadingText = 'Menyimpan...') {
  if (!button) return;

  if (isLoading) {
    button.disabled = true;
    button.dataset.originalText = button.textContent || '';
    button.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>${loadingText}</span>`;
    return;
  }

  button.disabled = false;
  const originalText = button.dataset.originalText || 'Publish iklan';
  button.textContent = originalText;
  delete button.dataset.originalText;
}

function showPopup(message, title = 'Info', tone = 'info') {
    if (isAdopsiPage()) {
    if (tone === 'success' && String(message).length <= 90) { showToast(message, 'success'); return; }
    uiAlert({ title, message, tone: tone === 'error' ? 'danger' : tone });
    return;
  }
  let overlay = document.querySelector('[data-popup-overlay]');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.setAttribute('data-popup-overlay', '');
    overlay.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-icon" data-popup-icon><span class="material-symbols-outlined">info</span></div>
        <h3 data-popup-title></h3>
        <p data-popup-message></p>
        <div class="modal-actions">
          <button class="btn btn-primary" type="button" data-popup-close>Oke</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  const titleEl = overlay.querySelector('[data-popup-title]');
  const messageEl = overlay.querySelector('[data-popup-message]');
  const card = overlay.querySelector('.modal-card');
  const iconEl = overlay.querySelector('[data-popup-icon]');
  const closeBtn = overlay.querySelector('[data-popup-close]');

  if (titleEl) titleEl.textContent = title;
  if (messageEl) messageEl.textContent = message;

  card.dataset.tone = tone;
  if (iconEl) {
    const iconMap = { error: 'error', success: 'check_circle', warning: 'warning' };
    iconEl.innerHTML = `<span class="material-symbols-outlined">${iconMap[tone] || 'info'}</span>`;
  }

  const close = () => {
    overlay.classList.remove('show');
  };

  closeBtn.onclick = close;
  overlay.onclick = (event) => {
    if (event.target === overlay) close();
  };

  overlay.classList.add('show');
  showToast(message, tone);
}

function showConfirm({
  message = 'Apakah Anda yakin?',
  title = 'Konfirmasi',
  confirmText = 'Ya, lanjutkan',
  cancelText = 'Batal',
  tone = 'warning',
  onConfirm,
  onCancel
} = {}) {
    if (isAdopsiPage()) {
    uiConfirm({
      title, message, confirmText, cancelText,
      tone: tone === 'error' ? 'danger' : tone === 'warning' ? 'warning' : 'info'
    }).then((ok) => (ok ? onConfirm?.() : onCancel?.()));
    return;
  }
  const existing = document.querySelector('[data-confirm-overlay]');
  let overlay = existing;

  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'modal-backdrop';
    overlay.setAttribute('data-confirm-overlay', '');
    overlay.innerHTML = `
      <div class="modal-card modal-card-confirm" role="dialog" aria-modal="true">
        <div class="modal-icon" data-confirm-icon><span class="material-symbols-outlined">warning</span></div>
        <h3 data-confirm-title></h3>
        <p data-confirm-message></p>
        <div class="modal-actions modal-actions-split">
          <button class="btn btn-secondary" type="button" data-confirm-cancel></button>
          <button class="btn btn-danger" type="button" data-confirm-ok></button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  const titleEl = overlay.querySelector('[data-confirm-title]');
  const messageEl = overlay.querySelector('[data-confirm-message]');
  const cancelBtn = overlay.querySelector('[data-confirm-cancel]');
  const confirmBtn = overlay.querySelector('[data-confirm-ok]');
  const card = overlay.querySelector('.modal-card');
  const iconEl = overlay.querySelector('[data-confirm-icon]');

  if (titleEl) titleEl.textContent = title;
  if (messageEl) messageEl.textContent = message;
  if (cancelBtn) cancelBtn.textContent = cancelText;
  if (confirmBtn) confirmBtn.textContent = confirmText;

  card.dataset.tone = tone;
  if (iconEl) {
    const iconMap = {
      error: 'delete',
      success: 'check_circle',
      warning: 'warning'
    };
    const iconName = iconMap[tone] || 'warning';
    iconEl.innerHTML = `<span class="material-symbols-outlined">${iconName}</span>`;
  }

  const close = () => {
    overlay.classList.remove('show');
  };

  cancelBtn.onclick = () => {
    close();
    onCancel?.();
  };

  confirmBtn.onclick = () => {
    close();
    onConfirm?.();
  };

  overlay.onclick = (event) => {
    if (event.target === overlay) {
      close();
      onCancel?.();
    }
  };

  overlay.classList.add('show');
}

function showToast(message, tone = 'info') {
  if (!document.body) return;

  let stack = document.querySelector('[data-toast-stack]');
  if (!stack) {
    stack = document.createElement('div');
    stack.setAttribute('data-toast-stack', '');
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${tone}`;
  toast.textContent = message;
  stack.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('show');
  }, 10);

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

/* =========================================================================
 * UI DIALOG KUSTOM (pengganti window.confirm / prompt / alert)
 *   uiConfirm({...})  -> true / false
 *   uiPrompt({...})   -> string / null
 *   uiForm({fields})  -> { nama: nilai } / null
 *   uiAlert({...})    -> Promise
 * ========================================================================= */
function isAdopsiPage() {
  return String(document.body?.dataset.page || '').startsWith('adopsi-');
}

function ensureUiDialogStyles() {
  if (document.getElementById('ui-dialog-styles')) return;
  const style = document.createElement('style');
  style.id = 'ui-dialog-styles';
  style.textContent = `
    body.uid-lock{overflow:hidden}
    .uid-overlay{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:16px;background:rgba(11,35,66,.55);opacity:0;transition:opacity .18s}
    .uid-overlay.is-open{opacity:1}
    .uid-dialog{width:min(440px,100%);max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;padding:22px;background:var(--white,#fff);color:var(--ink,#0b2342);border:2px solid var(--ink,#0b2342);border-radius:20px;box-shadow:6px 6px 0 var(--ink,#0b2342);transform:translateY(14px) scale(.98);transition:transform .18s;outline:none}
    .uid-overlay.is-open .uid-dialog{transform:none}
    .uid-icon{display:grid;place-items:center;width:48px;height:48px;margin-bottom:12px;border:2px solid var(--ink,#0b2342);border-radius:14px;background:var(--sky,#d4e9f5)}
    .uid-dialog[data-tone="danger"] .uid-icon{background:#ffd3da}
    .uid-dialog[data-tone="success"] .uid-icon{background:#bfe8c7}
    .uid-dialog[data-tone="warning"] .uid-icon{background:var(--sun,#ffd84d)}
    .uid-title{margin:0 0 6px;font-size:1.15rem;line-height:1.3}
    .uid-msg{margin:0;color:var(--mute,#47607c);line-height:1.5;white-space:pre-line;overflow-wrap:anywhere}
    .uid-form{margin:0}
    .uid-field{display:grid;gap:6px;margin-top:14px;font-weight:700}
    .uid-field input,.uid-field textarea{width:100%;box-sizing:border-box;padding:10px 12px;border:2px solid var(--ink,#0b2342);border-radius:12px;background:#fff;color:inherit;font:inherit;font-weight:400}
    .uid-field textarea{min-height:90px;resize:vertical}
    .uid-field small{font-weight:400;color:var(--mute,#47607c)}
    .uid-error{min-height:1.2em;margin:8px 0 0;color:#c62839;font-size:.86rem}
    .uid-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin-top:14px}
    .uid-btn{min-height:44px;padding:10px 18px;border:2px solid var(--ink,#0b2342);border-radius:12px;background:#fff;color:var(--ink,#0b2342);font-family:inherit;font-weight:700;font-size:.92rem;cursor:pointer}
    .uid-btn:hover{transform:translate(-1px,-1px);box-shadow:2px 2px 0 var(--ink,#0b2342)}
    .uid-btn.primary{background:var(--ink,#0b2342);color:#fff}
    .uid-btn.danger{background:#e5384f;color:#fff}
    @media(max-width:520px){
      .uid-overlay{align-items:end;padding:0}
      .uid-dialog{width:100%;max-height:90dvh;border-radius:20px 20px 0 0;box-shadow:none;border-bottom:0}
      .uid-actions{flex-direction:column-reverse}
      .uid-btn{width:100%}
    }
    @media(prefers-reduced-motion:reduce){.uid-overlay,.uid-dialog{transition:none}}
  `;
  document.head.appendChild(style);
}

function uiLocalDateTimeValue(offsetMs = 0) {
  const d = new Date(Date.now() + offsetMs - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

function openUiDialog({ title = 'Konfirmasi', message = '', tone = 'info', icon = '', fields = [], confirmText = 'OK', cancelText = 'Batal', hideCancel = false } = {}) {
  ensureUiDialogStyles();
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const iconName = icon || ({ danger: 'warning', warning: 'warning', success: 'check_circle' }[tone] || 'info');
    const titleId = `uid-title-${Date.now()}`;
    const fieldHtml = (f, i) => {
      const attrs = [
        `id="uid-f-${i}"`, `name="${escapeHtml(f.name)}"`,
        f.placeholder ? `placeholder="${escapeHtml(f.placeholder)}"` : '',
        f.maxLength ? `maxlength="${Number(f.maxLength)}"` : '',
        f.inputMode ? `inputmode="${escapeHtml(f.inputMode)}"` : '',
        f.min ? `min="${escapeHtml(f.min)}"` : ''
      ].filter(Boolean).join(' ');
      const value = escapeHtml(f.value ?? '');
      const control = f.multiline
        ? `<textarea ${attrs} rows="3">${value}</textarea>`
        : `<input ${attrs} type="${escapeHtml(f.type || 'text')}" value="${value}" autocomplete="off">`;
      return `<label class="uid-field" for="uid-f-${i}"><span>${escapeHtml(f.label || '')}</span>${control}${f.hint ? `<small>${escapeHtml(f.hint)}</small>` : ''}</label>`;
    };

    const overlay = document.createElement('div');
    overlay.className = 'uid-overlay';
    overlay.innerHTML = `
      <div class="uid-dialog" data-tone="${escapeHtml(tone)}" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
        <div class="uid-icon"><span class="material-symbols-outlined" aria-hidden="true">${escapeHtml(iconName)}</span></div>
        <h3 class="uid-title" id="${titleId}">${escapeHtml(title)}</h3>
        ${message ? `<p class="uid-msg">${escapeHtml(message)}</p>` : ''}
        <form class="uid-form" novalidate>
          ${fields.map(fieldHtml).join('')}
          <p class="uid-error" role="alert"></p>
          <div class="uid-actions">
            ${hideCancel ? '' : `<button type="button" class="uid-btn" data-uid-cancel>${escapeHtml(cancelText)}</button>`}
            <button type="submit" class="uid-btn ${tone === 'danger' ? 'danger' : 'primary'}" data-uid-ok>${escapeHtml(confirmText)}</button>
          </div>
        </form>
      </div>`;

    const dialog = overlay.querySelector('.uid-dialog');
    const form = overlay.querySelector('form');
    const errorEl = overlay.querySelector('.uid-error');
    let done = false;

    const close = (value) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey, true);
      overlay.classList.remove('is-open');
      setTimeout(() => {
        overlay.remove();
        if (!document.querySelector('.uid-overlay')) document.body.classList.remove('uid-lock');
        if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
      }, 180);
      resolve(value);
    };

    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(null);
      } else if (event.key === 'Tab') {
        const focusable = [...dialog.querySelectorAll('button,input,textarea,select')].filter((el) => !el.disabled);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = {};
      for (const f of fields) {
        const el = form.elements[f.name];
        const v = String(el.value || '').trim();
        let msg = '';
        if (f.required && !v) msg = `${f.label || 'Kolom ini'} wajib diisi.`;
        else if (v && f.validate) msg = f.validate(v) || '';
        if (msg) { errorEl.textContent = msg; el.focus(); return; }
        values[f.name] = v;
      }
      close(values);
    });
    overlay.querySelector('[data-uid-cancel]')?.addEventListener('click', () => close(null));
    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay && !fields.length) close(null); // dialog berisi input tidak tertutup tak sengaja
    });

    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    document.body.classList.add('uid-lock');
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      const target = form.querySelector('input,textarea')
        || (tone === 'danger' ? overlay.querySelector('[data-uid-cancel]') : null)
        || overlay.querySelector('[data-uid-ok]');
      (target || dialog).focus({ preventScroll: true });
    });
  });
}

async function uiConfirm(options = {}) {
  const opts = typeof options === 'string' ? { message: options } : options;
  return (await openUiDialog({ title: 'Konfirmasi', confirmText: 'Ya, lanjutkan', ...opts, fields: [] })) !== null;
}

async function uiPrompt(options = {}) {
  const { label, placeholder, value, multiline, required = true, maxLength, type, inputMode, validate, hint, ...rest } = options;
  const result = await openUiDialog({
    title: 'Masukkan data', icon: 'edit', confirmText: 'Simpan', ...rest,
    fields: [{ name: 'value', label: label || rest.title || 'Isian', placeholder, value, multiline, required, maxLength, type, inputMode, validate, hint }]
  });
  return result ? result.value : null;
}

function uiForm(options = {}) {
  return openUiDialog({ icon: 'edit_note', confirmText: 'Simpan', ...options });
}

function uiAlert(options = {}) {
  const opts = typeof options === 'string' ? { message: options } : options;
  return openUiDialog({ title: 'Informasi', confirmText: 'Mengerti', hideCancel: true, ...opts, fields: [] });
}

function bindKineticHero() {
  const shell = document.querySelector('[data-kinetic-grid]');
  if (!shell) return;
  if (shell.dataset.bound === 'true') return;
  shell.dataset.bound = 'true';

  const canvas = shell.querySelector('canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const mouse = { x: -9999, y: -9999 };
  const targetMouse = { x: -9999, y: -9999 };
  const ripples = [];

  const lerp = (a, b, t) => a + (b - a) * t;
  const cellSize = 55;
  const influenceRadius = 260;
  const maxWarp = 24;
  const dotSpacing = 28;
  const lerpSpeed = 0.08;
  const lineBase = { r: 255, g: 255, b: 255, a: 0.13 };
  const nodeBaseRadius = 1.8;
  const nodeActiveRadius = 3.2;

  const theme = {
    bg: '#171a1e',
    lineActive: { r: 255, g: 255, b: 255, a: 0.9 },
    nodeActive: { r: 255, g: 122, b: 162, a: 1 },
    glow: '255,122,162',
    ripple: '255,122,162'
  };

  const lerpColor = (base, active, t) => {
    const r = Math.round(lerp(base.r, active.r, t));
    const g = Math.round(lerp(base.g, active.g, t));
    const b = Math.round(lerp(base.b, active.b, t));
    const a = lerp(base.a, active.a, t);
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  };

  const getWarpedPoint = (gx, gy, col, row, cols, rows) => {
    const edgeMargin = 1.5;
    const colPin = Math.min(col / edgeMargin, (cols - 1 - col) / edgeMargin, 1);
    const rowPin = Math.min(row / edgeMargin, (rows - 1 - row) / edgeMargin, 1);
    const pinFactor = colPin * colPin * rowPin * rowPin;

    const dx = gx - mouse.x;
    const dy = gy - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const proximity = Math.max(0, 1 - dist / influenceRadius) * pinFactor;

    let rx = 0;
    let ry = 0;

    for (const ripple of ripples) {
      const rdx = gx - ripple.x;
      const rdy = gy - ripple.y;
      const rdist = Math.sqrt(rdx * rdx + rdy * rdy);
      const waveWidth = 55;
      const diff = rdist - ripple.radius;
      if (Math.abs(diff) < waveWidth) {
        const strength = (1 - Math.abs(diff) / waveWidth) * ripple.opacity * 18 * pinFactor;
        const angle = Math.atan2(rdy, rdx);
        const sign = diff < 0 ? -1 : 1;
        rx += Math.cos(angle) * strength * sign * -1;
        ry += Math.sin(angle) * strength * sign * -1;
      }
    }

    if (dist < influenceRadius && dist > 0 && pinFactor > 0) {
      const t = dist / influenceRadius;
      const eased = t < 0.01 ? 0 : (1 - t) * (1 - t) * Math.min(1, dist / 60);
      const warpAmt = eased * maxWarp * pinFactor;
      const angle = Math.atan2(dy, dx);
      return {
        x: gx - Math.cos(angle) * warpAmt + rx,
        y: gy - Math.sin(angle) * warpAmt + ry,
        proximity
      };
    }

    return { x: gx + rx, y: gy + ry, proximity };
  };

  const draw = (now) => {
    const W = canvas.width / (window.devicePixelRatio || 1);
    const H = canvas.height / (window.devicePixelRatio || 1);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = dotSpacing / 2; x < W; x += dotSpacing) {
      for (let y = dotSpacing / 2; y < H; y += dotSpacing) {
        ctx.beginPath();
        ctx.arc(x, y, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      const age = (now - r.born) / 1000;
      r.radius = Math.max(0, age * 400);
      r.opacity = Math.max(0, 1 - age * 1.2);
      if (r.opacity <= 0) ripples.splice(i, 1);
    }

    const cols = Math.max(2, Math.ceil(W / cellSize)) + 1;
    const rows = Math.max(2, Math.ceil(H / cellSize)) + 1;
    const cellW = W / (cols - 1);
    const cellH = H / (rows - 1);

    const pts = [];
    const prox = [];

    for (let row = 0; row < rows; row++) {
      pts[row] = [];
      prox[row] = [];
      for (let col = 0; col < cols; col++) {
        const warped = getWarpedPoint(col * cellW, row * cellH, col, row, cols, rows);
        pts[row][col] = { x: warped.x, y: warped.y };
        prox[row][col] = warped.proximity;
      }
    }

    const drawSegment = (p1, p2, pr1, pr2) => {
      const avg = (pr1 + pr2) / 2;
      const t = avg * avg * (3 - 2 * avg);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = lerpColor(lineBase, theme.lineActive, t);
      ctx.lineWidth = lerp(0.8, 1.5, t);
      ctx.stroke();
    };

    ctx.lineCap = 'butt';

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols - 1; col++) {
        drawSegment(pts[row][col], pts[row][col + 1], prox[row][col], prox[row][col + 1]);
      }
    }

    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows - 1; row++) {
        drawSegment(pts[row][col], pts[row + 1][col], prox[row][col], prox[row + 1][col]);
      }
    }

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const p = pts[row][col];
        const pr = prox[row][col];
        const t = pr * pr * (3 - 2 * pr);
        const radius = lerp(nodeBaseRadius, nodeActiveRadius, t);

        if (t > 0.3) {
          const glowRadius = radius + lerp(0, 6, (t - 0.3) / 0.7);
          const glow = ctx.createRadialGradient(p.x, p.y, radius * 0.5, p.x, p.y, glowRadius);
          glow.addColorStop(0, `rgba(${theme.glow},${(t * 0.3).toFixed(3)})`);
          glow.addColorStop(1, `rgba(${theme.glow},0)`);
          ctx.beginPath();
          ctx.arc(p.x, p.y, glowRadius, 0, Math.PI * 2);
          ctx.fillStyle = glow;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = lerpColor({ r: 255, g: 255, b: 255, a: 0.2 }, theme.nodeActive, t);
        ctx.fill();
      }
    }

    for (const ripple of ripples) {
      const safeRadius = Math.max(0, ripple.radius);
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, safeRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${theme.ripple},${(ripple.opacity * 0.28).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  };

  const animate = (now) => {
    mouse.x = lerp(mouse.x, targetMouse.x, lerpSpeed);
    mouse.y = lerp(mouse.y, targetMouse.y, lerpSpeed);
    draw(now);
    requestAnimationFrame(animate);
  };

  const resize = () => {
    const rect = shell.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  resize();
  window.addEventListener('resize', resize);

  const onMouseMove = (event) => {
    const rect = shell.getBoundingClientRect();
    targetMouse.x = event.clientX - rect.left;
    targetMouse.y = event.clientY - rect.top;
  };

  const onClick = (event) => {
    const rect = shell.getBoundingClientRect();
    ripples.push({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      radius: 0,
      opacity: 1,
      born: performance.now()
    });
  };

  shell.addEventListener('mousemove', onMouseMove);
  shell.addEventListener('click', onClick);
  requestAnimationFrame(animate);

  shell._kineticCleanup = () => {
    window.removeEventListener('resize', resize);
    shell.removeEventListener('mousemove', onMouseMove);
    shell.removeEventListener('click', onClick);
  };
}

function bindKineticHeroIfNeeded() {
  if (document.body.dataset.page !== 'home') return;
  bindKineticHero();
}

function withTimeout(promise, timeoutMs, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`${label} terlalu lama atau gagal terhubung.`)), timeoutMs);
    })
  ]);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca foto yang dipilih.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageForUpload(file, { targetWidth = 1200, targetHeight = 900, quality = 0.78 } = {}) {
  if (!file || !file.type || !file.type.startsWith('image/')) return file;

  const sourceUrl = await fileToDataUrl(file);
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memproses foto untuk upload.'));
    img.src = sourceUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const context = canvas.getContext('2d');
  if (!context) return file;

  context.fillStyle = '#fffafc';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const scale = Math.min(targetWidth / image.width, targetHeight / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const offsetX = (targetWidth - drawWidth) / 2;
  const offsetY = (targetHeight - drawHeight) / 2;

  context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);

  const targetType = file.type === 'image/png' ? 'image/jpeg' : file.type;
  const blob = await new Promise((resolve) => {
    canvas.toBlob(resolve, targetType, quality);
  });

  if (!blob) return file;

  const extension = targetType === 'image/png' ? '.png' : targetType === 'image/webp' ? '.webp' : '.jpg';
  return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}${extension}`, {
    type: targetType,
    lastModified: Date.now()
  });
}

/* =========================================================================
 * PROFILE PHOTO HANDLING
 * -------------------------------------------------------------------------
 * We are on the Firestore free (Spark) plan and are NOT using Firebase
 * Storage. The profile photo is compressed client-side and stored directly
 * as a base64 data URL inside the user's Firestore document, under a single
 * canonical field: `photoUrl`.
 *
 * Firestore caps a single document at ~1 MiB, so we:
 *   1. Reject source files above 2 MB outright (matches the UI copy).
 *   2. Compress + resize, retrying with smaller dimensions/quality until
 *      the resulting data URL comfortably fits the document.
 *   3. Only ever write ONE field (`photoUrl`) — never duplicate the same
 *      base64 blob across `photo` / `profilePhotoUrl` / `avatarUrl`, which
 *      was silently multiplying storage usage 3-4x.
 * ========================================================================= */

const PROFILE_PHOTO_MAX_SOURCE_BYTES = 2 * 1024 * 1024; // 2 MB original upload, matches UI label
const PROFILE_PHOTO_MAX_STORED_BYTES = 700 * 1024; // keep comfortably under Firestore's ~1 MiB doc limit
const PROFILE_PHOTO_COMPRESSION_STEPS = [
  { targetWidth: 800, targetHeight: 800, quality: 0.72 },
  { targetWidth: 640, targetHeight: 640, quality: 0.6 },
  { targetWidth: 480, targetHeight: 480, quality: 0.5 },
  { targetWidth: 360, targetHeight: 360, quality: 0.42 }
];

function estimateDataUrlBytes(dataUrl) {
  if (!dataUrl) return 0;
  const base64Part = String(dataUrl).split(',')[1] || '';
  // Each base64 char encodes 6 bits, so bytes ≈ chars * 0.75 (ignoring padding).
  return Math.floor(base64Part.length * 0.75);
}

async function compressProfilePhotoToDataUrl(file) {
  let lastDataUrl = '';

  for (const step of PROFILE_PHOTO_COMPRESSION_STEPS) {
    const compressedFile = await prepareImageForUpload(file, step);
    const dataUrl = await fileToDataUrl(compressedFile);
    lastDataUrl = dataUrl;

    if (estimateDataUrlBytes(dataUrl) <= PROFILE_PHOTO_MAX_STORED_BYTES) {
      return dataUrl;
    }
  }

  return lastDataUrl;
}

async function uploadProfilePhoto(file) {
  if (!file) return '';

  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).');
  }

  if (file.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) {
    throw new Error('Ukuran foto maksimal 2 MB. Silakan pilih foto yang lebih kecil.');
  }

  const dataUrl = await compressProfilePhotoToDataUrl(file);

  if (!dataUrl) {
    throw new Error('Foto profil tidak bisa diproses. Silakan coba foto lain.');
  }

  if (estimateDataUrlBytes(dataUrl) > PROFILE_PHOTO_MAX_STORED_BYTES) {
    throw new Error('Foto masih terlalu besar untuk database gratis (Firestore). Silakan pilih foto yang lebih sederhana atau resolusi lebih kecil.');
  }

  return dataUrl;
}

/* Thumbnail avatar kecil (persegi, ~128px, hanya beberapa KB).
 * Disimpan di marketplace_users.photoThumbUrl dan dipakai server untuk testimoni di beranda,
 * karena foto profil asli (hingga ~700 KB) terlalu besar untuk dikirim ke halaman publik. */
async function createAvatarThumbDataUrl(source, size = 128, quality = 0.78) {
  const sourceUrl = typeof source === 'string' ? source : await fileToDataUrl(source);
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memproses foto avatar.'));
    img.src = sourceUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return '';

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);

  // Potong tengah (cover) supaya hasilnya persegi dan tidak gepeng.
  const side = Math.min(image.width, image.height);
  const sx = (image.width - side) / 2;
  const sy = (image.height - side) / 2;
  context.drawImage(image, sx, sy, side, side, 0, 0, size, size);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return dataUrl.length <= 50000 ? dataUrl : canvas.toDataURL('image/jpeg', 0.5);
}

/* ======================= end profile photo handling ======================= */

function currentUser() {
  const user = readStorage(STORAGE_KEYS.USER, null);
  if (!user) return null;

  if (String(user.email || '').toLowerCase() === ADMIN_ACCOUNT_EMAIL) {
    clearCurrentUser();
    return null;
  }

  const expiresAt = Number(user.sessionExpiresAt || 0);
  if (expiresAt && Date.now() > expiresAt) {
    clearCurrentUser();
    if (!window.__marketplaceSessionExpiredShown) {
      window.__marketplaceSessionExpiredShown = true;
      showPopup('Sesi Anda telah berakhir. Silakan login kembali.', 'Sesi habis', 'error');
    }
    return null;
  }

  return user;
}

function clearCurrentUser() {
  localStorage.removeItem(STORAGE_KEYS.USER);
  localStorage.removeItem('gamon_marketplace_remember_me');
  window.__marketplaceSessionExpiredShown = false;
}

function setCurrentUser(user, rememberMe = true) {
  const safeUser = {
    ...user,
    sessionExpiresAt: rememberMe ? Date.now() + (1000 * 60 * 60 * 24 * 7) : Date.now() + (1000 * 60 * 60 * 2)
  };

  writeStorage(STORAGE_KEYS.USER, safeUser);
  if (rememberMe) {
    localStorage.setItem('gamon_marketplace_remember_me', '1');
  } else {
    localStorage.removeItem('gamon_marketplace_remember_me');
  }
}

async function syncCurrentUserFromFirebase(firebaseUser, rememberMe = true) {
  if (!firebaseUser) {
    clearCurrentUser();
    return;
  }

  const userDoc = await fetchUserDoc(firebaseUser.uid);
    const user = userDoc || {
    id: firebaseUser.uid,
    name: firebaseUser.displayName || 'Pengguna',
    email: firebaseUser.email,
    phone: '',
    username: 'user',
    bio: '',
    city: 'Jakarta'
  };

  setCurrentUser(user, rememberMe);
  const users = readStorage(STORAGE_KEYS.USERS, []);
  const merged = [...users.filter((item) => (item.email || '').toLowerCase() !== (user.email || '').toLowerCase()), user];
  writeStorage(STORAGE_KEYS.USERS, merged);
}

function purgeKnownDummyData() {
  Object.entries(STORAGE_KEYS).forEach(([_, key]) => {
    if (key === STORAGE_KEYS.PRODUCTS) return;
    const current = readStorage(key, null);
    if (!Array.isArray(current)) return;

    const cleaned = current.filter((item) => {
      const name = String(item?.name || '').toLowerCase();
      return !name.includes('hoodie putih premium')
        && !name.includes('jam tangan casio')
        && !name.includes('set kado anniversary')
        && !name.includes('jaket oversize');
    });

    if (cleaned.length !== current.length) {
      writeStorage(key, cleaned);
    }
  });
}

function ensureDemoData() {
  purgeKnownDummyData();

  if (!readStorage(STORAGE_KEYS.USERS, null)) writeStorage(STORAGE_KEYS.USERS, demoUsers);
  if (!readStorage(STORAGE_KEYS.PRODUCTS, null)) writeStorage(STORAGE_KEYS.PRODUCTS, productSeed);
}

function setAuthMessage(message, tone = 'info') {
  const messageBox = document.querySelector('[data-auth-message]');
  if (!messageBox) return;

  messageBox.textContent = message || '';
  messageBox.style.display = message ? 'block' : 'none';
  messageBox.classList.add('auth-message');
  messageBox.classList.toggle('is-error', tone === 'error');
  messageBox.classList.toggle('is-info', tone !== 'error');
}

function formatCurrency(value) {
  return moneyFormatter.format(Number(value || 0));
}

function formatProductPrice(product) {
  return product?.isFree === true && Number(product.price) === 0 ? 'GRATIS' : formatCurrency(product?.price);
}

function getCurrentPageIsUserArea() {
  return window.location.pathname.includes('/marketplace/');
}

function getProductDetailUrl(productId) {
  const id = encodeURIComponent(productId ?? '');
  return `product.html?id=${id}`;
}

function safeMarketplaceImageUrl(value) {
  const imageUrl = String(value || '').trim();
  return /^https:\/\//i.test(imageUrl) || /^data:image\/(?:jpeg|png|webp);base64,/i.test(imageUrl) ? imageUrl : '';
}

/* =========================================================================
 * KEMBALI KE HALAMAN SEBELUMNYA (mis. keranjang -> profil -> keranjang)
 * Hanya menerima nama file .html di folder yang sama (anti open-redirect).
 * ========================================================================= */
function getSafeReturnUrl() {
  const raw = String(new URLSearchParams(window.location.search).get('returnTo') || '').trim();
  if (!/^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(raw)) return '';
  if (raw.toLowerCase().startsWith('profil.html')) return '';
  return raw;
}

function getAppContext() {
  const page = String(document.body.dataset.page || '');
  if (page.startsWith('adopsi-')) {
    return { app: 'adopsi', brand: 'Adopsi Mantan', destination: 'dashboard.html', loginPage: 'masuk.html', registerPage: 'daftar.html' };
  }
  if (page.startsWith('rental-')) {
    return { app: 'rental', brand: 'Rental Mantan', destination: 'dashboard.html', loginPage: 'masuk.html', registerPage: 'daftar.html' };
  }
  const jasa = page.startsWith('jasa-');
  return jasa
    ? { app: 'jasa', brand: 'Jasa Mantan (Beta)', destination: 'dashboard.html', loginPage: 'masuk.html', registerPage: 'daftar.html' }
    : { app: 'marketplace', brand: 'Marketplace Mantan', destination: 'dashboard.html', loginPage: 'login.html', registerPage: 'register.html' };
}

function getSafeJasaReturnTo() {
  const raw = String(localStorage.getItem('gamon_return_to') || '').trim();
  if (/^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(raw)) return raw;
  const legacy = raw.match(/^\.\.\/jasa\/([A-Za-z0-9_-]+\.html(?:\?[A-Za-z0-9_=&%.-]*)?)$/);
  return legacy ? legacy[1] : '';
}

function getPostAuthDestination() {
  const context = getAppContext();
  const raw = String(localStorage.getItem('gamon_return_to') || '').trim();
  if (context.app === 'adopsi') {
    const returnTo = /^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(raw) ? raw : '';
    if (returnTo) {
      localStorage.removeItem('gamon_return_to');
      return returnTo;
    }
    if (/^\.\.\/adopsi\/[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(raw)) {
      const file = raw.replace(/^\.\.\/adopsi\//, '');
      localStorage.removeItem('gamon_return_to');
      return file;
    }
    if (raw) localStorage.removeItem('gamon_return_to');
    return context.destination;
  }
  if (context.app === 'jasa') {
    const returnTo = getSafeJasaReturnTo();
    if (returnTo) {
      localStorage.removeItem('gamon_return_to');
      return returnTo;
    }
    if (raw) localStorage.removeItem('gamon_return_to');
    return context.destination;
  }
  const marketplaceReturnTo = raw.match(/^\.\.\/(?:jasa|user\/jasa)\/([A-Za-z0-9_-]+\.html(?:\?[A-Za-z0-9_=&%.-]*)?)$/);
  if (marketplaceReturnTo) {
    localStorage.removeItem('gamon_return_to');
    return `../user/jasa/${marketplaceReturnTo[1]}`;
  }
  if (raw) localStorage.removeItem('gamon_return_to');
  return 'dashboard.html';
}

function getProfileUrlWithReturn(returnTo = 'keranjang.html') {
  return `profil.html?returnTo=${encodeURIComponent(returnTo)}`;
}

function getShippingAddressFromUser(user) {
  const shipping = user?.shipping || {};
  const latitudeSource = shipping.latitude ?? user?.latitude;
  const longitudeSource = shipping.longitude ?? user?.longitude;
  const latitude = Number(latitudeSource);
  const longitude = Number(longitudeSource);
  const validCoordinates = Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 &&
    latitudeSource !== '' && latitudeSource !== null && latitudeSource !== undefined &&
    longitudeSource !== '' && longitudeSource !== null && longitudeSource !== undefined;
  const address = {
    recipientName: String(shipping.recipientName || user?.name || ''),
    phone: String(shipping.phone || user?.phone || ''),
    address: String(shipping.address || user?.address || ''),
    province: KALSEL_PROVINCE,
    city: String(shipping.city || ''),
    district: String(shipping.district || ''),
    village: String(shipping.village || ''),
    postalCode: String(shipping.postalCode || ''),
    note: String(shipping.note || ''),
    latitude: validCoordinates ? latitude : null,
    longitude: validCoordinates ? longitude : null,
    mapsUrl: validCoordinates ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}` : ''
  };
  const regionValid = Boolean(KALSEL_REGIONS[address.city] && address.district.trim() && address.village.trim());
  address.complete = Boolean(address.recipientName.trim() && address.phone.trim() && address.address.trim() && regionValid && validCoordinates);
  address.outsideIndonesia = validCoordinates && (latitude < -11.2 || latitude > 6.2 || longitude < 95 || longitude > 141);
  // Perkiraan kotak batas Kalimantan Selatan
  address.outsideKalsel = validCoordinates && (latitude < -4.3 || latitude > -1.2 || longitude < 114.3 || longitude > 116.8);
  return address;
}

async function waitForMarketplaceFirebaseUser() {
  if (auth.currentUser) return auth.currentUser;
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      unsubscribe();
      resolve(firebaseUser);
    }, () => resolve(null));
  });
}

async function getMarketplaceCartUserId() {
  const cachedUser = currentUser() || requireAuth();
  if (!cachedUser) return '';
  const firebaseUser = await waitForMarketplaceFirebaseUser();
  if (!firebaseUser) {
    window.location.href = getAuthTarget();
    return '';
  }
  return firebaseUser.uid;
}

// Ubah isi keranjang secara atomik berdasarkan data TERBARU di server.
// updater(items) mengembalikan array baru, atau null untuk tidak mengubah apa pun.
async function updateCartItems(userId, updater) {
  const cartRef = doc(db, 'marketplace_carts', userId);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(cartRef);
    const current = snapshot.exists() && Array.isArray(snapshot.data().items) ? snapshot.data().items : [];
    const next = updater(current);
    if (next === null) return current;
    transaction.set(cartRef, { items: next, updatedAt: Date.now() });
    return next;
  });
}
// Daftar id produk gratis yang sudah diklaim user (pesanan aktif atau selesai).
async function getClaimedFreeProductIds(userId) {
  const inactiveStatuses = ['cancelled', 'expired', 'payment_failed'];
  const snapshot = await getDocs(query(collection(db, 'marketplace_orders'), where('userId', '==', userId)));
  const claimed = new Set();
  snapshot.docs.forEach((orderDoc) => {
    const order = orderDoc.data() || {};
    if (inactiveStatuses.includes(String(order.status || '').toLowerCase())) return;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      if (order.isFreeClaim === true || Number(item.unitPrice) === 0) claimed.add(String(item.productId));
    });
  });
  return claimed;
}
async function addProductToCart(productId, quantity = 1, openCart = false) {
  try {
    const userId = await getMarketplaceCartUserId();
    if (!userId) return;
    const productSnapshot = await getDoc(doc(db, 'marketplace_products', String(productId)));
    if (!productSnapshot.exists()) throw new Error('Produk sudah tidak tersedia.');
        const product = productSnapshot.data();
    if (product.active === false) throw new Error('Produk ini sedang tidak dijual.');
        if (product.isFree === true && Number(product.price) === 0) {
      const claimedIds = await getClaimedFreeProductIds(userId);
      if (claimedIds.has(String(productId))) {
        throw new Error('Anda sudah mengklaim produk gratis ini. Satu akun hanya bisa klaim satu kali.');
      }
    }
    const stockValue = Number(product.stock);
    const stock = Number.isInteger(stockValue) && stockValue >= 0 ? stockValue : 1;
    if (!stock) throw new Error('Stok produk habis.');

        const maxQty = product.isFree === true && Number(product.price) === 0 ? 1 : stock;
    const requestedQty = Math.max(1, Math.min(99, Math.trunc(Number(quantity) || 1)));
    let previousQty = 0;
    let nextQty = 0;

    await updateCartItems(userId, (items) => {
      const index = items.findIndex((item) => String(item.productId) === String(productId));
      previousQty = index >= 0 ? Number(items[index].qty || 0) : 0;
      nextQty = Math.min(maxQty, previousQty + requestedQty);
      const nextItems = [...items];
      if (index >= 0) {
        nextItems[index] = { productId: String(productId), qty: nextQty };
      } else {
        if (items.length >= 30) throw new Error('Keranjang maksimal 30 jenis barang.');
        nextItems.push({ productId: String(productId), qty: nextQty });
      }
      return nextItems;
    });

        if (nextQty < previousQty + requestedQty) showToast(`Jumlah dibatasi ke ${maxQty}.`, 'info');
    else showToast('Barang ditambahkan ke keranjang.', 'success');
    if (openCart) window.location.href = 'keranjang.html';
  } catch (error) {
    console.error('[marketplace] gagal menambahkan barang ke keranjang:', error);
    showPopup(error.message || 'Barang gagal ditambahkan ke keranjang.', 'Keranjang', 'error');
  }
}

function bindAddToCartButtons(container = document) {
  if (container.dataset?.cartButtonsBound === 'true') return;
  if (container.dataset) container.dataset.cartButtonsBound = 'true';
  container.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-add-cart]');
    if (!button || !container.contains(button)) return;
    const user = currentUser();
    if (!user) {
      window.location.href = getAuthTarget();
      return;
    }
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Menambahkan...';
    await addProductToCart(button.dataset.addCart, 1, button.dataset.buyNow === 'true');
    button.disabled = false;
    button.textContent = originalText;
  });
}

function subscribeToCartBadge() {
  const badges = document.querySelectorAll('[data-cart-count]');
  if (!badges.length || !auth.currentUser) return () => {};
  const userId = auth.currentUser.uid;
  const unsubscribe = onSnapshot(doc(db, 'marketplace_carts', userId), (snapshot) => {
    const items = snapshot.exists() && Array.isArray(snapshot.data().items) ? snapshot.data().items : [];
    const count = items.reduce((total, item) => total + Math.max(0, Number(item.qty || 0)), 0);
    badges.forEach((badge) => {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
    });
  }, (error) => console.error('[marketplace] badge keranjang gagal dimuat:', error));
  return unsubscribe;
}

function getBuyerChatUrl(productId = '', productName = '', orderId = '') {
  const params = new URLSearchParams();
  if (productId) {
    params.set('productId', String(productId));
  }
  if (productName) {
    params.set('productName', String(productName));
  }
  if (orderId) params.set('orderId', String(orderId));
  const search = params.toString();
  return `chat.html${search ? `?${search}` : ''}`;
}

function getSafeUserName(name) {
  if (!name) return 'Pengguna';
  return name.trim() || 'Pengguna';
}

function getUserInitial(name) {
  const source = getSafeUserName(name || 'Pengguna');
  return source.charAt(0).toUpperCase();
}

function getUserPhotoUrl(user) {
  if (!user) return '';
  // `photoUrl` is the single canonical field going forward. The other keys
  // are only read for backward-compatibility with documents saved before
  // this fix (they get cleaned up automatically the next time that user
  // saves their profile in renderProfile).
  return user.photoUrl || user.photo || user.profilePhotoUrl || user.avatarUrl || '';
}

function mergeUserIntoStorage(users, incomingUser) {
  if (!incomingUser || (!incomingUser.id && !incomingUser.uid)) return users;

  const normalizedList = Array.isArray(users) ? users : [];
  const userId = normalizeUserIdentifier(incomingUser.id || incomingUser.uid || incomingUser.email || '');
  const emailKey = normalizeUserIdentifier(incomingUser.email || '').toLowerCase();

  const nextUsers = normalizedList.filter((entry) => {
    const entryId = normalizeUserIdentifier(entry?.id || entry?.uid || '').toLowerCase();
    const entryEmail = normalizeUserIdentifier(entry?.email || '').toLowerCase();
    return !(userId && entryId === userId.toLowerCase()) && !(emailKey && entryEmail === emailKey);
  });

  nextUsers.push({ ...incomingUser, id: incomingUser.id || incomingUser.uid || userId || incomingUser.email || `user-${Date.now()}` });
  writeStorage(STORAGE_KEYS.USERS, nextUsers);
  return nextUsers;
}

async function resolveUserForMarketplaceLookup(userName, userId) {
  const identifier = normalizeUserIdentifier(userId || userName || '');
  const localUsers = readStorage(STORAGE_KEYS.USERS, []);

  if (identifier) {
    const byId = localUsers.find((entry) => {
      const candidates = [entry?.id, entry?.uid, entry?.email, entry?.name, entry?.username].map((value) => normalizeUserIdentifier(value || '').toLowerCase());
      return candidates.includes(identifier.toLowerCase());
    });
    if (byId) return byId;

    if (userId) {
      try {
        const fresh = await fetchUserDoc(userId);
        if (fresh) {
          mergeUserIntoStorage(localUsers, fresh);
          return fresh;
        }
      } catch (error) {
        console.warn('Gagal memuat data user terbaru dari Firestore untuk avatar:', error);
      }
    }
  }

  if (userName) {
    const byName = localUsers.find((entry) => {
      const localName = normalizeUserIdentifier(entry?.name || '').toLowerCase();
      const localEmail = normalizeUserIdentifier(entry?.email || '').toLowerCase();
      const target = normalizeUserIdentifier(userName || '').toLowerCase();
      return localName === target || localEmail === target;
    });
    if (byName) return byName;
  }

  return null;
}

/* =========================================================================
 * AVATAR HYDRATION — CURRENT-USER ONLY
 * -------------------------------------------------------------------------
 * IMPORTANT: this function must only ever touch elements that represent the
 * CURRENTLY LOGGED-IN user's own avatar (the sidebar profile box and the
 * topbar/header avatar). It must NEVER touch generic `.avatar` elements or
 * `[data-detail-seller-initial]`, because those are used to show OTHER
 * people's avatars — sellers on product cards, the other participant in a
 * chat thread, the seller on a product-detail page. Those are populated
 * per-context via getUserAvatarMarkupByName()/resolveUserForMarketplaceLookup().
 *
 * Previously this selector also included `.avatar` and
 * `[data-detail-seller-initial]`, which meant that every time this ran
 * (on init, after auth resolves, after saving the profile) it would
 * overwrite EVERY avatar on the page — including other users' avatars in
 * product listings, the chat thread list, and product detail pages — with
 * the CURRENTLY LOGGED-IN user's own photo. That was the root cause of:
 *   - seller/other-user avatars not showing the correct photo
 *   - the chat "profile" avatar showing the logged-in user's own photo
 *     instead of the other participant's photo
 * ========================================================================= */
function hydrateUserAvatarElements(user) {
  const safeUser = user || currentUser();
  const photoUrl = getUserPhotoUrl(safeUser);
  const name = getSafeUserName((safeUser && safeUser.name) || 'Pengguna');

  document.querySelectorAll('.avatar-lg, [data-user-avatar]').forEach((element) => {
    if (!element) return;

    if (photoUrl) {
      element.innerHTML = `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(name)}" />`;
      element.classList.add('has-photo');
      return;
    }

    element.textContent = getUserInitial(name);
    element.classList.remove('has-photo');
  });
}

function hydrateUserProfileUI() {
  const user = currentUser();
  if (!user) return;

  const name = getSafeUserName(user.name);

  document.querySelectorAll('[data-user-name]').forEach((element) => {
    element.textContent = name;
  });

  document.querySelectorAll('.profile-box strong').forEach((element) => {
    element.textContent = name;
  });

  document.querySelectorAll('.avatar-lg, [data-user-avatar]').forEach((element) => {
    const photoUrl = getUserPhotoUrl(user);
    if (photoUrl) {
      element.innerHTML = `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(name)}" />`;
      element.classList.add('has-photo');
      return;
    }

    element.textContent = getUserInitial(name);
    element.classList.remove('has-photo');
  });

  document.querySelectorAll('[data-greeting]').forEach((element) => {
    element.textContent = `Halo, ${name}`;
  });

  document.querySelectorAll('[data-profile-title]').forEach((element) => {
    element.textContent = name;
  });

  hydrateUserAvatarElements(user);
}

function getAuthTarget() {
  const page = String(document.body.dataset.page || '');
  if (page.startsWith('adopsi-')) return 'masuk.html';
  return page.startsWith('rental-') ? 'masuk.html' : 'login.html';
}

function requireAuth() {
  const user = currentUser();
  if (!user) {
    clearCurrentUser();
    const target = getAuthTarget();
    if (window.location.pathname !== target && !window.location.pathname.endsWith(target)) {
      window.location.href = target;
    }
    return null;
  }
  return user;
}

function cacheMarketplaceProducts(items) {
  try {
    writeStorage(STORAGE_KEYS.PRODUCTS, items);
  } catch (error) {
    console.warn('[marketplace] cache produk tidak dapat disimpan:', error);
  }
}

async function loadHomeProducts() {
  let items = [];
  let source = 'none';
  let lastError = null;

  try {
    const response = await withTimeout(fetch('/api/marketplace?action=public-products', {
      method: 'GET'
    }), 8000, 'Memuat katalog dari server');
    const contentType = response.headers.get('Content-Type') || '';
    if (!response.ok || !contentType.toLowerCase().includes('application/json')) {
      throw new Error(`API katalog tidak tersedia (status ${response.status})`);
    }
    const result = await response.json();
    if (result?.success !== true || !Array.isArray(result.products)) {
      throw new Error(result?.message || `Server katalog merespons ${response.status}.`);
    }
    if (result.products.length) {
      items = result.products;
      source = 'api';
    }
  } catch (error) {
    lastError = error;
    console.error('[marketplace] gagal memuat produk dari API:', error);
  }

  if (!items.length) {
    try {
      const snapshot = await withTimeout(
        getDocs(collection(db, 'marketplace_products')),
        8000,
        'Memuat katalog dari Firestore'
      );
      const firestoreItems = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
      if (firestoreItems.length) {
        items = firestoreItems;
        source = 'firestore';
      }
    } catch (error) {
      lastError = error;
      console.error('[marketplace] gagal memuat produk dari Firestore:', error);
    }
  }

  if (!items.length) {
    const cachedItems = readStorage(STORAGE_KEYS.PRODUCTS, []);
    if (Array.isArray(cachedItems) && cachedItems.length) {
      items = cachedItems;
      source = 'cache';
    }
  }

  const failed = items.length === 0;
  if (failed) {
    window.__marketplaceProductsError = {
      code: lastError?.code || 'catalog-unavailable',
      message: 'Katalog belum bisa dimuat. Periksa koneksi lalu coba lagi.'
    };
  } else {
    cacheMarketplaceProducts(items);
    delete window.__marketplaceProductsError;
    delete window.__marketplaceProductsFromCache;
  }

  return { items, source, failed };
}

async function fetchProductsFromFirebase() {
  try {
    const snapshot = await getDocs(collection(db, 'marketplace_products'));
    const items = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    cacheMarketplaceProducts(items);
    console.log('[marketplace] produk dimuat:', items.length);
    delete window.__marketplaceProductsError;
    delete window.__marketplaceProductsFromCache;
    return items;
  } catch (error) {
    console.error('[marketplace] gagal memuat produk dari Firestore:', error);
    window.__marketplaceProductsError = {
      code: error?.code || 'unknown',
      message: error?.message || 'Terjadi kesalahan saat membaca katalog.'
    };
    const cached = readStorage(STORAGE_KEYS.PRODUCTS, []);
    window.__marketplaceProductsFromCache = cached.length > 0;
    return cached;
  }
}

function marketplaceLoadErrorMarkup(hasProducts = false) {
  const error = window.__marketplaceProductsError;
  if (!error || hasProducts) return '';

  return `
    <div class="panel marketplace-load-error" role="alert">
      <strong>Katalog belum bisa dimuat.</strong>
      <p>Periksa koneksi lalu coba lagi.</p>
      <button class="btn btn-secondary" type="button" data-marketplace-retry>Muat ulang</button>
    </div>
  `;
}

function normalizeMarketplaceProducts(items, { includeInactive = false } = {}) {
  return items.flatMap((item) => {
    try {
      const product = normalizeProduct(item);
      // Produk yang dinonaktifkan admin tidak tampil di beranda, katalog, dan dashboard.
      return includeInactive || product.active ? [product] : [];
    } catch (error) {
      console.error('[marketplace] produk dilewati karena data tidak valid:', item?.id, error);
      return [];
    }
  });
}

function bindMarketplaceRetry(container, reload) {
  if (container.dataset.marketplaceRetryBound === 'true') return;
  container.dataset.marketplaceRetryBound = 'true';
  container.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-marketplace-retry]');
    if (!button) return;
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'Memuat...';
    try {
      await reload();
    } catch (error) {
      console.error('[marketplace] muat ulang katalog gagal:', error);
    } finally {
      button.disabled = false;
      button.textContent = originalText || 'Muat ulang';
    }
  });
}

async function fetchUserDoc(uid) {
  try {
    const snap = await getDoc(doc(db, 'marketplace_users', uid));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    return null;
  }
}

function productLabel(category) {
  if (category === 'pakaian') return 'Pakaian';
  if (category === 'aksesori') return 'Aksesori';
  return 'Barang';
}

function productEmoji(category) {
  if (category === 'pakaian') return 'checkroom';
  if (category === 'aksesori') return 'watch';
  return 'card_giftcard';
}

function getCreatedAtMs(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      const ms = value.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof value.seconds === 'number') {
      return Number(value.seconds) * 1000 + Math.floor((Number(value.nanoseconds || 0) / 1e6));
    }
  }
  return 0;
}

function getMarketplaceSellerDisplayName() {
  return 'Marketplace Mantan';
}

function normalizeProduct(item) {
  const rawImages = Array.isArray(item?.images)
    ? item.images.filter(Boolean)
    : Array.isArray(item?.imageUrls)
      ? item.imageUrls.filter(Boolean)
      : item?.imageUrl
        ? [item.imageUrl]
        : [];

  const parsedImages = rawImages.map(safeMarketplaceImageUrl).filter(Boolean);
  const primaryImage = parsedImages[0] || safeMarketplaceImageUrl(item?.imageUrl) || safeMarketplaceImageUrl(item?.image) || '';
  const latitude = item.latitude ?? item.lat ?? '';
  const longitude = item.longitude ?? item.lng ?? '';
  const sellerPhotoUrl = item.sellerPhotoUrl || item.sellerPhoto || item.avatarUrl || item.photoUrl || item.profilePhotoUrl || '';
  const sellerName = getMarketplaceSellerDisplayName();
  const stockValue = Number(item.stock);
  const stock = Number.isInteger(stockValue) && stockValue >= 0 ? stockValue : 1;
  const soldValue = Number(item.sold);
  const sold = Number.isInteger(soldValue) && soldValue >= 0 ? soldValue : 0;

  return {
    id: item.id || item.slug || `p-${Date.now()}`,
    name: item.name || 'Barang baru',
    category: item.category || 'barang',
    price: Number(item.price || 0),
    condition: item.condition || 'Layak pakai',
    status: stock > 0 ? 'Tersedia' : 'Habis',
    stock,
    sold,
        isFree: item.isFree === true && Number(item.price) === 0,
    active: item.active !== false, // produk lama tanpa field "active" dianggap aktif
    image: primaryImage || productEmoji(item.category),
    label: item.label || productLabel(item.category),
    city: item.city || item.address || 'Jakarta',
    address: item.address || item.location || item.city || 'Jakarta',
    seller: sellerName,
    sellerInitial: 'M',
    sellerPhotoUrl: '',
    description: item.description || 'Deskripsi produk belum tersedia.',
    imageUrl: primaryImage || item.imageUrl || '',
    images: parsedImages.length ? parsedImages : [primaryImage || ''],
    createdAt: getCreatedAtMs(item.createdAt),
    ownerId: item.ownerId || item.owner_id || 'admin',
    sellerId: item.sellerId || item.ownerId || item.owner_id || 'admin',
    storyType: item.storyType || 'barang-kenangan',
    storyNote: item.storyNote || '',
    latitude: latitude,
    longitude: longitude,
    coordinates: latitude !== '' && longitude !== '' ? { lat: Number(latitude), lng: Number(longitude) } : null
  };
}

// Potong deskripsi panjang jadi beberapa baris + tombol "Baca selengkapnya".
// Tombol hanya muncul kalau teks memang terpotong.
function applyDescriptionClamp(el, lines = 5) {
  if (!el) return;
  const next = el.nextElementSibling;
  if (next && next.matches('[data-desc-toggle]')) next.remove();
  el.classList.remove('is-expanded');
  el.classList.add('desc-clamp');
  el.style.setProperty('--desc-lines', String(lines));

  requestAnimationFrame(() => {
    if (el.scrollHeight <= el.clientHeight + 1) {
      el.classList.remove('desc-clamp');
      return;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'desc-toggle';
    button.setAttribute('data-desc-toggle', '');
    button.setAttribute('aria-expanded', 'false');
    button.textContent = 'Baca selengkapnya';
    button.addEventListener('click', () => {
      const expanded = el.classList.toggle('is-expanded');
      button.setAttribute('aria-expanded', String(expanded));
      button.textContent = expanded ? 'Tampilkan lebih sedikit' : 'Baca selengkapnya';
    });
    el.insertAdjacentElement('afterend', button);
  });
}

function normalizeUserIdentifier(value) {
  return String(value || '').trim();
}

function getCurrentUserIdentifier() {
  const user = currentUser() || requireAuth();
  if (!user) return '';
  return normalizeUserIdentifier(auth.currentUser?.uid || user.uid || user.id || user.email || user.name || 'guest');
}

function ensureChatBadgeElements() {
  document.querySelectorAll('.sidebar nav a[href*="chat.html"], [data-marketplace-nav-panel] a[href*="chat.html"], .mobile-menu-actions a[href*="chat.html"]').forEach((link) => {
    if (link.querySelector('[data-chat-nav-badge]')) return;
    const badge = document.createElement('span');
    badge.setAttribute('data-chat-nav-badge', '');
    badge.className = 'chat-nav-badge';
    badge.hidden = true;
    link.appendChild(badge);
  });

  const actions = document.querySelector('.topbar .nav-actions');
  if (actions && document.querySelector('.user-shell') && !actions.querySelector('[data-chat-topbar-link]')) {
    const link = document.createElement('a');
    link.className = 'btn btn-secondary';
    link.href = 'chat.html';
    link.setAttribute('data-chat-topbar-link', '');
    link.setAttribute('data-marketplace-nav-auth', 'signed-in');
    link.setAttribute('aria-label', 'Chat Admin');
    link.style.position = 'relative';
    link.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">chat</span>';

    const badge = document.createElement('span');
    badge.setAttribute('data-chat-nav-badge', '');
    badge.className = 'chat-nav-badge';
    badge.hidden = true;
    badge.classList.add('chat-nav-badge-topbar');
    link.appendChild(badge);

    const cartLink = actions.querySelector('[data-cart-link]');
    if (cartLink) cartLink.insertAdjacentElement('afterend', link);
    else actions.insertBefore(link, actions.firstChild);
  }

  const toggle = document.querySelector('.mobile-menu-toggle');
  if (toggle) {
    const page = String(document.body.dataset.page || '');
    if (page.startsWith('jasa-') || page.startsWith('rental-') || page.startsWith('adopsi-')) {
      if (!toggle.querySelector('[data-chat-dot]')) {
        if (getComputedStyle(toggle).position === 'static') toggle.style.position = 'relative';
        const dot = document.createElement('i');
        dot.setAttribute('data-chat-dot', '');
        dot.className = 'chat-nav-dot';
        dot.hidden = true;
        toggle.appendChild(dot);
      }
      return;
    }
    if (!toggle.querySelector('[data-chat-nav-badge]')) {
      if (getComputedStyle(toggle).position === 'static') toggle.style.position = 'relative';
      const badge = document.createElement('span');
      badge.setAttribute('data-chat-nav-badge', '');
      badge.className = 'chat-nav-badge chat-nav-badge-toggle';
      badge.hidden = true;
      toggle.appendChild(badge);
    }
  }
}

function ensureGamonSpaceNavLink() {
  const actions = document.querySelector('.topbar .nav-actions');
  if (!actions || actions.querySelector('[data-gamon-home-link]')) return;

  const link = document.createElement('a');
  link.className = 'btn btn-secondary';
  link.href = '../index.html';
  link.textContent = 'Gamon Space';
  link.setAttribute('data-gamon-home-link', '');
  actions.prepend(link);
}

function updateMarketplaceNavigation() {
  const signedIn = Boolean(currentUser());
  document.body.classList.toggle('marketplace-signed-in', signedIn);
  document.querySelectorAll('.marketplace-dock').forEach((dock) => {
    dock.hidden = !signedIn;
  });
  document.querySelectorAll('[data-marketplace-nav-auth]').forEach((group) => {
    group.hidden = group.getAttribute('data-marketplace-nav-auth') !== (signedIn ? 'signed-in' : 'signed-out');
  });
  document.querySelectorAll('[data-logout-button]').forEach((link) => {
    link.hidden = !signedIn;
  });

  document.querySelectorAll('[data-account-link]').forEach((link) => {
    link.href = signedIn ? 'profil.html' : 'login.html';
  });

  const page = String(document.body.dataset.page || '');
  const activeSection = page === 'home' || page === 'beli.html' || page === 'product.html' ? 'catalog'
    : page === 'keranjang.html' ? 'cart'
      : page === 'pesanan.html' ? 'orders'
        : page === 'dashboard.html' || page === 'profil.html' ? 'account' : '';
  document.querySelectorAll('.marketplace-dock [data-dock-section]').forEach((link) => {
    if (link.getAttribute('data-dock-section') === activeSection) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function updateChatBadges(count) {
  const total = Math.max(0, Number(count) || 0);
  window.__marketplaceChatUnread = total;
  ensureChatBadgeElements();

  document.querySelectorAll('[data-chat-badge], [data-chat-nav-badge]').forEach((badge) => {
    if (total > 0) {
      badge.textContent = total > 99 ? '99+' : String(total);
      badge.hidden = false;
      badge.classList.add('show');
    } else {
      badge.textContent = '';
      badge.hidden = true;
      badge.classList.remove('show');
    }
  });

  const page = String(document.body.dataset.page || '');
  if (page.startsWith('jasa-') || page.startsWith('rental-') || page.startsWith('adopsi-')) {
    document.querySelectorAll('[data-chat-dot]').forEach((dot) => { dot.hidden = total === 0; });
  }

  document.title = total > 0 ? `(${total > 99 ? '99+' : total}) ${BASE_DOCUMENT_TITLE}` : BASE_DOCUMENT_TITLE;
}

function subscribeToGlobalChatNotifications(currentUserId) {
  if (!currentUserId) return () => {};

  let isInitialSnapshot = true;
  let previousUnread = 0;

  try {
    const unsubscribe = onSnapshot(
      query(collection(db, 'marketplace_chats'), where('buyerId', '==', currentUserId)),
      (snapshot) => {
        let unread = 0;
        let latest = null;
        snapshot.docs.forEach((threadDoc) => {
          const summary = threadDoc.data() || {};
          const threadUnread = Math.max(0, Number(summary.unreadForUser || 0));
          unread += threadUnread;
          if (threadUnread > 0 && (!latest || getCreatedAtMs(summary.lastMessageAt) > getCreatedAtMs(latest.lastMessageAt))) {
            latest = summary;
          }
        });

        if (!isInitialSnapshot && unread > previousUnread && document.body.dataset.page !== 'chat.html') {
          const preview = String(latest?.lastMessage || '').slice(0, 80);
          const label = latest?.productName ? `Marketplace Mantan (${latest.productName})` : 'Marketplace Mantan';
          showToast(`${label}: ${preview}`, 'info');
        }
        previousUnread = unread;
        isInitialSnapshot = false;
        updateChatBadges(unread);
      },
      (error) => {
        console.error('[marketplace chat] gagal memuat ringkasan chat:', error);
      }
    );

    return unsubscribe;
  } catch (error) {
    console.error('[marketplace chat] gagal membuka listener ringkasan:', error);
    return () => {};
  }
}

function renderChatMessages(container, messages, currentUserId) {
  if (!container) return;

  if (!messages.length) {
    container.innerHTML = '<div class="empty-state">Belum ada pesan. Mulai percakapan sekarang.</div>';
    return;
  }

  const wasNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
  let previousDate = '';
  container.innerHTML = messages.map((message) => {
    const createdAt = Number(message.createdAt || 0);
    const date = createdAt ? new Date(createdAt) : new Date();
    const dateKey = date.toLocaleDateString('sv-SE');
    const dateDivider = dateKey !== previousDate
      ? `<div class="chat-date-divider"><span>${escapeHtml(date.toLocaleDateString('id-ID', { dateStyle: 'full' }))}</span></div>`
      : '';
    previousDate = dateKey;
    const senderIsMe = message.senderRole !== 'admin' && message.senderId === currentUserId;
    return `${dateDivider}
      <div class="bubble-message ${senderIsMe ? 'me' : 'other'}">
        <div>${escapeHtml(message.text || '')}</div>
        <small>${escapeHtml(date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }))}</small>
      </div>
    `;
  }).join('');
  if (wasNearBottom) container.scrollTop = container.scrollHeight;
}

function buildChatThreadId(userId, { productId = '', orderId = '' } = {}) {
  const clean = (value) => String(value).replace(/[^A-Za-z0-9_-]/g, '_');
  if (productId) return `${userId}__p_${clean(productId)}`;
  if (orderId) return `${userId}__o_${clean(orderId)}`;
  return `${userId}__general`;
}

async function renderChat() {
  const user = requireAuth();
  if (!user) return;

  const firebaseUser = auth.currentUser || await waitForMarketplaceFirebaseUser();
  if (!firebaseUser) {
    window.location.href = getAuthTarget();
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const productIdParam = (params.get('productId') || '').trim();
  const productNameParam = (params.get('productName') || '').trim();
  const orderIdParam = (params.get('orderId') || '').trim();

  const currentUserId = firebaseUser.uid;
  const currentUserName = getSafeUserName(user.name || firebaseUser.displayName || 'Pembeli');
  const currentUserEmail = String(user.email || firebaseUser.email || '');

  const layout = document.querySelector('[data-chat-layout]');
  const listEl = document.querySelector('[data-chat-list]');
  const newGeneralButton = document.querySelector('[data-chat-new-general]');
  const backButton = document.querySelector('[data-chat-back]');
  const titleEl = document.querySelector('[data-chat-title]');
  const contextEl = document.querySelector('[data-chat-product-context]');
  const threadEl = document.querySelector('[data-chat-thread]');
  const composer = document.querySelector('[data-chat-form]');
  const input = composer?.querySelector('textarea');
  const submitButton = composer?.querySelector('button[type="submit"]');
  const statusEl = document.querySelector('[data-chat-status]');
  if (!layout || !listEl || !threadEl || !composer || !input || !submitButton) return;

  let threads = [];
  let draft = null;
  let activeId = '';
  let listeningId = '';
  let messagesUnsubscribe = () => {};
  let threadsUnsubscribe = () => {};
  let isMarkingRead = false;
  let attachAttempts = 0;
  let didInitialSelect = false;
  const productMeta = new Map();

  const setStatus = (message) => { if (statusEl) statusEl.textContent = message || ''; };

  const relativeTime = (value) => {
    const time = getCreatedAtMs(value);
    if (!time) return '';
    const elapsed = Math.max(0, Date.now() - time);
    if (elapsed < 60000) return 'Baru saja';
    if (elapsed < 3600000) return `${Math.floor(elapsed / 60000)} mnt`;
    if (elapsed < 86400000) return `${Math.floor(elapsed / 3600000)} jam`;
    return new Date(time).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  };

  const findThread = (id) => {
    const saved = threads.find((thread) => thread.id === id);
    if (saved) return saved;
    return draft && draft.id === id ? { ...draft, isDraft: true } : null;
  };

  const threadLabel = (thread) => {
    if (thread.productId) {
      const meta = productMeta.get(String(thread.productId));
      return thread.productName || meta?.name || 'Produk';
    }
    if (thread.orderId) return `Pesanan ${thread.orderId}`;
    if (thread.id === currentUserId) return 'Percakapan lama';
    return 'Pertanyaan umum';
  };

  async function loadProductMeta(productId) {
    const key = String(productId || '');
    if (!key) return null;
    if (productMeta.has(key)) return productMeta.get(key);
    productMeta.set(key, null);
    try {
      const snapshot = await getDoc(doc(db, 'marketplace_products', key));
      if (snapshot.exists()) {
        const data = snapshot.data() || {};
        const firstImage = Array.isArray(data.images) ? data.images[0] : '';
        productMeta.set(key, {
          name: String(data.name || ''),
          image: safeMarketplaceImageUrl(data.imageUrl || data.image || firstImage)
        });
      }
    } catch (error) {
      console.error('[marketplace chat] gagal memuat info produk:', key, error);
    }
    renderList();
    renderHeader();
    return productMeta.get(key);
  }

  function renderList() {
    const items = [...threads];
    if (draft && !items.some((thread) => thread.id === draft.id)) items.unshift({ ...draft, isDraft: true });

    if (!items.length) {
      listEl.innerHTML = '<p class="chat-list-empty">Belum ada percakapan. Tanyakan produk lewat tombol "Chat admin" di katalog atau halaman produk, atau pakai "+ Pertanyaan umum".</p>';
      return;
    }

    listEl.innerHTML = items.map((thread) => {
      const meta = thread.productId ? productMeta.get(String(thread.productId)) : null;
      const icon = thread.orderId && !thread.productId ? 'receipt_long' : thread.productId ? 'sell' : 'help';
      const thumb = meta?.image
        ? `<img src="${escapeHtml(meta.image)}" alt="" />`
        : `<span class="material-symbols-outlined" aria-hidden="true">${icon}</span>`;
      const unread = Math.max(0, Number(thread.unreadForUser || 0));
      const isActive = thread.id === activeId;
      const last = thread.isDraft
        ? 'Percakapan baru, belum ada pesan'
        : `${thread.lastSenderRole === 'admin' ? '' : 'Anda: '}${thread.lastMessage || 'Belum ada pesan'}`;
      return `<button type="button" class="chat-list-item ${isActive ? 'is-active' : ''}" data-thread-id="${escapeHtml(thread.id)}">
        <span class="chat-list-thumb">${thumb}</span>
        <span class="chat-list-body">
          <span class="chat-list-row"><span class="chat-list-title">${escapeHtml(threadLabel(thread))}</span><span class="chat-list-time">${thread.isDraft ? '' : escapeHtml(relativeTime(thread.lastMessageAt || thread.updatedAt))}</span></span>
          <span class="chat-list-row"><span class="chat-list-last">${escapeHtml(last)}</span>${thread.isDraft ? '<span class="chat-list-new">Baru</span>' : unread ? `<span class="chat-list-badge">${unread > 99 ? '99+' : unread}</span>` : ''}</span>
        </span>
      </button>`;
    }).join('');

    listEl.querySelectorAll('[data-thread-id]').forEach((button) => {
      button.addEventListener('click', () => selectThread(button.dataset.threadId));
    });
  }

  function renderHeader() {
    const thread = activeId ? findThread(activeId) : null;
    if (!thread) {
      if (titleEl) titleEl.textContent = 'Pilih percakapan';
      if (contextEl) { contextEl.hidden = true; contextEl.innerHTML = ''; }
      return;
    }
    if (titleEl) titleEl.textContent = threadLabel(thread);
    if (!contextEl) return;

    if (thread.productId) {
      const meta = productMeta.get(String(thread.productId));
      const image = meta?.image ? `<img src="${escapeHtml(meta.image)}" alt="" />` : '';
      contextEl.hidden = false;
      contextEl.innerHTML = `<span class="chat-product-context-label">Produk ditanyakan</span><a href="${getProductDetailUrl(thread.productId)}" class="chat-product-context-link">${image}<span>${escapeHtml(thread.productName || meta?.name || 'Lihat produk')}</span></a>${thread.orderId ? `<span class="chat-product-context-label">Pesanan</span><span>${escapeHtml(thread.orderId)}</span>` : ''}`;
    } else if (thread.orderId) {
      contextEl.hidden = false;
      contextEl.innerHTML = `<span class="chat-product-context-label">Pesanan</span><a href="pesanan.html?orderId=${encodeURIComponent(thread.orderId)}" class="chat-product-context-link"><span>${escapeHtml(thread.orderId)}</span></a>`;
    } else {
      contextEl.hidden = true;
      contextEl.innerHTML = '';
    }
  }

    function attachMessages(id) {
    messagesUnsubscribe();
    listeningId = id;
    messagesUnsubscribe = onSnapshot(
      query(collection(db, 'marketplace_chats', id, 'messages'), orderBy('createdAt', 'asc')),
      (snapshot) => {
        if (activeId !== id) return;
        attachAttempts = 0;
        setStatus('');
        const messages = snapshot.docs.map((messageDoc) => ({ id: messageDoc.id, ...messageDoc.data() }));
        renderChatMessages(threadEl, messages, currentUserId);
        if (messages.length) threadEl.scrollTop = threadEl.scrollHeight;
      },
      (error) => {
        console.error('[marketplace chat] gagal memuat pesan:', error);
        // Listener yang error sudah mati. Reset supaya bisa dipasang ulang
        // (otomatis oleh snapshot daftar thread, atau oleh timer di bawah).
        messagesUnsubscribe();
        messagesUnsubscribe = () => {};
        if (listeningId === id) listeningId = '';
        if (activeId === id && attachAttempts < 5) {
          attachAttempts += 1;
          setTimeout(() => {
            if (activeId === id && listeningId !== id && threads.some((thread) => thread.id === id)) attachMessages(id);
          }, 1500 * attachAttempts);
        } else if (activeId === id) {
          setStatus(`Pesan gagal dimuat (${error?.code || 'unknown'}). Muat ulang halaman.`);
        }
      }
    );
  }

  function selectThread(id) {
    const thread = findThread(id);
    if (!thread) return;

       messagesUnsubscribe();
    messagesUnsubscribe = () => {};
    listeningId = '';
    activeId = id;
    attachAttempts = 0;
    layout.dataset.view = 'conversation';
    setStatus('');
    input.disabled = false;
    submitButton.disabled = false;
    input.placeholder = 'Ketik pesan...';

    if (thread.productId) loadProductMeta(thread.productId);
    renderHeader();
    renderList();

    if (thread.isDraft) {
      threadEl.innerHTML = '<div class="empty-state">Belum ada pesan. Tulis pertanyaan Anda di bawah.</div>';
    } else {
      threadEl.innerHTML = '<div class="empty-state">Memuat pesan...</div>';
      attachMessages(id);
    }
    markActiveRead();
  }

  function markActiveRead() {
    const thread = threads.find((item) => item.id === activeId);
    if (!thread || isMarkingRead || Number(thread.unreadForUser || 0) <= 0) return;
    isMarkingRead = true;
    updateDoc(doc(db, 'marketplace_chats', thread.id), { unreadForUser: 0 })
      .catch((error) => console.error('[marketplace chat] gagal menandai pesan dibaca:', error))
      .finally(() => { isMarkingRead = false; });
  }

  async function startContextThread(context, fallbackName = '') {
    const id = buildChatThreadId(currentUserId, context);
    if (threads.some((thread) => thread.id === id)) {
      selectThread(id);
      return;
    }
    let productName = fallbackName;
    if (context.productId) {
      const meta = await loadProductMeta(context.productId);
      if (meta?.name) productName = meta.name;
    }
    draft = {
      id,
      buyerId: currentUserId,
      type: context.productId ? 'product' : context.orderId ? 'order' : 'general',
      ...(context.productId ? { productId: String(context.productId), productName: productName || 'Produk yang ditanyakan' } : {}),
      ...(context.orderId ? { orderId: String(context.orderId) } : {})
    };
    selectThread(id);
  }

  threadsUnsubscribe = onSnapshot(
    query(collection(db, 'marketplace_chats'), where('buyerId', '==', currentUserId)),
    (snapshot) => {
      threads = snapshot.docs
        .map((threadDoc) => ({ id: threadDoc.id, ...threadDoc.data() }))
        .sort((a, b) => getCreatedAtMs(b.lastMessageAt || b.updatedAt) - getCreatedAtMs(a.lastMessageAt || a.updatedAt));

      if (draft && threads.some((thread) => thread.id === draft.id)) draft = null;
      threads.forEach((thread) => { if (thread.productId) loadProductMeta(thread.productId); });
      updateChatBadges(threads.reduce((total, thread) => total + Math.max(0, Number(thread.unreadForUser || 0)), 0));

      if (activeId && listeningId !== activeId && threads.some((thread) => thread.id === activeId)) {
        attachMessages(activeId);
      }
      renderList();
      renderHeader();
      markActiveRead();

      if (!didInitialSelect) {
        didInitialSelect = true;
        if (productIdParam) {
          startContextThread({ productId: productIdParam }, productNameParam);
        } else if (orderIdParam) {
          startContextThread({ orderId: orderIdParam });
        } else if (threads.length && window.innerWidth >= 900) {
          selectThread(threads[0].id);
        }
      }
    },
    (error) => {
      console.error('[marketplace chat] gagal memuat daftar percakapan:', error);
      listEl.innerHTML = `<p class="chat-list-empty">Daftar chat gagal dimuat (${escapeHtml(error?.code || 'unknown')}).</p>`;
    }
  );

  newGeneralButton?.addEventListener('click', () => startContextThread({}));
  backButton?.addEventListener('click', () => { layout.dataset.view = 'list'; });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      composer.requestSubmit();
    }
  });

  composer.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    const thread = activeId ? findThread(activeId) : null;
    if (!thread || !text || submitButton.disabled) return;

    const createdAt = Date.now();
    const threadRef = doc(db, 'marketplace_chats', thread.id);
    const messageRef = doc(collection(threadRef, 'messages'));
    const context = {
      ...(thread.productId ? { productId: String(thread.productId), productName: thread.productName || '' } : {}),
      ...(thread.orderId ? { orderId: String(thread.orderId) } : {})
    };

    submitButton.disabled = true;
    setStatus('Mengirim pesan...');
    try {
      const batch = writeBatch(db);
      batch.set(messageRef, { senderId: currentUserId, senderRole: 'user', text, createdAt, ...context });
      batch.set(threadRef, {
        buyerId: currentUserId,
        buyerName: currentUserName,
        buyerEmail: currentUserEmail,
        participantIds: [currentUserId, 'admin'],
        type: thread.type || (thread.productId ? 'product' : thread.orderId ? 'order' : 'general'),
        ...context,
        lastMessage: text,
        lastMessageAt: createdAt,
        lastSenderRole: 'user',
        updatedAt: createdAt,
        unreadForAdmin: increment(1),
        ...(thread.isDraft ? { createdAt } : {})
      }, { merge: true });
            await batch.commit();
      input.value = '';
      setStatus('');

      // Kirim notifikasi email ke admin (tidak memblokir UI, gagal pun tidak masalah)
      callMarketplaceApi('notify-chat', { threadId: thread.id, messageId: messageRef.id })
        .catch((error) => console.warn('[marketplace chat] notifikasi email dilewati:', error?.message || error));
    } catch (error) {
      console.error('[marketplace chat] pesan user gagal dikirim:', error);
      setStatus(`Pesan gagal terkirim: ${error?.code || 'unknown'}`);
    } finally {
      submitButton.disabled = false;
      input.focus();
    }
  });

  window.__marketplaceChatCleanup = () => {
    threadsUnsubscribe();
    messagesUnsubscribe();
  };
}

/* ======================= end chat system ======================= */

async function renderJasaChat(user) {
  const params = new URLSearchParams(window.location.search);
  const orderId = (params.get('orderId') || '').trim();
  const serviceId = (params.get('serviceId') || '').trim();
  const serviceName = (params.get('serviceName') || '').trim();
  const currentUserId = user.uid;
  const profile = currentUser() || {};
  const currentUserName = getSafeUserName(profile.name || user.displayName || 'Pembeli');
  const currentUserEmail = String(user.email || profile.email || '');
  const layout = document.querySelector('[data-chat-layout]');
  const listEl = document.querySelector('[data-chat-list]');
  const newGeneralButton = document.querySelector('[data-chat-new-general]');
  const backButton = document.querySelector('[data-chat-back]');
  const titleEl = document.querySelector('[data-chat-title]');
  const contextEl = document.querySelector('[data-chat-product-context]');
  const threadEl = document.querySelector('[data-chat-thread]');
  const composer = document.querySelector('[data-chat-form]');
  const input = composer?.querySelector('textarea');
  const submitButton = composer?.querySelector('button[type="submit"]');
  const statusEl = document.querySelector('[data-chat-status]');
  if (!layout || !listEl || !threadEl || !composer || !input || !submitButton) return;

  let threads = [];
  let draft = null;
  let activeId = '';
  let messagesUnsubscribe = () => {};
  let threadsUnsubscribe = () => {};
  let listeningThreadId = '';
  let isMarkingRead = false;
  let didInitialSelect = false;

  const setStatus = (message) => { if (statusEl) statusEl.textContent = message || ''; };
  const cleanId = (value) => String(value || '').replace(/[^A-Za-z0-9_-]/g, '_');
  const buildThreadId = (context) => {
    if (context.orderId) return `${currentUserId}__o_${cleanId(context.orderId)}`;
    if (context.serviceId) return `${currentUserId}__s_${cleanId(context.serviceId)}`;
    return `${currentUserId}__general`;
  };
  const initialContext = orderId
    ? { type: 'order', orderId }
    : serviceId
      ? { type: 'service', serviceId, serviceName }
      : { type: 'general' };
  const findThread = (id) => {
    const saved = threads.find((thread) => thread.id === id);
    if (saved) return saved;
    return draft?.id === id ? { ...draft, isDraft: true } : null;
  };
  const threadLabel = (thread) => {
    if (thread.type === 'order' || thread.orderId) return `Pesanan ${thread.orderId || ''}`.trim();
    if (thread.type === 'service' || thread.serviceId) return thread.serviceName || 'Layanan jasa';
    return 'Pertanyaan umum';
  };
  const relativeTime = (value) => {
    const time = getCreatedAtMs(value);
    if (!time) return '';
    const elapsed = Math.max(0, Date.now() - time);
    if (elapsed < 60000) return 'Baru saja';
    if (elapsed < 3600000) return `${Math.floor(elapsed / 60000)} mnt`;
    if (elapsed < 86400000) return `${Math.floor(elapsed / 3600000)} jam`;
    return new Date(time).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  };

  function renderList() {
    const items = [...threads];
    if (draft && !items.some((thread) => thread.id === draft.id)) items.unshift({ ...draft, isDraft: true });
    if (!items.length) {
      listEl.innerHTML = '<p class="chat-list-empty">Belum ada percakapan. Gunakan “+ Pertanyaan umum” untuk menghubungi admin.</p>';
      return;
    }
    listEl.innerHTML = items.map((thread) => {
      const unread = Math.max(0, Number(thread.unreadForUser || 0));
      const isActive = thread.id === activeId;
      const last = thread.isDraft
        ? 'Percakapan baru, belum ada pesan'
        : `${thread.lastSenderRole === 'admin' ? '' : 'Anda: '}${thread.lastMessage || 'Belum ada pesan'}`;
      return `<button type="button" class="chat-list-item ${isActive ? 'is-active' : ''}" data-thread-id="${escapeHtml(thread.id)}">
        <span class="chat-list-thumb"><span class="material-symbols-outlined" aria-hidden="true">${thread.type === 'order' ? 'receipt_long' : thread.type === 'service' ? 'handyman' : 'help'}</span></span>
        <span class="chat-list-body">
          <span class="chat-list-row"><span class="chat-list-title">${escapeHtml(threadLabel(thread))}</span><span class="chat-list-time">${thread.isDraft ? '' : escapeHtml(relativeTime(thread.lastMessageAt || thread.updatedAt))}</span></span>
          <span class="chat-list-row"><span class="chat-list-last">${escapeHtml(last)}</span>${thread.isDraft ? '<span class="chat-list-new">Baru</span>' : unread ? `<span class="chat-list-badge">${unread > 99 ? '99+' : unread}</span>` : ''}</span>
        </span>
      </button>`;
    }).join('');
    listEl.querySelectorAll('[data-thread-id]').forEach((button) => {
      button.addEventListener('click', () => selectThread(button.dataset.threadId));
    });
  }

  function renderHeader() {
    const thread = activeId ? findThread(activeId) : null;
    if (!thread) {
      if (titleEl) titleEl.textContent = 'Pilih percakapan';
      if (contextEl) { contextEl.hidden = true; contextEl.innerHTML = ''; }
      return;
    }
    if (titleEl) titleEl.textContent = threadLabel(thread);
    if (!contextEl) return;
    if (thread.orderId) {
      contextEl.hidden = false;
      contextEl.innerHTML = `<span class="chat-product-context-label">Pesanan</span><span>${escapeHtml(thread.orderId)}</span>`;
    } else if (thread.serviceId) {
      contextEl.hidden = false;
      contextEl.innerHTML = `<span class="chat-product-context-label">Layanan</span><span>${escapeHtml(thread.serviceName || 'Layanan jasa')}</span>`;
    } else {
      contextEl.hidden = true;
      contextEl.innerHTML = '';
    }
  }

  function markActiveRead() {
    const thread = threads.find((item) => item.id === activeId);
    if (!thread || isMarkingRead || (Number(thread.unreadForUser) || 0) <= 0) return;
    isMarkingRead = true;
    updateDoc(doc(db, 'jasa_chats', thread.id), { unreadForUser: 0 })
      .catch((error) => console.error('[jasa chat] gagal menandai pesan dibaca:', error))
      .finally(() => { isMarkingRead = false; });
  }

  function attachMessages(id) {
    messagesUnsubscribe();
    listeningThreadId = id;
    messagesUnsubscribe = onSnapshot(
      collection(db, 'jasa_chats', id, 'messages'),
      (snapshot) => {
        if (activeId !== id) return;
        const messages = snapshot.docs
          .map((messageDoc) => ({ id: messageDoc.id, ...messageDoc.data() }))
          .sort((a, b) => getCreatedAtMs(a.createdAt) - getCreatedAtMs(b.createdAt));
        setStatus('');
        renderChatMessages(threadEl, messages, currentUserId);
        if (messages.length) threadEl.scrollTop = threadEl.scrollHeight;
      },
      (error) => {
        console.error('[jasa chat] gagal memuat pesan:', error);
        setStatus(`Pesan gagal dimuat (${error?.code || 'unknown'}). Muat ulang halaman.`);
      }
    );
  }

  function selectThread(id) {
    const thread = findThread(id);
    if (!thread) return;
    messagesUnsubscribe();
    messagesUnsubscribe = () => {};
    listeningThreadId = '';
    activeId = id;
    layout.dataset.view = 'conversation';
    setStatus('');
    input.disabled = false;
    submitButton.disabled = false;
    input.placeholder = 'Ketik pesan...';
    if (thread.isDraft) {
      threadEl.innerHTML = '<div class="empty-state">Belum ada pesan. Tulis pesan Anda di bawah.</div>';
    } else {
      threadEl.innerHTML = '<div class="empty-state">Memuat pesan...</div>';
      attachMessages(id);
    }
    renderHeader();
    renderList();
    markActiveRead();
  }

  function startContextThread(context) {
    const id = buildThreadId(context);
    if (threads.some((thread) => thread.id === id)) {
      draft = null;
      selectThread(id);
      return;
    }
    draft = {
      id,
      buyerId: currentUserId,
      buyerName: currentUserName,
      buyerEmail: currentUserEmail,
      participantIds: [currentUserId, 'admin'],
      type: context.type,
      ...(context.orderId ? { orderId: String(context.orderId) } : {}),
      ...(context.serviceId ? { serviceId: String(context.serviceId), serviceName: context.serviceName || '' } : {})
    };
    selectThread(id);
  }

  threadsUnsubscribe = onSnapshot(
    query(collection(db, 'jasa_chats'), where('buyerId', '==', currentUserId)),
    (snapshot) => {
      threads = snapshot.docs
        .map((threadDoc) => ({ id: threadDoc.id, ...threadDoc.data() }))
        .sort((a, b) => getCreatedAtMs(b.lastMessageAt || b.updatedAt) - getCreatedAtMs(a.lastMessageAt || a.updatedAt));
      if (draft && threads.some((thread) => thread.id === draft.id)) draft = null;
      if (activeId && !draft && listeningThreadId !== activeId && threads.some((thread) => thread.id === activeId)) attachMessages(activeId);
      renderList();
      renderHeader();
      markActiveRead();
      if (!didInitialSelect) {
        didInitialSelect = true;
        startContextThread(initialContext);
      }
    },
    (error) => {
      console.error('[jasa chat] gagal memuat daftar percakapan:', error);
      listEl.innerHTML = `<p class="chat-list-empty">Daftar chat gagal dimuat (${escapeHtml(error?.code || 'unknown')}).</p>`;
      setStatus('Daftar percakapan belum dapat dimuat. Coba muat ulang halaman.');
    }
  );

  newGeneralButton?.addEventListener('click', () => startContextThread({ type: 'general' }));
  backButton?.addEventListener('click', () => { layout.dataset.view = 'list'; });
  input.maxLength = 2000;
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      composer.requestSubmit();
    }
  });
  composer.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    const thread = activeId ? findThread(activeId) : null;
    if (!thread || !text || submitButton.disabled) return;
    if (text.length > 2000) {
      setStatus('Pesan maksimal 2000 karakter.');
      return;
    }

    const createdAt = Date.now();
    const threadRef = doc(db, 'jasa_chats', thread.id);
    const messageRef = doc(collection(threadRef, 'messages'));
    const context = {
      type: thread.type || 'general',
      ...(thread.orderId ? { orderId: String(thread.orderId) } : {}),
      ...(thread.serviceId ? { serviceId: String(thread.serviceId), serviceName: thread.serviceName || '' } : {})
    };
    submitButton.disabled = true;
    setStatus('Mengirim pesan...');
    try {
      const batch = writeBatch(db);
      batch.set(messageRef, { senderId: currentUserId, senderRole: 'user', text, createdAt, ...context });
      batch.set(threadRef, {
        buyerId: currentUserId,
        buyerName: currentUserName,
        buyerEmail: currentUserEmail,
        participantIds: [currentUserId, 'admin'],
        ...context,
        lastMessage: text,
        lastMessageAt: createdAt,
        lastSenderRole: 'user',
        updatedAt: createdAt,
        unreadForAdmin: increment(1),
        ...(thread.isDraft ? { unreadForUser: 0, createdAt } : {})
      }, { merge: true });
      await batch.commit();
      input.value = '';
      setStatus('');
      jasaRequest('jasa-notify-chat', { threadId: thread.id, messageId: messageRef.id }, user)
        .catch((error) => console.warn('[jasa chat] notifikasi email dilewati:', error?.message || error));
    } catch (error) {
      console.error('[jasa chat] pesan gagal dikirim:', error);
      setStatus(`Pesan gagal terkirim (${error?.code || 'unknown'}). Coba lagi.`);
    } finally {
      submitButton.disabled = false;
      input.focus();
    }
  });

  window.__jasaChatCleanup?.();
  window.__jasaChatCleanup = () => {
    threadsUnsubscribe();
    messagesUnsubscribe();
  };
  window.addEventListener('beforeunload', window.__jasaChatCleanup, { once: true });
}

async function getUserAvatarMarkupByName(userName, userId, fallbackText = 'P', preferredPhotoUrl = '') {
  const matchedUser = await resolveUserForMarketplaceLookup(userName, userId);
  const photoUrl = preferredPhotoUrl || getUserPhotoUrl(matchedUser || null);
  const displayName = matchedUser?.name || userName || fallbackText;

  return photoUrl
    ? `<span class="avatar has-photo"><img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(getSafeUserName(displayName))}" /></span>`
    : `<span class="avatar">${escapeHtml((displayName || fallbackText).charAt(0).toUpperCase())}</span>`;
}

/* ---------- 1. ---------- */
function getProductsPerSlide() {
  // Halaman katalog (beli.html) punya sidebar, jadi areanya lebih sempit: 6 kartu (3 kolom x 2 baris).
  if (document.body.dataset.page === 'beli.html') return 6;
  if (window.matchMedia('(max-width: 520px)').matches) return 6;
  if (window.matchMedia('(max-width: 900px)').matches) return 6;
  return 5;
}

function chunkProducts(items, chunkSize = 5) {
  const chunks = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }
  return chunks;
}


/* ---------- 2. ---------- */
function renderProductCarousel(items) {
  const chunks = chunkProducts(items, getProductsPerSlide());
  if (!chunks.length) {
    return `
      <div class="product-carousel product-carousel-empty">
        <p>Belum ada produk yang tersedia saat ini.</p>
      </div>
    `;
  }
 
  const cardMarkup = (item) => {
    const imageUrl = safeMarketplaceImageUrl(item.imageUrl);
    const media = imageUrl
      ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" />`
      : `<span class="mm-card-noimg"><span class="material-symbols-outlined" aria-hidden="true">${escapeHtml(productEmoji(item.category))}</span></span>`;
    const out = item.stock <= 0;
    return `
      <article class="mm-card" data-category="${escapeHtml(item.category)}" data-product-id="${escapeHtml(item.id)}">
        <a class="mm-card-media" href="${getProductDetailUrl(item.id)}" aria-label="Lihat detail ${escapeHtml(item.name)}">
          ${media}
          <span class="mm-card-chip">${escapeHtml(item.label)}</span>
        </a>
        <div class="mm-card-body">
          <div class="mm-card-price${item.isFree ? ' is-free' : ''}">${formatProductPrice(item)}</div>
          <h3 class="mm-card-title">${escapeHtml(item.name)}</h3>
          <span class="mm-card-stock ${out ? 'is-out' : ''}">${out ? 'Stok habis' : `Stok: ${item.stock}`}</span>
          <div class="mm-card-actions">
            <a class="mm-card-btn" href="${getProductDetailUrl(item.id)}">Detail</a>
            ${out
              ? '<button class="mm-card-btn" type="button" disabled>Habis</button>'
              : `<button class="mm-card-btn primary" type="button" data-add-cart="${escapeHtml(item.id)}">+ Keranjang</button>`}
          </div>
        </div>
      </article>`;
  };
 
  const slidesMarkup = chunks.map((chunk, index) => `
    <div class="product-carousel-slide ${index === 0 ? 'is-active' : ''}" data-slide-index="${index}">
      ${chunk.map(cardMarkup).join('')}
    </div>
  `).join('');
 
  const controls = chunks.length > 1 ? `
      <div class="product-carousel-controls">
        <button class="product-carousel-btn product-carousel-nav product-carousel-prev" type="button" aria-label="Sebelumnya">‹</button>
        <div class="product-carousel-dots" aria-label="Navigasi slide produk">
          ${chunks.map((_, dotIndex) => `<button class="product-carousel-dot ${dotIndex === 0 ? 'is-active' : ''}" type="button" data-dot-index="${dotIndex}" aria-label="Lihat slide ${dotIndex + 1}"></button>`).join('')}
        </div>
        <button class="product-carousel-btn product-carousel-nav product-carousel-next" type="button" aria-label="Berikutnya">›</button>
      </div>` : '';
 
  return `
    <div class="product-carousel" data-product-carousel data-total-slides="${chunks.length}">
      <div class="product-carousel-track">${slidesMarkup}</div>
      ${controls}
    </div>
  `;
}

function paginateUserItems(listElement, items, page, pageSize, onPageChange, label) {
  let controls = listElement.nextElementSibling;
  if (!controls?.matches('[data-user-pagination]')) {
    controls = document.createElement('nav');
    controls.dataset.userPagination = '';
    controls.setAttribute('aria-label', `Pagination ${label}`);
    listElement.insertAdjacentElement('afterend', controls);
  }

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const visibleItems = items.slice(startIndex, startIndex + pageSize);
  controls.className = 'user-pagination';
  controls.replaceChildren();

  const summary = document.createElement('span');
  summary.textContent = `Menampilkan ${visibleItems.length ? startIndex + 1 : 0}–${startIndex + visibleItems.length} dari ${items.length} ${label}`;
  controls.appendChild(summary);

  if (totalPages > 1) {
    const navigation = document.createElement('div');
    navigation.className = 'user-pagination-controls';
    const makeButton = (text, nextPage, disabled) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.disabled = disabled;
      button.addEventListener('click', () => onPageChange(nextPage));
      return button;
    };
    const pageLabel = document.createElement('span');
    pageLabel.textContent = `Halaman ${currentPage} dari ${totalPages}`;
    navigation.append(
      makeButton('Sebelumnya', currentPage - 1, currentPage === 1),
      pageLabel,
      makeButton('Berikutnya', currentPage + 1, currentPage === totalPages)
    );
    controls.appendChild(navigation);
  }

  return { page: currentPage, items: visibleItems };
}


/* ---------- 3. ---------- */
function renderHomeProductsLoadingState() {
  const skeleton = `
    <article class="mm-card mm-card-skel" aria-hidden="true">
      <span class="sk sk-media"></span>
      <div class="mm-card-body">
        <span class="sk sk-price"></span>
        <span class="sk sk-line"></span>
        <span class="sk sk-line sk-w60"></span>
        <span class="sk sk-chip"></span>
        <span class="sk sk-btn"></span>
      </div>
    </article>`;
 
  return `
    <div class="mm-loading-wrap" role="status" aria-live="polite" aria-label="Memuat barang">
      <div class="mm-loading-pill">Memuat barang yang sedang dijual...</div>
      <div class="mm-grid">${skeleton.repeat(getProductsPerSlide())}</div>
    </div>
  `;
}

function formatCompactMetric(value, label) {
  if (value >= 1000) {
    const compact = (value / 1000).toFixed(1).replace(/\.0$/, '');
    return `${compact}k ${label}`;
  }

  return `${value} ${label}`;
}

async function refreshMarketplaceLandingMetrics() {
  const itemsEl = document.querySelector('[data-metric-items]');
  const buyersEl = document.querySelector('[data-metric-buyers]');

  if (!itemsEl && !buyersEl) return;

  try {
    const productsSnapshot = await getDocs(collection(db, 'marketplace_products'));
    const products = productsSnapshot.docs.map((docSnap) => docSnap.data());
        const activeItems = products.filter((product) => product?.active !== false && Number(product?.stock ?? 1) > 0).length;
    const soldItems = products.reduce((total, product) => total + Math.max(0, Number(product?.sold || 0)), 0);

    if (itemsEl) {
      itemsEl.textContent = formatCompactMetric(Math.max(activeItems, 0), 'produk aktif');
    }

    if (buyersEl) {
      buyersEl.textContent = formatCompactMetric(Math.max(soldItems, 0), 'terjual');
    }
  } catch (error) {
    console.warn('Gagal memuat metric marketplace dari Firestore:', error);
    if (itemsEl) itemsEl.textContent = '0 produk aktif';
    if (buyersEl) buyersEl.textContent = '0 terjual';
  }
}

function renderBuyerProductsLoadingState() {
  return `
    <div class="product-loading-state" aria-live="polite" aria-label="Sedang memuat barang untuk dibeli">
      <div class="mm-loading-pill" role="status" aria-live="polite">Sedang memuat barang untuk dibeli...</div>
      <div class="product-loading-grid">
        ${Array.from({ length: 4 }, () => `
          <article class="mm-card mm-card-skel product-loading-card" aria-busy="true">
            <div class="sk sk-media"></div>
            <div class="mm-card-body product-loading-body">
              <div class="sk sk-price"></div>
              <div class="sk sk-line"></div>
              <div class="sk sk-chip"></div>
              <div class="sk sk-btn"></div>
              <div class="product-loading-meta">
                <span class="sk product-loading-avatar"></span>
                <span class="sk product-loading-meta-line"></span>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    </div>
  `;
}

async function callMarketplaceApi(action, body = {}) {
  // Tunggu Firebase selesai memulihkan sesi login (penting setelah halaman baru dibuka
  // atau setelah kembali dari halaman pembayaran DOKU).
  const firebaseUser = auth.currentUser || await waitForMarketplaceFirebaseUser();
  if (!firebaseUser) throw Object.assign(new Error('Silakan masuk kembali untuk melanjutkan.'), { code: 'unauthenticated' });
  const idToken = await firebaseUser.getIdToken();
  const response = await fetch(`/api/marketplace?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify(body)
  });
  let result = {};
  try {
    result = await response.json();
  } catch (error) {
    result = {};
  }
  if (!response.ok || result.success === false) {
    const apiError = new Error(result.message || 'Permintaan toko gagal.');
    apiError.code = result.code || `http-${response.status}`;
    apiError.details = result.details;
    throw apiError;
  }
  return result;
}

async function loadPointsInfo() {
  return callMarketplaceApi('points-info');
}

// Minta server membersihkan keranjang untuk pesanan yang sudah dibayar. Gagal pun tidak masalah.
async function syncPaidCart() {
  try {
    await callMarketplaceApi('sync-cart');
  } catch (error) {
    console.warn('[marketplace] sinkron keranjang dilewati:', error?.message || error);
  }
}

/* =========================================================================
 * OVERLAY LOADING CHECKOUT
 * ========================================================================= */
function ensureCheckoutOverlayStyles() {
  if (document.getElementById('checkout-overlay-styles')) return;
  const style = document.createElement('style');
  style.id = 'checkout-overlay-styles';
  style.textContent = `
    .checkout-overlay{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(11,35,66,.55)}
    .checkout-overlay.show{display:flex;animation:coFade .2s ease}
    .checkout-overlay-card{width:min(420px,100%);background:var(--white,#fff);border:2px solid var(--ink,#0b2342);border-radius:18px;padding:28px 24px;box-shadow:6px 6px 0 var(--ink,#0b2342);text-align:center}
    .checkout-spinner{width:64px;height:64px;margin:0 auto 16px;border-radius:50%;border:5px solid var(--sky,#d4e9f5);border-top-color:var(--coral,#ff5c7a);animation:coSpin .9s linear infinite}
    .checkout-overlay-card h3{margin:0 0 4px;font-size:1.15rem;color:var(--ink,#0b2342)}
    .checkout-overlay-card p{margin:0;font-size:.9rem;color:var(--mute,#47607c)}
    .checkout-progress{height:8px;border:2px solid var(--ink,#0b2342);border-radius:999px;background:var(--sky,#d4e9f5);overflow:hidden;margin:18px 0 14px}
    .checkout-progress span{display:block;height:100%;width:8%;border-radius:inherit;background:var(--coral,#ff5c7a);transition:width .6s ease}
    .checkout-steps{list-style:none;margin:0;padding:0;text-align:left;display:grid;gap:10px}
    .checkout-steps li{display:flex;align-items:center;gap:10px;font-size:.92rem;color:var(--mute,#47607c);transition:color .3s}
    .checkout-steps .dot{width:22px;height:22px;border-radius:50%;border:2px solid var(--ink,#0b2342);display:grid;place-items:center;font-size:12px;line-height:1;flex:none;color:var(--ink,#0b2342);transition:background .3s,border-color .3s}
    .checkout-steps li.active{color:var(--ink,#0b2342);font-weight:600}
    .checkout-steps li.active .dot{border-top-color:transparent;animation:coSpin .8s linear infinite}
    .checkout-steps li.done{color:#176035}
    .checkout-steps li.done .dot{background:#c8f0d2;border-color:var(--ink,#0b2342)}
    .checkout-note{margin-top:16px;font-size:.8rem;color:var(--mute,#47607c)}
    .co-btn-spinner{display:inline-block;width:14px;height:14px;margin-right:8px;vertical-align:-2px;border-radius:50%;border:2px solid rgba(11,35,66,.25);border-top-color:var(--ink,#0b2342);animation:coSpin .8s linear infinite}
    @keyframes coSpin{to{transform:rotate(360deg)}}
    @keyframes coFade{from{opacity:0}to{opacity:1}}
    @media (prefers-reduced-motion:reduce){.checkout-spinner,.checkout-steps li.active .dot,.co-btn-spinner{animation-duration:2.4s}.checkout-progress span{transition:none}}
  `;
  document.head.appendChild(style);
}

function createCheckoutOverlay() {
  ensureCheckoutOverlayStyles();
  let root = document.querySelector('[data-checkout-overlay]');
  if (!root) {
    root = document.createElement('div');
    root.className = 'checkout-overlay';
    root.setAttribute('data-checkout-overlay', '');
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-live', 'polite');
    root.innerHTML = `
      <div class="checkout-overlay-card">
        <div class="checkout-spinner" aria-hidden="true"></div>
        <h3 data-co-title>Menyiapkan pembayaran</h3>
        <p data-co-sub>Mohon tunggu sebentar, kami sedang memproses pesanan Anda.</p>
        <div class="checkout-progress" aria-hidden="true"><span data-co-bar></span></div>
        <ul class="checkout-steps">
          <li data-co-step><span class="dot"></span><span class="co-label">Memeriksa stok barang</span></li>
          <li data-co-step><span class="dot"></span><span class="co-label">Membuat pesanan Anda</span></li>
          <li data-co-step><span class="dot"></span><span class="co-label">Menghubungkan ke DOKU</span></li>
          <li data-co-step><span class="dot"></span><span class="co-label">Mengalihkan ke halaman pembayaran</span></li>
        </ul>
        <p class="checkout-note">Jangan tutup atau refresh halaman ini.</p>
      </div>
    `;
    document.body.appendChild(root);
  }

  const title = root.querySelector('[data-co-title]');
  const sub = root.querySelector('[data-co-sub]');
  const bar = root.querySelector('[data-co-bar]');
  const items = [...root.querySelectorAll('[data-co-step]')];
  let timers = [];

  const clearTimers = () => {
    timers.forEach((timer) => clearTimeout(timer));
    timers = [];
  };

  let activeItems = items;
  let activeMode = 'DOKU';

  const setStep = (index) => {
    activeItems.forEach((item, itemIndex) => {
      const done = itemIndex < index;
      item.classList.toggle('done', done);
      item.classList.toggle('active', itemIndex === index);
      const dot = item.querySelector('.dot');
      if (dot) dot.textContent = done ? '✓' : '';
    });
    bar.style.width = `${Math.round(((index + 0.5) / activeItems.length) * 100)}%`;
  };

  return {
    setLabels(labels, heading = 'Menyiapkan pesanan', message = 'Mohon tunggu, pesanan sedang diproses.') {
      clearTimers();
      activeItems.forEach((item, index) => {
        const label = item.querySelector('.co-label');
        if (label && labels[index]) label.textContent = labels[index];
      });
      title.textContent = heading;
      sub.textContent = message;
    },
    updateStep(index) {
      setStep(Math.max(0, Math.min(index, activeItems.length - 1)));
    },
    show(mode = 'DOKU') {
      clearTimers();
      activeMode = mode;
      activeItems = mode === 'COD' ? items.slice(0, 3) : items;
      items.forEach((item, index) => {
        item.hidden = index >= activeItems.length;
      });
      if (mode === 'COD') {
        ['Memeriksa stok', 'Membuat pesanan', 'Mengirim ke admin'].forEach((label, index) => {
          activeItems[index].querySelector('.co-label').textContent = label;
        });
      } else {
        ['Memeriksa stok barang', 'Membuat pesanan Anda', 'Menghubungkan ke DOKU', 'Mengalihkan ke halaman pembayaran'].forEach((label, index) => {
          activeItems[index].querySelector('.co-label').textContent = label;
        });
      }
      title.textContent = mode === 'COD' ? 'Membuat pesanan COD' : 'Menyiapkan pembayaran';
      sub.textContent = 'Mohon tunggu sebentar, kami sedang memproses pesanan Anda.';
      setStep(0);
      root.classList.add('show');
      document.body.style.overflow = 'hidden';
      timers.push(setTimeout(() => setStep(1), 1400));
      timers.push(setTimeout(() => setStep(2), 3200));
    },
    finish() {
      clearTimers();
      title.textContent = activeMode === 'COD' ? 'Pesanan COD dibuat' : 'Mengalihkan ke DOKU...';
      sub.textContent = activeMode === 'COD' ? 'Anda akan diarahkan ke detail pesanan.' : 'Pesanan siap. Anda akan dibawa ke halaman pembayaran.';
      setStep(activeItems.length - 1);
      bar.style.width = '96%';
    },
    hide() {
      clearTimers();
      root.classList.remove('show');
      document.body.style.overflow = '';
    }
  };
}

/* =========================================================================
 * HALAMAN KERANJANG  (ganti seluruh fungsi renderCartPage lama)
 * ========================================================================= */
async function renderCartPage() {
  const container = document.querySelector('[data-cart-content]');
  if (!container) return;
  const user = requireAuth();
  if (!user) return;
  const userId = auth.currentUser?.uid || user.uid || user.id;
  if (!userId) return;

  const cartRef = doc(db, 'marketplace_carts', userId);
  let profile = user;

  // Bersihkan keranjang dari barang yang sudah dibayar SEBELUM menampilkan isi keranjang.
  // Dibatasi 8 detik agar halaman tidak menggantung bila DOKU lambat.
  const [profileResult] = await Promise.allSettled([
    getDoc(doc(db, 'marketplace_users', userId)),
    withTimeout(syncPaidCart(), 8000, 'Sinkron keranjang').catch(() => null),
    callMarketplaceApi('release-expired-reservations').catch((error) => {
      console.error('[marketplace] gagal melepas reservasi kedaluwarsa saat buka keranjang:', error);
    })
  ]);
  if (profileResult.status === 'fulfilled' && profileResult.value.exists()) {
    profile = { ...user, ...profileResult.value.data() };
  } else if (profileResult.status === 'rejected') {
    console.error('[marketplace] gagal memuat alamat profil untuk keranjang:', profileResult.reason);
  }

  const shipping = getShippingAddressFromUser(profile);
  let pointsInfo = null;
  let codEligibility = null;
  try {
    codEligibility = await callMarketplaceApi('cod-eligibility');
  } catch (error) {
    console.warn('[marketplace] ketersediaan COD tidak dapat dimuat:', error.code || error.message);
  }
  try {
    pointsInfo = await loadPointsInfo();
  } catch (error) {
    console.error('[marketplace] poin tidak dapat dimuat:', error.code || error.message);
  }
  const cartSummary = document.querySelector('[data-cart-shipping]');
  if (cartSummary) {
    const profileUrl = getProfileUrlWithReturn('keranjang.html');
    const completeness = shipping.complete ? 'Alamat siap untuk checkout.' : 'Alamat belum lengkap; isi nama penerima, HP, kota/kecamatan/kelurahan, alamat lengkap, dan titik peta di Profil.';
    const warning = shipping.outsideKalsel
      ? '<p class="commerce-warning">Titik peta berada di luar Kalimantan Selatan; layanan hanya untuk wilayah Kalsel. Periksa kembali sebelum membayar.</p>'
      : shipping.outsideIndonesia
        ? '<p class="commerce-warning">Koordinat berada di luar Indonesia; periksa kembali sebelum membayar.</p>'
        : '';
    const regionLine = [shipping.village && `Kel./Desa ${shipping.village}`, shipping.district && `Kec. ${shipping.district}`, shipping.city, shipping.province, shipping.postalCode].filter(Boolean).map(escapeHtml).join(', ');
    const map = shipping.complete ? `<iframe title="Preview alamat pengiriman" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${shipping.latitude},${shipping.longitude}&z=16&output=embed"></iframe><a href="${shipping.mapsUrl}" target="_blank" rel="noopener noreferrer">Lihat titik di Google Maps</a>` : '';
    const completeCta = shipping.complete
      ? ''
      : `<p style="margin-top:12px;"><a class="btn btn-primary" href="${profileUrl}">Lengkapi alamat sekarang</a></p>`;
    cartSummary.innerHTML = `<div class="commerce-section-heading"><div><h2>Alamat pengiriman</h2><p>${escapeHtml(completeness)}</p></div><a href="${profileUrl}">Ubah alamat</a></div>${shipping.complete ? `<address>${escapeHtml(shipping.recipientName)} · ${escapeHtml(shipping.phone)}<br>${escapeHtml(shipping.address)}<br>${regionLine}${shipping.note ? `<br>Catatan: ${escapeHtml(shipping.note)}` : ''}</address><div class="commerce-map">${map}</div>` : ''}${warning}${completeCta}`;
  }

  let renderSequence = 0;
  let checkoutInFlight = false;
  let lastSync = { addressComplete: shipping.complete, hasInvalidItems: true };
  let lastCartSubtotal = 0;
    let cartIsFree = false;
  let cartIsMixed = false;
  const MIXED_MSG = 'Produk gratis harus dicheckout terpisah dari produk berbayar. Hapus salah satunya dari keranjang.';
  const paymentFieldset = document.querySelector('.commerce-payment-options');
  const pointsBox = document.querySelector('.commerce-panel-points');
  const applyFreeModeUi = () => {
    if (paymentFieldset) paymentFieldset.style.display = cartIsFree ? 'none' : '';
    if (pointsBox) pointsBox.style.display = cartIsFree ? 'none' : '';
    const pointsField = document.querySelector('[data-points-input]');
    if (cartIsFree && pointsField) pointsField.value = '0';
  };
  let lastSyncAt = Date.now();
  const checkoutOverlay = createCheckoutOverlay();

  const paymentRadios = [...document.querySelectorAll('input[name="paymentMethod"]')];
  const codRadio = paymentRadios.find((radio) => radio.value === 'COD');
  const codReason = document.querySelector('[data-cod-reason]');
  const checkoutHint = document.querySelector('[data-checkout-hint]');
  const pointsInput = document.querySelector('[data-points-input]');
  const pointsHint = document.querySelector('[data-points-hint]');
  const pointsMaxButton = document.querySelector('[data-points-max]');
  const pointsDiscountRow = document.querySelector('[data-points-discount-row]');
  const pointsDiscountEl = document.querySelector('[data-points-discount]');
  const selectedPaymentMethod = () => paymentRadios.find((radio) => radio.checked)?.value || 'DOKU';
  const pointsBalance = Number(pointsInfo?.balance || 0);
  const pointsToUse = () => {
    const value = Number(pointsInput?.value || 0);
    return Number.isInteger(value) && value >= 0 ? value : 0;
  };

    const redeemRules = () => ({
    min: Number(pointsInfo?.rules?.minRedeem) || 1000,
    pct: Number(pointsInfo?.rules?.maxRedeemPercent) || 50
  });

  function updatePointsUi() {
    const { min, pct } = redeemRules();
    const maxUsable = Math.min(pointsBalance, Math.floor(lastCartSubtotal * pct / 100));
    if (pointsHint) {
      pointsHint.textContent = !pointsInfo
        ? 'Poin tidak dapat dimuat.'
        : maxUsable < min
          ? `Saldo ${pointsBalance} poin. Minimal ${min.toLocaleString('id-ID')} poin.`
          : `Saldo ${pointsBalance} poin. Maksimal ${maxUsable} poin.`;
    }
    if (pointsInput) {
      pointsInput.max = String(maxUsable);
      pointsInput.disabled = !pointsInfo || maxUsable < min || checkoutInFlight;
      if (maxUsable < min && pointsInput.value !== '0') pointsInput.value = '0';
    }
    if (pointsMaxButton) pointsMaxButton.disabled = !pointsInfo || maxUsable < min || checkoutInFlight;
    return maxUsable;
  }

  function updateCodOption() {
    const codAreaValid = shipping.complete && Boolean(KALSEL_REGIONS[shipping.city]) &&
      Boolean(shipping.district.trim()) && !shipping.outsideKalsel;
    const activeLimitReached = Boolean(codEligibility && codEligibility.activeCount >= codEligibility.maxActive);
    const estimate = lastCartSubtotal + Number(codEligibility?.shippingFee || 0) + Number(codEligibility?.fee || 0) - pointsToUse();
    let reason = '';
    if (!codEligibility) reason = 'COD tidak tersedia saat ini.';
    else if (codEligibility.blocked) reason = codEligibility.reason || 'COD sementara dibatasi.';
    else if (activeLimitReached) reason = codEligibility.reason || 'Selesaikan pesanan COD aktif terlebih dahulu.';
    else if (!codAreaValid) reason = shipping.outsideKalsel ? 'COD hanya tersedia di wilayah Kalimantan Selatan.' : 'Lengkapi alamat, kecamatan, dan titik peta di Profil.';
    else if (estimate > Number(codEligibility.maxAmount)) reason = `Total melebihi batas COD ${formatCurrency(codEligibility.maxAmount)}.`;
    if (codRadio) {
      codRadio.disabled = Boolean(reason);
      if (reason && codRadio.checked) paymentRadios.find((radio) => radio.value === 'DOKU').checked = true;
    }
    if (codReason) codReason.textContent = reason || `Biaya COD ${formatCurrency(codEligibility?.fee || 0)}.`;
    return !reason;
  }

    function updateCartTotal() {
    const totalEl = document.querySelector('[data-cart-total]');
    if (!totalEl) return;
    if (cartIsFree) {
      totalEl.textContent = 'GRATIS';
      if (pointsDiscountRow) pointsDiscountRow.hidden = true;
      return;
    }
    const isCod = selectedPaymentMethod() === 'COD';
    const amount = lastCartSubtotal + Number(codEligibility?.shippingFee || 0) +
      (isCod ? Number(codEligibility?.fee || 0) : 0) - pointsToUse();
    totalEl.textContent = formatCurrency(amount);
    if (pointsDiscountRow) pointsDiscountRow.hidden = pointsToUse() <= 0;
    if (pointsDiscountEl) pointsDiscountEl.textContent = formatCurrency(pointsToUse());
  }

  const showCartError = (message) => {
    const errorEl = document.querySelector('[data-cart-error]');
    if (errorEl) errorEl.textContent = message || '';
  };

  // Status tombol dihitung dari data terakhir; tidak menimpa tombol saat checkout berjalan.
    function syncCheckoutButton(addressComplete, hasInvalidItems) {
    lastSync = { addressComplete, hasInvalidItems };
    const button = document.querySelector('[data-checkout]');
    if (!button || checkoutInFlight) return;
    const isCod = !cartIsFree && selectedPaymentMethod() === 'COD';
    updatePointsUi();
    const codAvailable = updateCodOption();
    const freeBlocked = cartIsFree && shipping.outsideKalsel;
    button.disabled = !addressComplete || hasInvalidItems || cartIsMixed || freeBlocked || (isCod && !codAvailable);
    button.removeAttribute('aria-busy');
    button.textContent = cartIsFree ? 'Klaim Gratis' : isCod ? 'Pesan (Bayar di Tempat)' : 'Bayar dengan DOKU';
    button.title = !addressComplete ? 'Lengkapi alamat pengiriman di Profil.'
      : cartIsMixed ? MIXED_MSG
      : freeBlocked ? 'Klaim gratis hanya untuk wilayah Kalimantan Selatan.'
      : hasInvalidItems ? 'Hapus barang habis atau periksa stok.'
      : isCod && !codAvailable ? codReason?.textContent || 'COD tidak tersedia.' : '';
    if (checkoutHint) checkoutHint.textContent = cartIsFree
      ? 'Gratis, tanpa pembayaran. Admin akan menghubungi lewat WhatsApp untuk konfirmasi.'
      : isCod
        ? 'Siapkan uang pas. Admin akan menghubungi lewat WhatsApp untuk konfirmasi.'
        : 'Pembayaran aman diproses melalui halaman resmi DOKU.';
    const errorEl = document.querySelector('[data-cart-error]');
    if (cartIsMixed) showCartError(MIXED_MSG);
    else if (errorEl && errorEl.textContent === MIXED_MSG) showCartError('');
    updateCartTotal();
  }

  // Kembalikan seluruh UI checkout ke kondisi normal (gagal, timeout, atau kembali dari DOKU).
  function resetCheckoutUi() {
    checkoutInFlight = false;
    checkoutOverlay.hide();
    syncCheckoutButton(lastSync.addressComplete, lastSync.hasInvalidItems);
  }

  const renderCartContents = async (cartSnapshot) => {
    const sequence = ++renderSequence;
    const savedItems = cartSnapshot.exists() && Array.isArray(cartSnapshot.data().items) ? cartSnapshot.data().items : [];
    if (!savedItems.length) {
      container.innerHTML = '<div class="commerce-empty">Keranjang masih kosong. <a href="beli.html">Lihat katalog</a></div>';
      const totalEl = document.querySelector('[data-cart-total]');
      if (totalEl) totalEl.textContent = formatCurrency(0);
      lastCartSubtotal = 0;
      updatePointsUi();
      updateCodOption();
      showCartError('');
            cartIsFree = false;
      cartIsMixed = false;
      applyFreeModeUi();
      syncCheckoutButton(shipping.complete, true);
      return;
    }
    let claimedFree = new Set();
    try {
      claimedFree = await getClaimedFreeProductIds(userId);
    } catch (error) {
      console.error('[marketplace] gagal memeriksa klaim gratis sebelumnya:', error);
    }
    const resolved = await Promise.all(savedItems.map(async (item) => {
      try {
        const snapshot = await getDoc(doc(db, 'marketplace_products', String(item.productId)));
        if (!snapshot.exists()) return { productId: String(item.productId), qty: Number(item.qty || 1), product: null, stock: 0 };
        const product = normalizeProduct({ id: snapshot.id, ...snapshot.data() });
                // Produk nonaktif diperlakukan seperti stok 0 (tidak bisa dibayar)
                const alreadyClaimed = product.isFree && claimedFree.has(snapshot.id);
                return { productId: snapshot.id, qty: Number(item.qty || 1), product, alreadyClaimed, stock: alreadyClaimed ? 0 : (product.active ? (product.isFree ? Math.min(1, product.stock) : product.stock) : 0) };
      } catch (error) {
        console.error('[marketplace] gagal memeriksa produk keranjang:', item.productId, error);
        return { productId: String(item.productId), qty: Number(item.qty || 1), product: null, stock: 0 };
      }
    }));
    // Snapshot yang lebih baru sudah masuk (mis. keranjang dibersihkan server): jangan render data lama.
    if (sequence !== renderSequence) return;

    const stockById = new Map(resolved.map((item) => [item.productId, item]));
    const needsCorrection = resolved.some((item) => item.product && item.stock > 0 && Math.max(1, Math.min(99, item.stock, item.qty)) !== item.qty);
    if (needsCorrection) {
      try {
        // Koreksi dilakukan di atas data keranjang TERBARU (transaksi), bukan data snapshot lama,
        // sehingga barang yang baru dihapus/dibayar tidak bisa "hidup kembali".
        await updateCartItems(userId, (items) => items.map((item) => {
          const info = stockById.get(String(item.productId));
          if (!info || !info.product || info.stock <= 0) return item;
          return { productId: String(item.productId), qty: Math.max(1, Math.min(99, info.stock, Number(item.qty || 1))) };
        }));
        showCartError('Jumlah di keranjang disesuaikan karena stok barang berubah.');
      } catch (error) {
        console.error('[marketplace] gagal menyesuaikan jumlah keranjang:', error);
      }
      return; // onSnapshot akan memanggil render ulang dengan data yang sudah benar
    }

    const total = resolved.reduce((sum, item) => item.product && item.stock > 0
      ? sum + Math.round(item.product.price) * Math.min(item.qty, item.stock)
      : sum, 0);
    const hasUnavailable = resolved.some((item) => !item.product || item.stock === 0);
        const availableItems = resolved.filter((item) => item.product && item.stock > 0);
    const freeCount = availableItems.filter((item) => item.product.isFree).length;
    cartIsFree = availableItems.length > 0 && freeCount === availableItems.length;
    cartIsMixed = freeCount > 0 && freeCount < availableItems.length;
    applyFreeModeUi();
    container.innerHTML = resolved.map((item) => {
      const product = item.product;
      const unavailable = !product || item.stock === 0;
      const qty = product && item.stock > 0 ? Math.min(item.qty, item.stock) : item.qty;
      const unitPrice = product ? Math.round(product.price) : 0;
      const imageUrl = safeMarketplaceImageUrl(product?.imageUrl);
      const image = imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(product.name)}" />` : '<span class="commerce-image-fallback">G</span>';
      return `<article class="commerce-cart-item ${unavailable ? 'is-unavailable' : ''}" data-cart-item="${escapeHtml(item.productId)}">
        <div class="commerce-cart-image">${image}</div>
        <div class="commerce-cart-main"><div class="commerce-cart-title"><h3>${escapeHtml(product?.name || 'Produk tidak tersedia')}</h3><strong>${product?.isFree ? 'GRATIS' : formatCurrency(unitPrice)}</strong></div>
          <p class="commerce-stock ${unavailable ? 'is-unavailable' : ''}">${item.alreadyClaimed ? 'Produk gratis ini sudah pernah Anda klaim. Hapus dari keranjang.' : unavailable ? 'Produk habis atau tidak tersedia' : `Stok tersisa: ${item.stock}`}</p>
          <div class="commerce-cart-controls">
            <div class="commerce-quantity"><button type="button" data-cart-step="-1" aria-label="Kurangi jumlah" ${unavailable || qty <= 1 ? 'disabled' : ''}>−</button><output>${qty}</output><button type="button" data-cart-step="1" aria-label="Tambah jumlah" ${unavailable || qty >= item.stock || qty >= 99 ? 'disabled' : ''}>+</button></div>
            <strong>Subtotal: ${product?.isFree ? 'GRATIS' : formatCurrency(unavailable ? 0 : unitPrice * qty)}</strong>
            <button class="commerce-remove" type="button" data-cart-remove>Hapus</button>
          </div>
        </div>
      </article>`;
    }).join('');

    const totalEl = document.querySelector('[data-cart-total]');
    if (totalEl) totalEl.textContent = formatCurrency(total);
    lastCartSubtotal = total;
    updatePointsUi();
    syncCheckoutButton(shipping.complete, !resolved.length || hasUnavailable);
  };

  pointsInput?.addEventListener('input', () => {
    showCartError('');
    updatePointsUi();
    updateCodOption();
    updateCartTotal();
  });
  pointsMaxButton?.addEventListener('click', () => {
    const maxUsable = updatePointsUi();
    if (pointsInput && maxUsable >= redeemRules().min) pointsInput.value = String(maxUsable);
    updateCodOption();
    updateCartTotal();
  });
  paymentRadios.forEach((radio) => radio.addEventListener('change', () => {
    updateCodOption();
    syncCheckoutButton(lastSync.addressComplete, lastSync.hasInvalidItems);
  }));
  updateCodOption();

  container.addEventListener('click', async (event) => {
    if (checkoutInFlight) return;
    const row = event.target.closest('[data-cart-item]');
    if (!row) return;
    const productId = row.dataset.cartItem;
    try {
      if (event.target.closest('[data-cart-remove]')) {
        await updateCartItems(userId, (items) => items.filter((item) => String(item.productId) !== productId));
        return;
      }
      const step = Number(event.target.closest('[data-cart-step]')?.dataset.cartStep || 0);
      if (!step) return;
      const productSnapshot = await getDoc(doc(db, 'marketplace_products', productId));
            const rawStock = productSnapshot.exists() ? Number(productSnapshot.data().stock) : 0;
      const isActive = productSnapshot.exists() && productSnapshot.data().active !== false;
            const rawFree = productSnapshot.exists() && productSnapshot.data().isFree === true && Number(productSnapshot.data().price) === 0;
      const baseStock = Number.isInteger(rawStock) && rawStock >= 0 ? rawStock : 1;
      const stock = !isActive ? 0 : (rawFree ? Math.min(1, baseStock) : baseStock);
      if (stock <= 0) return;
      await updateCartItems(userId, (items) => {
        if (!items.some((item) => String(item.productId) === productId)) return null;
        return items.map((item) => String(item.productId) === productId
          ? { productId, qty: Math.max(1, Math.min(99, stock, Number(item.qty || 1) + step)) }
          : item);
      });
    } catch (error) {
      console.error('[marketplace] gagal mengubah keranjang:', error);
      showCartError(`Keranjang gagal diperbarui: ${error?.code || error.message || 'unknown'}`);
    }
  });

  const checkoutButton = document.querySelector('[data-checkout]');
  checkoutButton?.addEventListener('click', async () => {
    if (checkoutInFlight || checkoutButton.disabled) return;

        const isFreeClaim = cartIsFree;
    const paymentMethod = isFreeClaim ? 'COD' : selectedPaymentMethod(); // server yang memutuskan FREE
    checkoutInFlight = true;
    updatePointsUi();
    showCartError('');
    checkoutButton.disabled = true;
    checkoutButton.setAttribute('aria-busy', 'true');
    checkoutButton.innerHTML = '<span class="co-btn-spinner" aria-hidden="true"></span>Memproses...';
    checkoutOverlay.show(paymentMethod);
    if (isFreeClaim) {
      checkoutOverlay.setLabels(['Memeriksa stok', 'Membuat klaim gratis', 'Mengirim ke admin'], 'Memproses klaim gratis', 'Mohon tunggu sebentar.');
      checkoutOverlay.updateStep(1);
    }

    try {
      const result = await withTimeout(
        callMarketplaceApi('checkout', { shippingAddress: shipping, paymentMethod, pointsToUse: isFreeClaim ? 0 : pointsToUse() }),
        60000,
        'Checkout'
      );
      if (paymentMethod === 'COD') {
        checkoutOverlay.finish();
        window.location.href = `pesanan.html?orderId=${encodeURIComponent(result.orderId)}`;
        return;
      }
      if (!result.paymentUrl || !/^https:\/\//i.test(result.paymentUrl)) {
        throw new Error('DOKU tidak mengembalikan link pembayaran HTTPS.');
      }

      checkoutOverlay.finish();
      // Pengaman: jika redirect tertahan, jangan biarkan layar loading menggantung.
      setTimeout(() => {
        if (checkoutInFlight) resetCheckoutUi();
      }, 15000);
      window.location.href = result.paymentUrl;
    } catch (error) {
      console.error('[marketplace] checkout gagal:', error);
      const stockIssues = Array.isArray(error.details) ? error.details.map((item) => `${item.name || 'Produk'}: stok ${item.stock ?? 0}`).join(' · ') : '';
      const codMessages = {
        'cod-not-available-area': 'COD hanya tersedia untuk alamat lengkap di wilayah Kalimantan Selatan.',
        'cod-invalid-phone': 'Nomor HP penerima belum valid. Periksa kembali nomor di Profil.',
        'cod-amount-exceeded': 'Total pesanan melebihi batas pembayaran COD.',
        'cod-too-many-active': 'Selesaikan atau batalkan pesanan COD aktif terlebih dahulu.',
        'cod-blocked': 'COD sementara tidak tersedia untuk akun Anda. Silakan pilih DOKU.'
      };
      if (error.code === 'invalid-points') codMessages['invalid-points'] = 'Jumlah poin tidak valid, saldo berubah, atau melebihi 50% subtotal barang.';
      const friendlyMessage = codMessages[error.code] || error.message;
      showCartError(`Checkout gagal (${error.code || 'unknown'}): ${friendlyMessage}${stockIssues ? ` ${stockIssues}` : ''}`);
      resetCheckoutUi();
    }
  });

  // Dipanggil saat user kembali ke halaman ini (tombol Back dari DOKU, pindah tab, dll).
  // Cek pembayaran + bersihkan keranjang; onSnapshot yang akan memperbarui tampilan.
  const refreshAfterReturn = () => {
    if (Date.now() - lastSyncAt < 5000) return;
    lastSyncAt = Date.now();
    syncPaidCart();
  };

  window.addEventListener('pageshow', (event) => {
    if (event.persisted || checkoutInFlight) resetCheckoutUi();
    if (event.persisted) refreshAfterReturn();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !checkoutInFlight) refreshAfterReturn();
  });

  const unsubscribe = onSnapshot(cartRef, (snapshot) => {
    renderCartContents(snapshot).catch((error) => {
      console.error('[marketplace] gagal merender keranjang:', error);
      showCartError(`Keranjang gagal dimuat: ${error?.code || 'unknown'}`);
    });
  }, (error) => {
    console.error('[marketplace] gagal membaca keranjang:', error);
    showCartError(`Keranjang gagal dimuat: ${error?.code || 'unknown'}`);
  });
  window.__marketplaceCartCleanup = unsubscribe;
}

async function renderHomeProducts() {
  const container = document.querySelector('[data-product-list]');
  if (!container) return;

  let activeFilter = 'all';
  let activeSort = 'newest';
  let latestProducts = [];
  let activeSlideIndex = 0;
  let homeProductsRefreshPromise = null;

  container.innerHTML = renderHomeProductsLoadingState();
  ensureDemoData();
  bindAddToCartButtons(container);

  /* ---------- Filter + urutan (satu sumber untuk render & resize) ---------- */
  const sortProducts = (items) => {
    const list = [...items];
    const byNewest = (a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt);

    if (activeSort === 'price-asc' || activeSort === 'price-desc') {
      const direction = activeSort === 'price-asc' ? 1 : -1;
      list.sort((a, b) => {
        // Stok habis selalu di akhir; produk gratis (Rp 0) ikut terurut sebagai harga terendah.
        const aOut = a.stock <= 0 ? 1 : 0;
        const bOut = b.stock <= 0 ? 1 : 0;
        if (aOut !== bOut) return aOut - bOut;
        const diff = (Number(a.price) - Number(b.price)) * direction;
        return diff || byNewest(a, b);
      });
    } else {
      list.sort(byNewest);
    }
    return list;
  };

  const getProductsView = () => {
    const all = normalizeMarketplaceProducts(latestProducts);
    let filtered = all;
    if (activeFilter === 'gratis') filtered = all.filter((item) => item.isFree);
    else if (activeFilter !== 'all') filtered = all.filter((item) => item.category === activeFilter);
    return { all, visible: sortProducts(filtered) };
  };

  const bindProductCarouselControls = () => {
    const carousel = container.querySelector('[data-product-carousel]');
    if (!carousel) return;

    const slides = [...carousel.querySelectorAll('.product-carousel-slide')];
    const dots = [...carousel.querySelectorAll('.product-carousel-dot')];
    const prevButton = carousel.querySelector('.product-carousel-prev');
    const nextButton = carousel.querySelector('.product-carousel-next');
    let activeIndex = Math.min(activeSlideIndex, slides.length - 1);

    const setActiveSlide = (index) => {
      if (!slides.length) return;
      activeIndex = (index + slides.length) % slides.length;
      activeSlideIndex = activeIndex;
      slides.forEach((slide, slideIndex) => slide.classList.toggle('is-active', slideIndex === activeIndex));
      dots.forEach((dot, dotIndex) => dot.classList.toggle('is-active', dotIndex === activeIndex));
    };

    setActiveSlide(activeIndex);
    prevButton?.addEventListener('click', () => setActiveSlide(activeIndex - 1));
    nextButton?.addEventListener('click', () => setActiveSlide(activeIndex + 1));
    dots.forEach((dot) => {
      dot.addEventListener('click', () => setActiveSlide(Number(dot.dataset.dotIndex || 0)));
    });
  };

  const rerenderProducts = async ({ preserveSlideIndex = true } = {}) => {
    const activeSlide = container.querySelector('.product-carousel-slide.is-active');
    if (preserveSlideIndex && activeSlide) activeSlideIndex = Number(activeSlide.dataset.slideIndex || 0);

    const { all, visible } = getProductsView();

    if (!all.length && window.__marketplaceProductsError) {
      container.innerHTML = marketplaceLoadErrorMarkup();
    } else if (visible.length) {
      container.innerHTML = renderProductCarousel(visible);
    } else {
      const emptyText = activeFilter === 'gratis'
        ? 'Belum ada produk gratis saat ini.'
        : 'Belum ada produk yang tersedia saat ini.';
      container.innerHTML = `<div class="product-carousel product-carousel-empty"><p>${emptyText}</p></div>`;
    }
    bindProductCarouselControls();

    document.querySelectorAll('[data-filter]').forEach((button) => {
      button.classList.toggle('active', button.dataset.filter === activeFilter);
      button.onclick = () => {
        activeFilter = button.dataset.filter || 'all';
        activeSlideIndex = 0;
        rerenderProducts({ preserveSlideIndex: false });
      };
    });
  };

  // Dropdown urutan (berada di luar container, jadi cukup dipasang sekali)
  const sortSelect = document.querySelector('[data-sort-select]');
  if (sortSelect) {
    sortSelect.value = activeSort;
    sortSelect.onchange = () => {
      activeSort = sortSelect.value || 'newest';
      activeSlideIndex = 0;
      rerenderProducts({ preserveSlideIndex: false });
    };
  }

  let lastHomeProductsRefreshAt = Date.now();
  const refreshProducts = async () => {
    if (homeProductsRefreshPromise) return homeProductsRefreshPromise;
    lastHomeProductsRefreshAt = Date.now();
    homeProductsRefreshPromise = (async () => {
      const result = await loadHomeProducts();
      latestProducts = result.items;
      await rerenderProducts();
    })();
    try {
      await homeProductsRefreshPromise;
    } finally {
      homeProductsRefreshPromise = null;
    }
  };

  bindMarketplaceRetry(container, refreshProducts);
  let refreshInterval = null;
  const startRefreshInterval = () => {
    if (refreshInterval || document.visibilityState !== 'visible') return;
    refreshInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshProducts();
    }, 60000);
  };
  const stopRefreshInterval = () => {
    if (refreshInterval) window.clearInterval(refreshInterval);
    refreshInterval = null;
  };
  const refreshOnVisible = () => {
    if (document.visibilityState !== 'visible') {
      stopRefreshInterval();
      return;
    }
    startRefreshInterval();
    if (Date.now() - lastHomeProductsRefreshAt >= 30000) refreshProducts();
  };
  document.addEventListener('visibilitychange', refreshOnVisible);

  const resizeMediaQueries = [
    window.matchMedia('(max-width: 520px)'),
    window.matchMedia('(max-width: 900px)')
  ];
  const rerenderOnResize = () => {
    const activeSlide = container.querySelector('.product-carousel-slide.is-active');
    const firstVisibleProductId = activeSlide?.querySelector('[data-product-id]')?.dataset.productId;
    const { visible } = getProductsView();
    const productIndex = visible.findIndex((item) => String(item.id) === firstVisibleProductId);
    activeSlideIndex = productIndex >= 0 ? Math.floor(productIndex / getProductsPerSlide()) : 0;
    rerenderProducts({ preserveSlideIndex: false });
  };
  resizeMediaQueries.forEach((mediaQuery) => mediaQuery.addEventListener('change', rerenderOnResize));

  await refreshProducts();
  startRefreshInterval();

  window.__marketplaceHomeProductsCleanup = () => {
    stopRefreshInterval();
    document.removeEventListener('visibilitychange', refreshOnVisible);
    resizeMediaQueries.forEach((mediaQuery) => mediaQuery.removeEventListener('change', rerenderOnResize));
  };
}

// Cek email ke server: format, domain punya MX, bukan email sekali pakai, saran salah ketik.
// Jika server/jaringan bermasalah, pendaftaran tetap boleh lanjut (fail-open).
async function checkEmailDeliverable(email) {
  try {
    const response = await withTimeout(fetch('/api/marketplace?action=check-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    }), 8000, 'Pengecekan email');
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.success === true && result.valid === false) {
      return { ok: false, message: result.message || 'Email tidak valid.' };
    }
  } catch (error) {
    console.warn('[marketplace] cek email dilewati:', error?.message || error);
  }
  return { ok: true };
}

async function handleGoogleAuth(event) {
  event.preventDefault();
  const button = event.currentTarget;
  const rememberInput = document.querySelector('input[name="remember"]');
  const rememberMe = rememberInput ? rememberInput.checked : true;

  button.disabled = true;
  window.__marketplaceAuthBusy = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const firebaseUser = cred.user;
    const email = String(firebaseUser.email || '').trim().toLowerCase();

    if (!email || !firebaseUser.emailVerified) {
      await signOut(auth);
      throw Object.assign(new Error('Akun Google ini tidak memiliki email yang terverifikasi.'), { code: 'google-email-unverified' });
    }
    if (email === ADMIN_ACCOUNT_EMAIL) {
      await signOut(auth);
      throw Object.assign(new Error('Email ini tidak dapat dipakai untuk akun pembeli.'), { code: 'reserved-email' });
    }

    // Baca langsung (bukan fetchUserDoc) supaya error jaringan tidak dianggap "user belum ada"
    // dan menimpa profil yang sudah ada.
    const profileRef = doc(db, 'marketplace_users', firebaseUser.uid);
    const snap = await getDoc(profileRef);
    let user;
    if (snap.exists()) {
      user = snap.data();
    } else {
      const displayName = String(firebaseUser.displayName || '').trim() || email.split('@')[0];
      user = {
        id: firebaseUser.uid,
        name: displayName,
        email,
        phone: '',
        username: displayName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user',
        bio: 'Saya berbelanja di Marketplace Mantan.',
        city: 'Jakarta',
        photoUrl: /^https:\/\//i.test(String(firebaseUser.photoURL || '')) ? firebaseUser.photoURL : ''
      };
      await setDoc(profileRef, user);
    }

    setCurrentUser(user, rememberMe);
    const users = readStorage(STORAGE_KEYS.USERS, []) || [];
    writeStorage(STORAGE_KEYS.USERS, [...users.filter((item) => item.email !== user.email), user]);
    window.location.href = getPostAuthDestination();
  } catch (error) {
    console.error('[marketplace] login Google gagal:', error);
    const code = String(error?.code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      button.disabled = false;
      return;
    }
    let message = error?.message || 'Masuk dengan Google gagal.';
    if (code === 'auth/popup-blocked') message = 'Popup diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.';
    else if (code === 'auth/account-exists-with-different-credential') message = 'Email ini sudah terdaftar dengan password. Silakan masuk memakai email dan password.';
    else if (code === 'auth/unauthorized-domain') message = 'Domain ini belum diizinkan di Firebase (Authentication > Settings > Authorized domains).';
    else if (code === 'auth/operation-not-allowed') message = 'Login Google belum diaktifkan di Firebase Console.';
    else if (code === 'auth/network-request-failed') message = 'Koneksi gagal. Coba lagi dalam beberapa saat.';
    setAuthMessage(message, 'error');
    showPopup(message, 'Login Google gagal', 'error');
    button.disabled = false;
  } finally {
    window.__marketplaceAuthBusy = false;
  }
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const context = getAppContext();
  const isRegister = ['register', 'jasa-register', 'rental-register', 'adopsi-register'].includes(document.body.dataset.page);
  const idleLabel = (submitButton?.textContent || '').trim() || (isRegister ? 'Buat akun' : `Masuk ke ${context.brand}`);

  const resetButton = () => {
    if (!submitButton) return;
    submitButton.disabled = false;
    submitButton.textContent = idleLabel;
  };

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = isRegister ? 'Membuat akun...' : 'Masuk...';
  }

  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  const rememberMe = formData.get('remember') === 'on' || payload.remember === 'on';

  window.__marketplaceAuthBusy = true;
  try {
    if (isRegister) {
      ensureDemoData();
      const email = String(payload.email || '').trim().toLowerCase();
      if (email === ADMIN_ACCOUNT_EMAIL) {
        throw Object.assign(new Error('Email ini tidak dapat dipakai untuk akun pembeli.'), { code: 'reserved-email' });
      }

      // Tolak email asal-asalan SEBELUM akun dibuat.
      const emailCheck = await checkEmailDeliverable(email);
      if (!emailCheck.ok) {
        throw Object.assign(new Error(emailCheck.message), { code: 'invalid-email-domain' });
      }

      const cred = await createUserWithEmailAndPassword(auth, email, String(payload.password || ''));

      const firstName = String(payload.firstName || '').trim();
      const lastName = String(payload.lastName || '').trim();
      const newUser = {
        id: cred.user.uid,
        name: `${firstName} ${lastName}`.trim() || 'Pengguna',
        email,
        phone: String(payload.phone || '').trim(),
        username: `${firstName}${lastName}`.toLowerCase().replace(/\s+/g, '') || 'user',
        bio: 'Saya berbelanja di Marketplace Mantan.',
        city: 'Jakarta'
      };

      await setDoc(doc(db, 'marketplace_users', cred.user.uid), newUser);

      let mailSent = true;
      let mailErrorText = '';
      try {
        await callMarketplaceApi('send-verification', { app: getAppContext().app });
      } catch (serverMailError) {
        mailSent = false;
        mailErrorText = `${serverMailError?.code || 'unknown'}: ${serverMailError?.message || ''}`;
        console.error('[marketplace] email verifikasi gagal:', serverMailError);
      }

      await signOut(auth);
      clearCurrentUser();

      const context = getAppContext();
      const doneMessage = mailSent
        ? `Akun ${context.brand} dibuat. Link verifikasi dikirim ke ${email}. Jika tidak ada di Kotak Masuk, buka folder Spam lalu tekan "Bukan spam" dan klik linknya. Setelah itu silakan masuk.`
        : `Akun dibuat, tetapi email verifikasi gagal terkirim (${mailErrorText}). Buka halaman Masuk lalu klik "Kirim ulang email verifikasi".`;
      setAuthMessage(doneMessage, mailSent ? 'info' : 'error');
      showPopup(doneMessage, mailSent ? 'Cek email Anda' : 'Verifikasi belum terkirim', mailSent ? 'success' : 'error');
      if (submitButton) submitButton.textContent = 'Akun dibuat';
      setTimeout(() => { window.location.href = context.loginPage; }, 6000);
      return;
    }

    const cred = await signInWithEmailAndPassword(auth, String(payload.email || '').trim(), String(payload.password || ''));
    await cred.user.reload();

    if (!cred.user.emailVerified) {
      await signOut(auth);
      clearCurrentUser();
      const message = 'Email belum diverifikasi. Cek Kotak Masuk dan folder Spam, atau klik "Kirim ulang email verifikasi". Anda juga bisa masuk dengan Google.';
      setAuthMessage(message, 'error');
      showPopup(message, 'Email belum terverifikasi', 'error');
      resetButton();
      return;
    }

    const userDoc = await fetchUserDoc(cred.user.uid);
    const user = userDoc || {
      id: cred.user.uid,
      name: cred.user.displayName || 'Pengguna',
      email: cred.user.email,
      phone: '',
      username: 'user',
      bio: 'Pembeli Marketplace Mantan',
      city: 'Jakarta'
    };

    setCurrentUser(user, rememberMe);
    writeStorage(STORAGE_KEYS.USERS, [...(readStorage(STORAGE_KEYS.USERS, []) || []), user].filter((item, index, arr) => arr.findIndex((entry) => entry.email === item.email) === index));
    window.location.href = getPostAuthDestination();
  } catch (error) {
    console.error(error);

    const rawMessage = error?.message || 'Terjadi kesalahan saat proses autentikasi.';
    const errorText = `${error?.code || ''} ${rawMessage}`.toLowerCase();
    let userMessage = rawMessage;

    if (errorText.includes('invalid-credential') || errorText.includes('wrong-password') || errorText.includes('user-not-found')) {
      userMessage = 'Email atau password salah. Jika akun Anda dibuat lewat Google, klik "Masuk dengan Google", atau klik "Lupa password?" untuk membuat password baru.';
    } else if (errorText.includes('invalid-email-domain')) {
      userMessage = rawMessage;
    } else if (errorText.includes('invalid-email')) {
      userMessage = 'Format email tidak valid.';
    } else if (errorText.includes('email-already-in-use')) {
      userMessage = 'Email sudah terdaftar. Silakan masuk. Jika dulu mendaftar lewat Google, pakai tombol "Masuk dengan Google" atau klik "Lupa password?".';
    } else if (errorText.includes('weak-password')) {
      userMessage = 'Password terlalu lemah. Gunakan minimal 6 karakter.';
    } else if (errorText.includes('reserved-email')) {
      userMessage = rawMessage;
    } else if (errorText.includes('too-many-requests')) {
      userMessage = 'Terlalu banyak percobaan dari perangkat ini. Tunggu beberapa menit, atau klik "Lupa password?" lalu coba lagi.';
    } else if (errorText.includes('network-request-failed')) {
      userMessage = 'Koneksi gagal. Coba lagi dalam beberapa saat.';
    }

    setAuthMessage(userMessage, 'error');
    showPopup(userMessage, isRegister ? 'Pendaftaran gagal' : 'Login gagal', 'error');
    resetButton();
  } finally {
    window.__marketplaceAuthBusy = false;
  }
}

// Kirim ulang email verifikasi dari halaman login (isi email + password dulu).
async function handleResendVerification(event) {
  event.preventDefault();
  const email = String(document.querySelector('#email')?.value || '').trim();
  const password = String(document.querySelector('#password')?.value || '');

  if (!email || !password) {
    setAuthMessage('Isi email dan password dulu, lalu klik "Kirim ulang email verifikasi".', 'error');
    return;
  }

  window.__marketplaceAuthBusy = true;
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await cred.user.reload();

    if (cred.user.emailVerified) {
      await signOut(auth);
      setAuthMessage(`Email Anda sudah terverifikasi. Silakan klik "Masuk ke ${getAppContext().brand}".`, 'info');
      return;
    }

        await callMarketplaceApi('send-verification', { app: getAppContext().app });
    await signOut(auth);
    clearCurrentUser();
    const message = `Link verifikasi dikirim ke ${email}. Cek inbox dan folder Spam.`;
    setAuthMessage(message, 'info');
    showPopup(message, 'Email terkirim', 'success');
  } catch (error) {
    console.error('[marketplace] kirim ulang verifikasi gagal:', error);
    const code = String(error?.code || '');
const message = code.includes('too-many-requests')
  ? 'Terlalu banyak permintaan. Tunggu 30 detik lalu coba lagi.'
  : code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')
    ? 'Email atau password salah.'
    : `Email verifikasi gagal dikirim (${code || 'unknown'}): ${error?.message || ''}`;
    setAuthMessage(message, 'error');
    await signOut(auth).catch(() => {});
  } finally {
    window.__marketplaceAuthBusy = false;
  }
}

async function handleForgotPassword(event) {
  event.preventDefault();
  const emailInput = document.querySelector('#email');
  let email = String((emailInput && emailInput.value) || '').trim();

  if (!email && isAdopsiPage()) {
    const asked = await uiPrompt({
      title: 'Reset password',
      message: 'Masukkan email akun Anda. Kami kirim tautan untuk membuat password baru.',
      label: 'Email', type: 'email', placeholder: 'nama@email.com', confirmText: 'Kirim tautan',
      validate: (v) => (/^\S+@\S+\.\S+$/.test(v) ? '' : 'Format email tidak valid.')
    });
    if (asked === null) return;
    email = asked;
  }

  if (!email) {
    setAuthMessage('Isi email login terlebih dahulu untuk reset password.', 'error');
    if (emailInput) emailInput.focus();
    return;
  }

  try {
    // Dikirim lewat server (sama seperti email verifikasi) supaya tidak masuk spam.
    const response = await withTimeout(fetch('/api/marketplace?action=send-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, app: getAppContext().app })
    }), 20000, 'Pengiriman email reset');
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) {
      throw Object.assign(new Error(result.message || 'Gagal mengirim link reset password.'), { code: result.code || `http-${response.status}` });
    }
    const message = `Jika ${email} terdaftar, link reset password sudah dikirim. Cek Kotak Masuk (dan folder Spam, lalu tekan "Bukan spam"). Link berlaku 1 jam.`;
    setAuthMessage(message, 'info');
    showPopup(message, 'Cek email Anda', 'success');
  } catch (error) {
    console.error('Reset password gagal:', error);
    const message = error.message || 'Gagal mengirim link reset password.';
    setAuthMessage(message, 'error');
    showPopup(message, 'Gagal', 'error');
  }
}

async function bindAuthPage() {
  const page = document.body.dataset.page;
  const appContext = getAppContext();
  const isRegister = page === 'register' || page === 'jasa-register' || page === 'rental-register' || page === 'adopsi-register';
  const isLogin = page === 'login' || page === 'jasa-login' || page === 'rental-login' || page === 'adopsi-login';
  if (!isLogin && !isRegister) return;

  const form = document.querySelector('[data-auth-form]');
  if (!form) return;
  form.addEventListener('submit', (event) => {
    if (!page.startsWith('jasa-')) return handleAuthSubmit(event);
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    return jasaRun(button, { loadingText: isRegister ? 'Membuat akun…' : 'Memeriksa akun…' }, () => handleAuthSubmit(event));
  });

      if (isLogin) {
    const query = new URLSearchParams(window.location.search);
    const verified = query.get('verified');
    if (verified === '1') {
      setAuthMessage('Email berhasil diverifikasi. Silakan masuk.', 'info');
      showPopup('Email berhasil diverifikasi. Silakan masuk.', 'Verifikasi berhasil', 'success');
    } else if (verified) {
      setAuthMessage('Link verifikasi tidak valid atau sudah kedaluwarsa. Klik "Kirim ulang email verifikasi".', 'error');
    }
    if (query.get('reset') === '1') {
      setAuthMessage('Password berhasil diganti. Silakan masuk dengan password baru.', 'info');
      showPopup('Password berhasil diganti. Silakan masuk dengan password baru.', 'Berhasil', 'success');
    }
  }

  const forgotBtn = document.querySelector('[data-forgot-password]');
  if (forgotBtn) {
    forgotBtn.addEventListener('click', handleForgotPassword);
  }

  const resendBtn = document.querySelector('[data-resend-verification]');
  if (resendBtn) {
    resendBtn.addEventListener('click', handleResendVerification);
  }

    const googleBtn = document.querySelector('[data-google-auth]');
  if (googleBtn) {
      googleBtn.addEventListener('click', (event) => {
        if (!page.startsWith('jasa-')) return handleGoogleAuth(event);
        return jasaRun(event.currentTarget, { loadingText: 'Menghubungkan ke Google…' }, () => handleGoogleAuth(event));
      });
    }

  const savedUser = currentUser();
  if (savedUser && appContext.app === 'marketplace') {
    if (isLogin || isRegister) {
      window.location.href = getPostAuthDestination();
    }
    return;
  }

  onAuthStateChanged(auth, async (firebaseUser) => {
    if (window.__marketplaceAuthBusy) return;
    if (!firebaseUser || !firebaseUser.emailVerified || String(firebaseUser.email || '').toLowerCase() === ADMIN_ACCOUNT_EMAIL) return;

    try {
      await syncCurrentUserFromFirebase(firebaseUser, true);
      if (isLogin || isRegister) {
        updateMarketplaceNavigation();
        window.location.href = getPostAuthDestination();
      }
    } catch (error) {
      console.error('[marketplace] gagal memuat sesi pada halaman login:', error);
    }
  });
}

function bindMobileSidebar() {
  const shell = document.querySelector('.user-shell');
  const sidebar = document.querySelector('.sidebar');
  const nav = document.querySelector('.topbar .nav');
  if (!nav) return;
  const page = String(document.body.dataset.page || '');
  if ((page.startsWith('jasa-') || page.startsWith('rental-') || page.startsWith('adopsi-')) && (!shell || !sidebar)) return;

  let toggle = document.querySelector('.mobile-menu-toggle');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'mobile-menu-toggle';
    toggle.setAttribute('aria-label', 'Buka menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<span></span><span></span><span></span>';
    nav.appendChild(toggle);
  }

  if (!shell || !sidebar) {
    if (document.body.dataset.page === 'home') return;
    const isMarketplacePath = window.location.pathname === '/marketplace' || window.location.pathname.startsWith('/marketplace/');
    const logoutHref = isMarketplacePath ? 'index.html' : '../index.html';
    let panel = nav.querySelector('[data-marketplace-nav-panel]');
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'marketplace-mobile-menu';
      panel.setAttribute('data-marketplace-nav-panel', '');
      panel.hidden = true;
      panel.innerHTML = `
        <nav aria-label="Menu Marketplace">
          <div data-marketplace-nav-auth="signed-in" hidden>
            <a href="dashboard.html"><span class="material-symbols-outlined" aria-hidden="true">dashboard</span>Dashboard</a>
            <a href="jual.html"><span class="material-symbols-outlined" aria-hidden="true">sell</span>Jual Barang</a>
            <a href="chat.html"><span class="material-symbols-outlined" aria-hidden="true">chat</span>Chat Admin</a>
            <a href="../index.html" data-gamon-home-link><span class="material-symbols-outlined" aria-hidden="true">home</span>Gamon Space</a>
            <a href="${logoutHref}" data-logout-button><span class="material-symbols-outlined" aria-hidden="true">logout</span>Keluar</a>
            <a href="beli.html" data-marketplace-dock-menu-item><span class="material-symbols-outlined" aria-hidden="true">shopping_cart</span>Katalog</a>
          </div>
          <div data-marketplace-nav-auth="signed-out">
            <a href="beli.html" data-marketplace-dock-menu-item><span class="material-symbols-outlined" aria-hidden="true">shopping_cart</span>Katalog</a>
            <a href="jual.html"><span class="material-symbols-outlined" aria-hidden="true">sell</span>Jual Barang</a>
            <a href="../index.html" data-gamon-home-link><span class="material-symbols-outlined" aria-hidden="true">home</span>Gamon Space</a>
            <a href="login.html"><span class="material-symbols-outlined" aria-hidden="true">login</span>Masuk</a>
            <a href="register.html"><span class="material-symbols-outlined" aria-hidden="true">person_add</span>Daftar</a>
          </div>
        </nav>`;
      nav.appendChild(panel);
    }

    const setOpen = (isOpen) => {
      panel.hidden = !isOpen;
      panel.classList.toggle('is-open', isOpen);
      toggle.classList.toggle('is-active', isOpen);
      toggle.setAttribute('aria-expanded', String(isOpen));
    };
    toggle.setAttribute('aria-controls', 'marketplace-mobile-menu');
    panel.id = 'marketplace-mobile-menu';
    toggle.addEventListener('click', () => setOpen(panel.hidden));
    panel.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setOpen(false)));
    document.addEventListener('click', (event) => {
      if (!panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    });
    updateMarketplaceNavigation();
    return;
  }

  let backdrop = document.querySelector('.sidebar-backdrop');
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    document.body.appendChild(backdrop);
  }

  const updateState = () => {
    const isOpen = shell.classList.contains('sidebar-open');
    sidebar.classList.toggle('is-open', isOpen);
    toggle.classList.toggle('is-active', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
    backdrop.classList.toggle('is-visible', isOpen);
  };

  toggle.addEventListener('click', () => {
    shell.classList.toggle('sidebar-open');
    updateState();
  });

  backdrop.addEventListener('click', () => {
    shell.classList.remove('sidebar-open');
    updateState();
  });

  document.querySelectorAll('.sidebar nav a').forEach((link) => {
    link.addEventListener('click', () => {
      shell.classList.remove('sidebar-open');
      updateState();
    });
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 980) {
      shell.classList.remove('sidebar-open');
      updateState();
    }
  });

  updateState();
}

function updateSidebarProfile() {
  hydrateUserProfileUI();
}
function showPointsPromo(points) {
  const multiplier = Number(points?.rules?.activeMultiplier || 1);
  const card = document.querySelector('[data-points-balance]')?.closest('.stat-card');
  if (!card) return;
  card.querySelector('[data-points-promo]')?.remove();
  if (multiplier <= 1) return;
  const tag = document.createElement('div');
  tag.setAttribute('data-points-promo', '');
  tag.className = 'delta';
  tag.style.fontWeight = '700';
  tag.textContent = `🔥 ${points.rules.promoLabel || `Poin ${multiplier}x`} (belanja & sewa)`;
  card.appendChild(tag);
}
async function renderDashboard() {
  const user = requireAuth();
  if (!user) return;

  const greeting = document.querySelector('[data-greeting]');
  if (greeting) greeting.textContent = `Halo, ${getSafeUserName(user.name)}`;

  const userId = auth.currentUser?.uid || user.uid || user.id || '';
  const [productsResult, ordersResult, chatResult, pointsResult] = await Promise.allSettled([
    getDocs(collection(db, 'marketplace_products')),
    userId ? getDocs(query(collection(db, 'marketplace_orders'), where('userId', '==', userId))) : Promise.resolve({ docs: [] }),
    userId ? getDocs(query(collection(db, 'marketplace_chats'), where('buyerId', '==', userId))) : Promise.resolve({ docs: [] }),
    loadPointsInfo()
  ]);

  const products = productsResult.status === 'fulfilled'
    ? productsResult.value.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
    : [];
  const orders = ordersResult.status === 'fulfilled'
    ? ordersResult.value.docs.map((docSnap) => docSnap.data())
    : [];
  const chatDocs = chatResult.status === 'fulfilled' ? (chatResult.value?.docs || []) : [];

  [productsResult, ordersResult, chatResult, pointsResult].forEach((result) => {
    if (result.status === 'rejected') console.error('[marketplace] dashboard gagal memuat data pembeli:', result.reason);
  });

  const points = pointsResult.status === 'fulfilled' ? pointsResult.value : null;
  const pointsBalanceEl = document.querySelector('[data-points-balance]');
  if (pointsBalanceEl) pointsBalanceEl.textContent = String(points?.balance || 0);
  const pointsStreakEl = document.querySelector('[data-points-streak]');
  if (pointsStreakEl) pointsStreakEl.textContent = String(points?.streak || 0);
    showPointsPromo(points);
  const pointsCheckinButton = document.querySelector('[data-points-checkin]');
  if (pointsCheckinButton) {
    pointsCheckinButton.disabled = !points || Boolean(points.checkedInToday);
    pointsCheckinButton.textContent = points?.checkedInToday ? 'Sudah check-in hari ini' : 'Check-in harian';
    pointsCheckinButton.onclick = async () => {
      if (pointsCheckinButton.disabled) return;
      pointsCheckinButton.disabled = true;
      try {
        const result = await callMarketplaceApi('points-checkin');
        if (pointsBalanceEl) pointsBalanceEl.textContent = String(result.balance);
        if (pointsStreakEl) pointsStreakEl.textContent = String(result.streak);
        pointsCheckinButton.textContent = 'Sudah check-in hari ini';
        showToast(`+${result.amount} poin`, 'success');
      } catch (error) {
        console.error('[marketplace] check-in poin gagal:', error.code || error.message);
        showToast(error.code === 'already-checked-in' ? 'Anda sudah check-in hari ini.' : 'Check-in gagal. Coba lagi.', 'error');
        pointsCheckinButton.disabled = error.code === 'already-checked-in' || !points;
      }
    };
  }

  if (productsResult.status === 'fulfilled') cacheMarketplaceProducts(products);
  const normalizedProducts = normalizeMarketplaceProducts(products)
    .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));
  const awaitingPaymentOrders = orders.filter((order) => ['awaiting_payment', 'awaiting_confirmation'].includes(String(order.status || '').toLowerCase()));
  const activeOrders = orders.filter((order) => ['paid', 'processing', 'shipped'].includes(String(order.status || '').toLowerCase()));
  const completedOrders = orders.filter((order) => String(order.status || '').toLowerCase() === 'completed');
  const unreadMessages = chatDocs.reduce((total, threadDoc) => total + Math.max(0, Number(threadDoc.data().unreadForUser || 0)), 0);

  const orderEl = document.querySelector('[data-stat-orders]');
  if (orderEl) orderEl.textContent = String(activeOrders.length);
  const awaitingEl = document.querySelector('[data-stat-awaiting]');
  if (awaitingEl) awaitingEl.textContent = String(awaitingPaymentOrders.length);
  const finishedEl = document.querySelector('[data-stat-finished]');
  if (finishedEl) finishedEl.textContent = String(completedOrders.length);
  const finishedNoteEl = document.querySelector('[data-stat-finished-note]');
  if (finishedNoteEl) finishedNoteEl.textContent = completedOrders.length
    ? `${completedOrders.length} pesanan selesai`
    : 'Belum ada pesanan selesai';
  const chatEl = document.querySelector('[data-stat-chat]');
  if (chatEl) chatEl.textContent = String(unreadMessages);
  const chatNoteEl = document.querySelector('[data-stat-chat-note]');
  if (chatNoteEl) chatNoteEl.textContent = unreadMessages
    ? `${unreadMessages} pesan belum dibaca`
    : 'Belum ada pesan baru';

  const productList = document.querySelector('[data-dashboard-products]');
  if (productList) {
    if (!normalizedProducts.length) {
      productList.innerHTML = `
        <div class="empty-state">
          <div>
            <h3>Belum ada produk toko</h3>
            <p>Produk terbaru dari Marketplace Mantan akan tampil di sini.</p>
          </div>
        </div>
      `;
    } else {
      productList.innerHTML = normalizedProducts.slice(0, 3).map((item) => `
        <div class="mini-product-item">
          <div class="mini-product-thumb">
            ${item.imageUrl ? `<img src="${item.imageUrl}" alt="${escapeHtml(item.name)}" />` : `<span>${escapeHtml(item.label?.charAt(0) || 'B')}</span>`}
          </div>
          <div>
            <div class="mini-product-name">${escapeHtml(item.name)}</div>
            <small class="muted">${escapeHtml(item.category || 'Barang')} • ${formatProductPrice(item)}</small>
          </div>
          <span class="mm-card-stock ${item.stock === 0 ? 'is-out' : ''}">${item.stock > 0 ? `Stok: ${item.stock}` : 'Habis'}</span>
        </div>
      `).join('');
    }
  }

  const activityContainer = document.querySelector('[data-dashboard-activity]');
  if (activityContainer) {
    if (!normalizedProducts.length) {
      activityContainer.innerHTML = `
        <div class="activity-item">
          <span class="dot"></span>
          <div>
            <p><strong>Pesanan dan chat</strong> akan muncul di menu Pesanan Saya dan Chat Admin.</p>
            <small>${activeOrders.length} pesanan aktif · ${unreadMessages} pesan belum dibaca</small>
          </div>
        </div>
      `;
      updateSidebarProfile();
      return;
    }

    const latestActivities = normalizedProducts.slice(0, 4).map((item) => ({
      title: `Produk toko: ${item.name}`,
      time: item.createdAt ? new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Baru'
    }));

    activityContainer.innerHTML = latestActivities.map((activity) => `
      <div class="activity-item">
        <span class="dot"></span>
        <div>
          <p><strong>${escapeHtml(activity.title)}</strong></p>
          <small>${escapeHtml(activity.time)}</small>
        </div>
      </div>
    `).join('');
  }

  updateSidebarProfile();
}

async function renderOrdersForBuyer() {
  const container = document.querySelector('[data-buyer-orders]');
  if (!container) return;
  const user = requireAuth();
  if (!user) return;

  const userId = auth.currentUser?.uid || user.uid || user.id || '';
  const pageStatus = document.querySelector('[data-orders-status]');
  const titleEl = document.querySelector('[data-orders-title]');
  const eyebrowEl = document.querySelector('[data-orders-eyebrow]');
  const backEl = document.querySelector('[data-orders-back]');
  const requestedOrderId = (new URLSearchParams(window.location.search).get('orderId') || '').trim();
  const isDetailMode = Boolean(requestedOrderId);

  let countdownInterval = null;
  let detailUnsubscribe = null;
  let stopPaymentPolling = false;

  const statusLabels = {
    awaiting_payment: ['Menunggu Pembayaran', 'status-awaiting_payment'],
    awaiting_confirmation: ['Menunggu Konfirmasi', 'status-awaiting_confirmation'],
    paid: ['Dibayar', 'status-paid'],
    processing: ['Diproses', 'status-processing'],
    shipped: ['Dikirim', 'status-shipped'],
    completed: ['Selesai', 'status-completed'],
    cancelled: ['Dibatalkan', 'status-cancelled'],
    expired: ['Kedaluwarsa', 'status-expired'],
    payment_failed: ['Pembayaran Gagal', 'status-payment_failed']
  };

  const setStatus = (message) => {
    if (pageStatus) pageStatus.textContent = message || '';
  };

  const formatOrderDate = (value) => {
    const ms = getCreatedAtMs(value);
    return ms ? new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : 'Tanggal belum tersedia';
  };

    const formatAddress = (shipping) => {
    const parts = [
      escapeHtml(shipping.address || ''),
      shipping.village ? `Kel./Desa ${escapeHtml(shipping.village)}` : '',
      shipping.district ? `Kec. ${escapeHtml(shipping.district)}` : '',
      shipping.city ? escapeHtml(shipping.city) : '',
      shipping.province ? escapeHtml(shipping.province) : '',
      shipping.postalCode ? escapeHtml(shipping.postalCode) : ''
    ].filter(Boolean);
    return parts.join(', ');
  };

  const getMapPoint = (shipping) => {
    const latitude = Number(shipping.latitude);
    const longitude = Number(shipping.longitude);
    const valid = shipping.latitude !== '' && shipping.longitude !== '' &&
      shipping.latitude !== null && shipping.longitude !== null &&
      shipping.latitude !== undefined && shipping.longitude !== undefined &&
      Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
      Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
    return valid ? { latitude, longitude } : null;
  };

  function updatePaymentCountdowns() {
    if (countdownInterval) clearInterval(countdownInterval);
    countdownInterval = null;
    if (!container.querySelector('[data-payment-countdown]')) return;
    const update = () => {
      container.querySelectorAll('[data-payment-countdown]').forEach((element) => {
        const remaining = Math.max(0, Number(element.dataset.paymentCountdown) - Date.now());
        const minutes = Math.floor(remaining / 60000);
        const seconds = Math.floor((remaining % 60000) / 1000);
        element.textContent = remaining
          ? `Selesaikan pembayaran dalam ${minutes}:${String(seconds).padStart(2, '0')}`
          : 'Batas pembayaran lewat; memeriksa pelepasan stok...';
      });
    };
    update();
    countdownInterval = setInterval(update, 1000);
  }

    function bindOrderActions(onAfter) {
    container.querySelectorAll('[data-pay-order]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        const result = await callMarketplaceApi('pay-again', { orderId: button.dataset.payOrder });
        if (!/^https:\/\//i.test(String(result.paymentUrl || ''))) throw new Error('Link pembayaran tidak valid.');
        window.location.href = result.paymentUrl;
      } catch (error) {
        console.error('[marketplace] gagal membuka pembayaran ulang:', error);
        setStatus(`Pembayaran gagal dibuka (${error.code || 'unknown'}): ${error.message}`);
        button.disabled = false;
      }
    }));

    container.querySelectorAll('[data-cancel-order]').forEach((button) => button.addEventListener('click', async () => {
      const confirmMessage = button.dataset.cancelMethod === 'COD'
        ? 'Batalkan pesanan COD ini? Stok akan dikembalikan.'
        : 'Batalkan pesanan ini dan lepaskan stok yang dicadangkan?';
      if (!(await uiConfirm({ message: confirmMessage }))) return;
      button.disabled = true;
      try {
        await callMarketplaceApi('cancel-order', { orderId: button.dataset.cancelOrder });
        setStatus('');
        if (onAfter) await onAfter();
      } catch (error) {
        console.error('[marketplace] gagal membatalkan pesanan:', error);
        setStatus(`Pembatalan gagal (${error.code || 'unknown'}): ${error.message}`);
        button.disabled = false;
      }
    }));

    container.querySelectorAll('[data-confirm-received]').forEach((button) => button.addEventListener('click', () => {
      showConfirm({
        title: 'Pesanan sudah diterima?',
        message: 'Pastikan barang sudah sampai dan sesuai. Setelah dikonfirmasi, pesanan ditandai selesai dan kamu bisa memberi ulasan.',
        confirmText: 'Ya, sudah diterima',
        cancelText: 'Belum',
        tone: 'warning',
        onConfirm: async () => {
          button.disabled = true;
          try {
            await callMarketplaceApi('confirm-received', { orderId: button.dataset.confirmReceived });
            setStatus('');
            showToast('Terima kasih! Pesanan ditandai selesai. Yuk beri ulasan.', 'success');
            if (onAfter) await onAfter();
          } catch (error) {
            console.error('[marketplace] gagal konfirmasi pesanan diterima:', error);
            setStatus(`Konfirmasi gagal (${error.code || 'unknown'}): ${error.message}`);
            button.disabled = false;
          }
        }
      });
    }));
  }

  /* =====================================================================
   * MODE DETAIL  →  pesanan.html?orderId=MM-xxxxxx-xxxxxx
   * Hanya menampilkan satu pesanan (mis. setelah kembali dari DOKU).
   * ===================================================================== */
  function getBanner(order) {
    const status = order.status;
    const paid = order.paymentStatus === 'PAID';
    const isCod = order.paymentMethod === 'COD';
        if (order.isFreeClaim) {
      const freeBanners = {
        awaiting_confirmation: { tone: 'pending', icon: 'schedule', title: 'Klaim diterima', text: 'Klaim diterima, menunggu konfirmasi admin lewat WhatsApp.' },
        processing: { tone: 'info', icon: 'inventory_2', title: 'Klaim sedang diproses', text: 'Admin sedang menyiapkan produk gratismu.' },
        shipped: { tone: 'info', icon: 'local_shipping', title: 'Produk gratis dikirim', text: 'Setelah barang sampai, tekan "Pesanan Diterima".' },
        completed: { tone: 'success', icon: 'task_alt', title: 'Klaim selesai', text: 'Terima kasih! Jangan lupa beri ulasan untuk produk ini.' },
        cancelled: { tone: 'neutral', icon: 'cancel', title: 'Klaim dibatalkan', text: 'Klaim dibatalkan dan stok sudah dikembalikan.' },
        expired: { tone: 'danger', icon: 'timer_off', title: 'Klaim kedaluwarsa', text: 'Admin tidak mengonfirmasi klaim dalam 24 jam. Stok sudah dilepas.' }
      };
      if (freeBanners[status]) return freeBanners[status];
    }
    if (isCod && status === 'awaiting_confirmation') {
      return { tone: 'pending', icon: 'schedule', title: 'Menunggu konfirmasi admin', text: `Pesanan COD diterima. Admin akan mengonfirmasi lewat WhatsApp. Siapkan uang tunai sebesar ${formatCurrency(order.totalAmount || 0)}.` };
    }
    if (isCod && status === 'processing') {
      return { tone: 'info', icon: 'inventory_2', title: 'Pesanan sedang diproses', text: 'Admin sedang menyiapkan pesanan. Pembayaran tunai dilakukan saat barang sampai.' };
    }
    if (isCod && status === 'shipped') {
      return { tone: 'info', icon: 'local_shipping', title: 'Pesanan diantar', text: 'Bayar tunai ke kurir saat barang sampai. Admin akan menandai pesanan selesai setelah uang diterima.' };
    }
    if (isCod && status === 'completed') {
      return { tone: 'success', icon: 'task_alt', title: 'Pesanan selesai', text: 'Pembayaran tunai diterima, pesanan selesai.' };
    }
    if (isCod && status === 'cancelled') {
      return { tone: 'neutral', icon: 'cancel', title: 'Pesanan dibatalkan', text: 'Pesanan COD dibatalkan dan stok telah dikembalikan.' };
    }
    if (isCod && status === 'expired') {
      return { tone: 'danger', icon: 'timer_off', title: 'Konfirmasi COD kedaluwarsa', text: 'Admin tidak mengonfirmasi pesanan dalam 24 jam. Stok telah dilepas.' };
    }
    if (status === 'awaiting_payment') {
      return { tone: 'pending', icon: 'schedule', title: 'Menunggu pembayaran', text: 'Kami sedang memeriksa pembayaran Anda. Jika sudah membayar, halaman ini akan diperbarui otomatis.' };
    }
    if (status === 'paid') {
      return { tone: 'success', icon: 'check_circle', title: 'Pembayaran berhasil', text: 'Terima kasih! Pesanan Anda sudah dibayar dan menunggu diproses admin.' };
    }
    if (status === 'processing') {
      return { tone: 'info', icon: 'inventory_2', title: 'Pesanan sedang diproses', text: 'Admin sedang menyiapkan barang Anda.' };
    }
        if (status === 'shipped') {
      return { tone: 'info', icon: 'local_shipping', title: 'Pesanan dikirim', text: (order.trackingNumber ? 'Pesanan sedang dalam perjalanan. Cek nomor resi di bawah. ' : 'Pesanan sedang dalam perjalanan. ') + 'Setelah barang sampai, tekan "Pesanan Diterima".' };
    }
    if (status === 'completed') {
      return { tone: 'success', icon: 'task_alt', title: 'Pesanan selesai', text: 'Pesanan sudah diterima. Terima kasih sudah berbelanja! Jangan lupa beri ulasan untuk barang yang kamu beli.' };
    }
    if (status === 'cancelled') {
      return { tone: 'neutral', icon: 'cancel', title: 'Pesanan dibatalkan', text: paid ? 'Pesanan dibatalkan. Refund diproses manual oleh admin; hubungi admin untuk info lebih lanjut.' : 'Pesanan ini dibatalkan dan stok sudah dilepas.' };
    }
    if (status === 'expired') {
      return { tone: 'danger', icon: 'timer_off', title: 'Pembayaran kedaluwarsa', text: paid ? 'Pembayaran diterima setelah batas waktu. Hubungi admin untuk pemeriksaan.' : 'Batas waktu pembayaran terlewati. Silakan checkout ulang dari keranjang.' };
    }
    if (status === 'payment_failed') {
      return { tone: 'danger', icon: 'error', title: 'Pembayaran gagal', text: 'Pembayaran tidak berhasil. Silakan checkout ulang dari keranjang.' };
    }
    return { tone: 'neutral', icon: 'info', title: 'Status sedang diperiksa', text: 'Hubungi admin jika status tidak kunjung berubah.' };
  }

    const reviewDrafts = new Map();   // draft ulasan agar tidak hilang saat tampilan dirender ulang
  let currentOrder = null;
  let orderReviews = new Map();     // productId -> ulasan
  let reviewsUnsubscribe = null;

  const starsText = (count) => '★'.repeat(count) + '☆'.repeat(5 - count);

  function renderReviewSection(order) {
    if (order.status !== 'completed') return '';
    const items = (Array.isArray(order.items) ? order.items : []).filter((item) => item.productId);
    if (!items.length) return '';

    const rows = items.map((item) => {
      const productId = String(item.productId);
      const review = orderReviews.get(productId);
      const image = safeMarketplaceImageUrl(item.image);
      const thumb = image
        ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.name || 'Produk')}" />`
        : '<span class="order-line-fallback">G</span>';
      const head = `<div class="review-item-head">${thumb}<strong>${escapeHtml(item.name || 'Produk')}</strong></div>`;

      if (review) {
        const rating = Math.max(1, Math.min(5, Number(review.rating) || 1));
        return `<div class="review-item">${head}<div class="review-done">
          <span class="review-stars-static" aria-label="Rating ${rating} dari 5">${starsText(rating)}</span>
          <p>${escapeHtml(review.comment || '(tanpa komentar)')}</p>
          <small>Ulasan terkirim ${escapeHtml(formatOrderDate(review.createdAt))}</small>
        </div></div>`;
      }

      const draft = reviewDrafts.get(productId) || { rating: 0, comment: '' };
      const stars = [1, 2, 3, 4, 5].map((n) =>
        `<button type="button" class="review-star ${n <= draft.rating ? 'is-on' : ''}" data-star="${n}" aria-label="${n} bintang">★</button>`
      ).join('');
      return `<div class="review-item">${head}
        <form class="review-form" data-review-form="${escapeHtml(productId)}">
          <div class="review-stars" role="group" aria-label="Pilih rating">${stars}</div>
          <textarea data-review-comment maxlength="500" placeholder="Ceritakan kondisi barang, kesesuaian dengan deskripsi, dan pengalamanmu...">${escapeHtml(draft.comment)}</textarea>
          <div class="review-form-foot">
            <small data-review-count>${draft.comment.length}/500</small>
            <button class="btn btn-primary" type="submit">Kirim ulasan</button>
          </div>
          <p class="commerce-error" data-review-error></p>
        </form></div>`;
    }).join('');

    return `<section class="order-detail-card" id="ulasan"><h3>Ulasan produk</h3>
      <p class="muted" style="margin:0 0 6px;font-size:14px;">Bagikan pengalamanmu agar pembeli lain terbantu. Ulasan akan tampil di beranda.</p>
      ${rows}</section>`;
  }

  function bindReviewHandlers() {
    container.addEventListener('click', (event) => {
      const star = event.target.closest('[data-star]');
      const form = star ? star.closest('[data-review-form]') : null;
      if (!form) return;
      const productId = form.dataset.reviewForm;
      const rating = Number(star.dataset.star);
      const draft = reviewDrafts.get(productId) || { rating: 0, comment: '' };
      reviewDrafts.set(productId, { ...draft, rating });
      form.querySelectorAll('[data-star]').forEach((button) => button.classList.toggle('is-on', Number(button.dataset.star) <= rating));
      const errorEl = form.querySelector('[data-review-error]');
      if (errorEl) errorEl.textContent = '';
    });

    container.addEventListener('input', (event) => {
      const area = event.target.closest('[data-review-comment]');
      const form = area ? area.closest('[data-review-form]') : null;
      if (!form) return;
      const productId = form.dataset.reviewForm;
      const draft = reviewDrafts.get(productId) || { rating: 0, comment: '' };
      reviewDrafts.set(productId, { ...draft, comment: area.value });
      const counter = form.querySelector('[data-review-count]');
      if (counter) counter.textContent = `${area.value.length}/500`;
    });

    container.addEventListener('submit', async (event) => {
      const form = event.target.closest('[data-review-form]');
      if (!form) return;
      event.preventDefault();
      const productId = form.dataset.reviewForm;
      const draft = reviewDrafts.get(productId) || { rating: 0, comment: '' };
      const errorEl = form.querySelector('[data-review-error]');
      const button = form.querySelector('button[type="submit"]');
      if (draft.rating < 1) {
        if (errorEl) errorEl.textContent = 'Pilih rating bintang 1-5 dulu.';
        return;
      }
      button.disabled = true;
      button.textContent = 'Mengirim...';
      if (errorEl) errorEl.textContent = '';
      try {
        await callMarketplaceApi('submit-review', {
          orderId: requestedOrderId,
          productId,
          rating: draft.rating,
          comment: draft.comment.trim()
        });
        reviewDrafts.delete(productId);
        showToast('Ulasan terkirim. Terima kasih!', 'success');
        // Tampilan diperbarui otomatis oleh listener ulasan.
      } catch (error) {
        console.error('[marketplace] gagal mengirim ulasan:', error);
        if (errorEl) errorEl.textContent = error.message || 'Ulasan gagal dikirim.';
        button.disabled = false;
        button.textContent = 'Kirim ulasan';
      }
    });
  }

  function renderOrderDetail(order) {
    const [label, badgeClass] = statusLabels[order.status] || ['Status diperiksa admin', 'status-error'];
    const banner = getBanner(order);
    const items = Array.isArray(order.items) ? order.items : [];
    const shipping = order.shippingAddress || {};
    const point = getMapPoint(shipping);
    const canPay = order.status === 'awaiting_payment' && Number(order.paymentExpiresAt || 0) > Date.now();
    const history = Array.isArray(order.statusHistory) ? [...order.statusHistory].sort((a, b) => Number(a.at || 0) - Number(b.at || 0)) : [];

    if (titleEl) titleEl.textContent = 'Detail Pesanan';

    const itemsMarkup = items.map((item) => {
      const image = safeMarketplaceImageUrl(item.image);
      const thumb = image
        ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.name || 'Produk')}" />`
        : '<span class="order-line-fallback">G</span>';
      const name = item.productId
        ? `<a href="${getProductDetailUrl(item.productId)}">${escapeHtml(item.name || 'Produk')}</a>`
        : `<strong>${escapeHtml(item.name || 'Produk')}</strong>`;
      return `<div class="order-line">${thumb}<div class="order-line-info">${name}<small>${order.isFreeClaim ? 'GRATIS' : formatCurrency(item.unitPrice || 0)} × ${Math.max(1, Number(item.qty || 1))}</small></div><strong>${order.isFreeClaim ? 'GRATIS' : formatCurrency(item.subtotal || 0)}</strong></div>`;
    }).join('') || '<p class="muted">Rincian barang tidak tersedia.</p>';

    const historyMarkup = history.length
      ? `<ol class="order-timeline">${history.map((entry) => {
          const [entryLabel] = statusLabels[entry.status] || [entry.status || '-'];
          return `<li><strong>${escapeHtml(entryLabel)}</strong><small>${escapeHtml(formatOrderDate(entry.at))}</small></li>`;
        }).join('')}</ol>`
      : '<p class="muted">Belum ada riwayat status.</p>';

    const isCod = order.paymentMethod === 'COD';
        const isFreeClaim = order.isFreeClaim === true;
    const paymentLabel = isFreeClaim ? 'Gratis' : isCod
      ? order.paymentStatus === 'PAID' ? 'Lunas (tunai)' : order.paymentStatus === 'COD_PENDING' ? 'Bayar saat barang sampai' : 'Belum dibayar'
      : order.paymentStatus === 'PAID' ? 'Lunas' : order.paymentStatus === 'EXPIRED' ? 'Kedaluwarsa' : order.paymentStatus === 'FAILED' ? 'Gagal' : 'Belum dibayar';
    const methodLabel = isFreeClaim ? 'Gratis (Klaim)' : isCod ? 'COD (Bayar di Tempat)' : 'DOKU';
    const canCancelCod = isCod && ['awaiting_confirmation', 'processing'].includes(order.status);
    const courier = String(order.courier || '').trim();
    const trackingNumber = String(order.trackingNumber || '').trim();
    const hasCourier = Boolean(courier && courier !== '-');
    const hasTrackingNumber = Boolean(trackingNumber && trackingNumber !== '-');

    container.innerHTML = `
      <div class="order-banner tone-${banner.tone}" role="status">
        <span class="material-symbols-outlined" aria-hidden="true">${banner.icon}</span>
        <div>
          <h3>${escapeHtml(banner.title)}</h3>
          <p>${escapeHtml(banner.text)}</p>
          ${canPay ? `<p class="commerce-payment-countdown" data-payment-countdown="${Number(order.paymentExpiresAt)}" style="margin-top:6px;font-weight:700;"></p>` : ''}
        </div>
      </div>

      <div class="order-detail-head">
        <div>
          <strong>${escapeHtml(order.orderCode || order.id)}</strong>
          <small>Dipesan ${escapeHtml(formatOrderDate(order.createdAt))}</small>
        </div>
        <span class="commerce-status ${badgeClass}">${escapeHtml(label)}</span>
      </div>

      <div class="order-detail-grid">
        <div>
          <section class="order-detail-card">
            <h3>Barang dipesan</h3>
            ${itemsMarkup}
            <div style="margin-top:10px;">
              <div class="order-sum-row"><span>Subtotal</span><span>${formatCurrency(order.subtotal || 0)}</span></div>
              <div class="order-sum-row"><span>Ongkos kirim</span><span>${formatCurrency(order.shippingFee || 0)}</span></div>
              ${Number(order.codFee) ? `<div class="order-sum-row"><span>Biaya COD</span><span>${formatCurrency(order.codFee)}</span></div>` : ''}
                            <div class="order-sum-row is-total"><span>Total</span><span>${isFreeClaim ? 'GRATIS' : formatCurrency(order.totalAmount || 0)}</span></div>
            </div>
          </section>
          ${renderReviewSection(order)}
          <section class="order-detail-card">
            <h3>Riwayat status</h3>
            ${historyMarkup}
          </section>
        </div>

        <div>
          <section class="order-detail-card">
            <h3>Pembayaran</h3>
            <ul class="order-meta-list">
              <li><span>Status bayar</span><strong>${escapeHtml(paymentLabel)}</strong></li>
              ${order.paidAt ? `<li><span>Dibayar pada</span><strong>${escapeHtml(formatOrderDate(order.paidAt))}</strong></li>` : ''}
              <li><span>Metode</span><strong>${escapeHtml(methodLabel)}</strong></li>
            </ul>
          </section>
          <section class="order-detail-card">
            <h3>Alamat pengiriman</h3>
            <address class="order-address">
              <strong>${escapeHtml(shipping.recipientName || '-')}</strong><br>
              ${escapeHtml(shipping.phone || '-')}<br>
              ${formatAddress(shipping) || 'Alamat belum tersedia'}
              ${shipping.note ? `<br><em>Catatan: ${escapeHtml(shipping.note)}</em>` : ''}
            </address>
            ${point ? `<div class="order-detail-map"><iframe title="Lokasi pengiriman" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${point.latitude},${point.longitude}&z=16&output=embed"></iframe></div><p style="margin:8px 0 0;"><a href="https://www.google.com/maps/search/?api=1&query=${point.latitude},${point.longitude}" target="_blank" rel="noopener noreferrer">Lihat di Google Maps</a></p>` : ''}
          </section>
          ${hasCourier || hasTrackingNumber ? `<section class="order-detail-card"><h3>Pengiriman</h3><ul class="order-meta-list">${hasCourier ? `<li><span>Kurir</span><strong>${escapeHtml(courier)}</strong></li>` : ''}${hasTrackingNumber ? `<li><span>No. resi</span><strong>${escapeHtml(trackingNumber)}</strong></li>` : ''}</ul></section>` : ''}
        </div>
      </div>

      <div class="order-detail-actions">
              ${order.status === 'shipped' && (!isCod || order.isFreeClaim) ? `<button class="btn btn-primary" type="button" data-confirm-received="${escapeHtml(order.id)}">Pesanan Diterima</button>` : ''}
        ${canPay ? `<button class="btn btn-primary" type="button" data-pay-order="${escapeHtml(order.id)}">Bayar Sekarang</button><button class="btn btn-secondary" type="button" data-cancel-order="${escapeHtml(order.id)}">Batalkan Pesanan</button>` : ''}
        ${canCancelCod ? `<button class="btn btn-secondary" type="button" data-cancel-order="${escapeHtml(order.id)}" data-cancel-method="COD">Batalkan Pesanan</button>` : ''}
        <a class="btn btn-secondary" href="chat.html?orderId=${encodeURIComponent(order.id)}">Tanya Admin</a>
        <a class="btn btn-soft" href="pesanan.html">Lihat semua pesanan</a>
        <a class="btn btn-soft" href="beli.html">Lanjut belanja</a>
      </div>
    `;

    bindOrderActions(null); // onSnapshot yang memperbarui tampilan setelah batal
    updatePaymentCountdowns();
  }

  async function runDetailMode() {
    if (eyebrowEl) eyebrowEl.textContent = 'Pesanan';
    if (titleEl) titleEl.textContent = 'Detail Pesanan';
    if (backEl) backEl.classList.add('is-visible');
    container.innerHTML = '<p class="muted">Memuat detail pesanan...</p>';

    // Lepas reservasi kedaluwarsa lebih dulu (gagal pun tidak masalah).
    try {
      await callMarketplaceApi('release-expired-reservations');
    } catch (error) {
      console.error('[marketplace] gagal melepas reservasi kedaluwarsa:', error);
    }

    const orderRef = doc(db, 'marketplace_orders', requestedOrderId);
    let firstSnapshot = true;

    detailUnsubscribe = onSnapshot(orderRef, (snapshot) => {
      if (!snapshot.exists()) {
        container.innerHTML = '<div class="commerce-empty">Pesanan tidak ditemukan. <a href="pesanan.html">Lihat semua pesanan</a></div>';
        return;
      }
      const order = { id: snapshot.id, ...snapshot.data() };
      if (order.userId && order.userId !== userId) {
        container.innerHTML = '<div class="commerce-empty">Pesanan ini bukan milik akun Anda. <a href="pesanan.html">Lihat pesanan saya</a></div>';
        return;
      }
      if (firstSnapshot) {
        firstSnapshot = false;
        setStatus('');
      }
            currentOrder = order;
      renderOrderDetail(order);
    }, (error) => {
      console.error('[marketplace] gagal memuat detail pesanan:', error);
      setStatus(`Gagal memuat pesanan (${error?.code || 'unknown'}).`);
      container.innerHTML = '<p class="commerce-error">Detail pesanan gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>';
    });

        bindReviewHandlers();
    reviewsUnsubscribe = onSnapshot(
      query(collection(db, 'marketplace_reviews'), where('orderId', '==', requestedOrderId)),
      (snapshot) => {
        orderReviews = new Map(snapshot.docs.map((reviewDoc) => [String(reviewDoc.data().productId), { id: reviewDoc.id, ...reviewDoc.data() }]));
        if (currentOrder) renderOrderDetail(currentOrder);
      },
      (error) => console.error('[marketplace] gagal memuat ulasan pesanan:', error)
    );

    // Setelah kembali dari DOKU, webhook bisa tiba beberapa detik kemudian.
    (async () => {
      const initialSnapshot = await getDoc(orderRef);
      if (initialSnapshot.exists() && initialSnapshot.data()?.paymentMethod === 'COD') return;
      for (let attempt = 0; attempt < 4 && !stopPaymentPolling; attempt += 1) {
        try {
          const result = await callMarketplaceApi('check-payment', { orderId: requestedOrderId });
          if (result.order && result.order.status !== 'awaiting_payment') break;
        } catch (error) {
          console.error('[marketplace] pemeriksaan pembayaran gagal:', error);
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      // Apa pun hasilnya, pastikan keranjang bersih dari barang yang sudah dibayar.
      await syncPaidCart();
    })();
  }

  /* =====================================================================
   * MODE DAFTAR  →  pesanan.html (tanpa parameter)
   * ===================================================================== */
  let orders = [];
   let orderPage = 1;
   const ORDER_PAGE_SIZE = 8;

  const renderOrderList = () => {
     const page = paginateUserItems(container, orders, orderPage, ORDER_PAGE_SIZE, goToOrderPage, 'pesanan');
     orderPage = page.page;
    if (!orders.length) {
      container.innerHTML = '<div class="commerce-empty">Belum ada pesanan. <a href="beli.html">Pilih barang dari katalog</a>.</div>';
      return;
    }
     container.innerHTML = page.items.map((order) => {
      const [label, badgeClass] = statusLabels[order.status] || ['Status diperiksa admin', 'status-error'];
      const items = Array.isArray(order.items) ? order.items : [];
      const shipping = order.shippingAddress || {};
      const courier = String(order.courier || '').trim();
      const trackingNumber = String(order.trackingNumber || '').trim();
      const hasCourier = Boolean(courier && courier !== '-');
      const hasTrackingNumber = Boolean(trackingNumber && trackingNumber !== '-');
      const point = getMapPoint(shipping);
      const mapUrl = point ? `https://www.google.com/maps/search/?api=1&query=${point.latitude},${point.longitude}` : '';
      const canPay = order.status === 'awaiting_payment' && Number(order.paymentExpiresAt || 0) > Date.now();
      const isCod = order.paymentMethod === 'COD';
      const paymentLabel = order.isFreeClaim ? 'Gratis' : isCod
  ? order.paymentStatus === 'PAID' ? 'Lunas (tunai)' : order.paymentStatus === 'COD_PENDING' ? 'Bayar saat barang sampai' : 'Belum dibayar'
  : order.paymentStatus === 'PAID' ? 'Lunas' : 'Belum dibayar';
      const canCancelCod = isCod && ['awaiting_confirmation', 'processing'].includes(order.status);
      const itemMarkup = items.map((item) => `<li>${escapeHtml(item.name || 'Produk')} × ${Math.max(1, Number(item.qty || 1))} <span>${order.isFreeClaim ? 'GRATIS' : formatCurrency(item.subtotal || 0)}</span></li>`).join('');
      return `<article class="commerce-panel commerce-order-card" data-order-id="${escapeHtml(order.id)}">
        <header class="commerce-order-header"><div><strong>${escapeHtml(order.orderCode || order.id)}</strong><p class="muted">${escapeHtml(formatOrderDate(order.createdAt))}</p></div><span class="commerce-status ${badgeClass}">${label}</span></header>
        <ul class="commerce-order-items">${itemMarkup}</ul>
        <div class="commerce-order-total"><span>Total</span><strong>${order.isFreeClaim ? 'GRATIS' : formatCurrency(order.totalAmount || 0)}</strong></div>
        <p class="muted">Metode: ${escapeHtml(order.isFreeClaim ? 'Gratis (Klaim)' : isCod ? 'COD (Bayar di Tempat)' : 'DOKU')} · ${escapeHtml(paymentLabel)}</p>
        ${canPay ? `<p class="commerce-payment-countdown" data-payment-countdown="${Number(order.paymentExpiresAt)}"></p>` : ''}
        <div class="commerce-order-shipping"><strong>Alamat pengiriman</strong><p>${escapeHtml(shipping.recipientName || '')} · ${escapeHtml(shipping.phone || '')}<br>${formatAddress(shipping)}${shipping.note ? `<br>Catatan: ${escapeHtml(shipping.note)}` : ''}</p>${mapUrl ? `<a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Lihat di Google Maps</a>` : ''}</div>
        ${hasCourier || hasTrackingNumber ? `<p class="commerce-tracking">${hasCourier ? `<strong>Kurir:</strong> ${escapeHtml(courier)}` : ''}${hasCourier && hasTrackingNumber ? ' · ' : ''}${hasTrackingNumber ? `<strong>No. resi:</strong> ${escapeHtml(trackingNumber)}` : ''}</p>` : ''}
                       <footer class="commerce-order-actions">
          <a class="btn btn-soft" href="pesanan.html?orderId=${encodeURIComponent(order.id)}">Lihat detail</a>
          ${order.status === 'shipped' && (!isCod || order.isFreeClaim) ? `<button class="btn btn-primary" type="button" data-confirm-received="${escapeHtml(order.id)}">Pesanan Diterima</button>` : ''}
          ${order.status === 'completed' ? `<a class="btn btn-primary" href="pesanan.html?orderId=${encodeURIComponent(order.id)}">Beri / lihat ulasan</a>` : ''}
          ${canPay ? `<button class="btn btn-primary" type="button" data-pay-order="${escapeHtml(order.id)}">Bayar Sekarang</button><button class="btn btn-secondary" type="button" data-cancel-order="${escapeHtml(order.id)}">Batalkan</button>` : ''}
          ${canCancelCod ? `<button class="btn btn-secondary" type="button" data-cancel-order="${escapeHtml(order.id)}" data-cancel-method="COD">Batalkan Pesanan</button>` : ''}
          <a class="btn btn-secondary" href="chat.html?orderId=${encodeURIComponent(order.id)}">Tanya Admin</a>
        </footer>
      </article>`;
    }).join('');
    bindOrderActions(loadOrders);
    updatePaymentCountdowns();
  };

  function goToOrderPage(page) {
    orderPage = page;
    renderOrderList();
  }

  async function loadOrders() {
    const snapshot = await getDocs(query(collection(db, 'marketplace_orders'), where('userId', '==', userId)));
    orders = snapshot.docs
      .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
      .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));
    renderOrderList();
  }

    async function runListMode() {
    if (eyebrowEl) eyebrowEl.textContent = 'Riwayat Pesanan';
    if (titleEl) titleEl.textContent = 'Pesanan Saya';
    if (backEl) backEl.classList.remove('is-visible');
    container.innerHTML = '<p class="muted">Memuat pesanan...</p>';
    try {
      await callMarketplaceApi('release-expired-reservations');
      await loadOrders();
      renderLcOrdersSection(container);

      // Pesanan "menunggu pembayaran" bisa saja sebenarnya sudah dibayar
      // (webhook terlambat). Cek ke DOKU lalu muat ulang bila statusnya berubah.
      const awaiting = orders
        .filter((order) => order.paymentMethod !== 'COD' && order.status === 'awaiting_payment' && Number(order.paymentExpiresAt || 0) > Date.now())
        .slice(0, 3);
      if (awaiting.length) {
        const results = await Promise.allSettled(awaiting.map((order) => callMarketplaceApi('check-payment', { orderId: order.id })));
        const changed = results.some((result) => result.status === 'fulfilled' && result.value?.order && result.value.order.status !== 'awaiting_payment');
        if (changed) {
          await syncPaidCart();
          await loadOrders();
        }
      }
    } catch (error) {
      console.error('[marketplace] gagal memuat pesanan:', error);
      setStatus(`Gagal memuat pesanan (${error.code || 'unknown'}): ${error.message}`);
      container.innerHTML = '<p class="commerce-error">Pesanan gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>';
    }
  }

  window.addEventListener('beforeunload', () => {
    stopPaymentPolling = true;
    if (countdownInterval) clearInterval(countdownInterval);
    if (detailUnsubscribe) detailUnsubscribe();
        if (reviewsUnsubscribe) reviewsUnsubscribe();
  }, { once: true });

  // Bersihkan keranjang dulu, lalu tampilkan halaman (hanya SATU kali).
  await syncPaidCart();
  if (isDetailMode) await runDetailMode();
  else await runListMode();
}

// Blok "Voucher Lapar Chicken" di halaman Pesanan Saya.
async function renderLcOrdersSection(container) {
  if (!LC_FEATURE_ENABLED) return;
  try {
    const result = await callMarketplaceApi('lc-my-vouchers');
    const vouchers = Array.isArray(result.vouchers) ? result.vouchers : [];
    const pending = Array.isArray(result.pending) ? result.pending : [];
    let section = document.querySelector('[data-lc-orders]');
    if (!vouchers.length && !pending.length) {
      if (section) section.remove();
      return;
    }
    if (!section) {
      section = document.createElement('section');
      section.setAttribute('data-lc-orders', '');
      section.style.marginBottom = '20px';
      container.insertAdjacentElement('beforebegin', section);
    }
    const fmt = (ms) => new Date(Number(ms)).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    const rows = [
      ...pending.map((o) => `<article class="commerce-panel" style="margin-bottom:10px;"><strong>${escapeHtml(o.productName)}</strong>
        <p class="muted">${formatCurrency(o.sellPrice)} · Menunggu pembayaran</p>
        <a class="btn btn-primary" href="${escapeHtml(o.paymentUrl)}">Bayar sekarang</a></article>`),
      ...vouchers.map((v) => {
        const label = v.status === 'REDEEMED' ? `Sudah dipakai ${fmt(v.redeemedAt)}` : v.expired ? 'Kedaluwarsa' : `Aktif sampai ${fmt(v.validUntil)}`;
        return `<article class="commerce-panel" style="margin-bottom:10px;"><strong>${escapeHtml(v.productName)}</strong>
          <p class="muted">Kode ${escapeHtml(v.code)} · ${formatCurrency(v.sellPrice)} · ${escapeHtml(label)}</p>
          <a class="btn btn-soft" href="lapar-chicken.html">${v.status === 'ACTIVE' && !v.expired ? 'Lihat QR voucher' : 'Lihat detail'}</a></article>`;
      })
    ];
    section.innerHTML = `<h3 style="margin:0 0 10px;">Mantan x Lapar Chicken (Beta)</h3>${rows.join('')}`;
  } catch (error) {
    console.warn('[marketplace] voucher Lapar Chicken tidak dimuat di pesanan:', error?.message || error);
  }
}

async function renderProductsForBuyer() {
  const container = document.querySelector('[data-buyer-list]');
  if (!container) return;

  container.innerHTML = renderBuyerProductsLoadingState();
  bindAddToCartButtons(container);

  let latestItems = [];
  const renderFromItems = (items) => {
    const visibleItems = normalizeMarketplaceProducts(
      [...items].sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt))
    );

    if (!visibleItems.length) {
      container.innerHTML = window.__marketplaceProductsError
        ? marketplaceLoadErrorMarkup()
        : `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <p>Belum ada barang yang tersedia saat ini.</p>
        </div>
      `;
      return;
    }

    const controls = container.closest('.panel') || document;
    const search = (controls.querySelector('[data-product-search]')?.value || '').trim().toLocaleLowerCase('id');
    const category = controls.querySelector('[data-product-category]')?.value || 'all';
    const status = controls.querySelector('[data-product-status]')?.value || 'all';
    const filteredItems = visibleItems.filter((item) =>
      (!search || item.name.toLocaleLowerCase('id').includes(search)) &&
      (category === 'all' || item.category === category) &&
      (status === 'all' || item.status === status)
    );

    container.innerHTML = `${marketplaceLoadErrorMarkup(visibleItems.length > 0)}${filteredItems.length ? filteredItems.map((normalized) => {
      const imageMarkup = normalized.imageUrl ? `<img src="${normalized.imageUrl}" alt="${escapeHtml(normalized.name)}" style="width: 100%; height: 100%; object-fit: cover;" />` : normalized.image;
      const available = normalized.stock > 0;
      const chatHref = currentUser() ? getBuyerChatUrl(normalized.id, normalized.name) : 'login.html';
      return `
        <article class="mm-card">
          <a class="mm-card-media" href="${getProductDetailUrl(normalized.id)}" aria-label="Detail ${escapeHtml(normalized.name)}">
            ${imageMarkup}<span class="mm-card-chip">${escapeHtml(normalized.label)}</span>
          </a>
          <div class="mm-card-body">
            <div class="mm-card-price${normalized.isFree ? ' is-free' : ''}">${formatProductPrice(normalized)}</div>
            <h3 class="mm-card-title">${escapeHtml(normalized.name)}</h3>
            <span class="mm-card-stock ${normalized.stock === 0 ? 'is-out' : ''}">${normalized.stock > 0 ? `Stok: ${normalized.stock}` : 'Habis'}</span>
            <span class="condition">${escapeHtml(normalized.condition)}</span>
            <p class="product-desc desc-clamp" title="${escapeHtml(normalized.description)}">${escapeHtml(normalized.description)}</p>
            <div class="seller-row">
              <span>${escapeHtml(normalized.city)}</span>
              <span>Marketplace Mantan</span>
            </div>
            <div class="mm-card-actions">
              <a class="mm-card-btn" href="${getProductDetailUrl(normalized.id)}">Detail</a>
              ${available ? `<button class="mm-card-btn primary" type="button" data-add-cart="${escapeHtml(normalized.id)}">+ Keranjang</button><a class="mm-card-btn" href="${chatHref}">Chat admin</a>` : '<button class="mm-card-btn" type="button" disabled>Stok habis</button>'}
            </div>
          </div>
        </article>
      `;
    }).join('') : '<div class="empty-state" style="grid-column: 1 / -1;">Tidak ada produk yang cocok dengan pencarian dan filter.</div>'}`;
  };

  const reload = async () => {
    try {
      latestItems = await fetchProductsFromFirebase();
      renderFromItems(latestItems);
    } catch (error) {
      console.error('[marketplace] gagal memuat katalog pembeli:', error);
      window.__marketplaceProductsError = { code: error?.code || 'unknown', message: error?.message || 'Terjadi kesalahan saat membaca katalog.' };
      renderFromItems(latestItems);
    }
  };
  bindMarketplaceRetry(container, reload);
  document.querySelectorAll('[data-product-search], [data-product-category], [data-product-status]').forEach((control) => {
    control.addEventListener(control.matches('[data-product-search]') ? 'input' : 'change', () => renderFromItems(latestItems));
  });
  await reload();

  const productsQuery = collection(db, 'marketplace_products');
  const unsubscribe = onSnapshot(productsQuery, (snapshot) => {
    const currentlyDisplayedProducts = normalizeMarketplaceProducts(latestItems).length > 0;
    if (snapshot.metadata.fromCache && currentlyDisplayedProducts) return;

    const liveItems = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    console.log('[marketplace] produk dimuat:', liveItems.length);
    latestItems = liveItems;
    cacheMarketplaceProducts(liveItems);
    if (liveItems.length) {
      delete window.__marketplaceProductsError;
      delete window.__marketplaceProductsFromCache;
    } else if (!snapshot.metadata.fromCache) {
      delete window.__marketplaceProductsError;
      delete window.__marketplaceProductsFromCache;
    }
    renderFromItems(liveItems);
  }, (error) => {
    console.error('[marketplace] realtime buyer products gagal:', error);
    if (!normalizeMarketplaceProducts(latestItems).length) {
      window.__marketplaceProductsError = {
        code: error?.code || 'unknown',
        message: 'Katalog belum bisa dimuat. Periksa koneksi lalu coba lagi.'
      };
      renderFromItems(latestItems);
    }
  });

  window.__marketplaceBuyerProductsCleanup = unsubscribe;
}

function renderProfile() {
  const user = requireAuth();
  if (!user) return;

  const nameField = document.querySelector('#fullName');
  const usernameField = document.querySelector('#username');
  const emailField = document.querySelector('#email');
  const phoneField = document.querySelector('#phone');
  const bioField = document.querySelector('#bio');
  const shipping = user.shipping || {};

  if (nameField) nameField.value = user.name || '';
  if (usernameField) usernameField.value = user.username || (user.name || 'user').toLowerCase().replace(/\s+/g, '');
  if (emailField) emailField.value = user.email || '';
  if (phoneField) phoneField.value = user.phone || '';
  if (bioField) bioField.value = user.bio || '';

  // Field teks alamat. Provinsi/kota/kecamatan/kelurahan ditangani dropdown di bawah.
  const shippingFields = {
    recipientName: document.querySelector('[name="shippingRecipientName"]'),
    phone: document.querySelector('[name="shippingPhone"]'),
    address: document.querySelector('[name="shippingAddress"]'),
    postalCode: document.querySelector('[name="shippingPostalCode"]'),
    note: document.querySelector('[name="shippingNote"]'),
    latitude: document.querySelector('[name="shippingLatitude"]'),
    longitude: document.querySelector('[name="shippingLongitude"]')
  };
  Object.entries(shippingFields).forEach(([key, field]) => {
    if (field) field.value = shipping[key] ?? '';
  });
  if (shippingFields.recipientName && !shippingFields.recipientName.value) shippingFields.recipientName.value = user.name || '';
  if (shippingFields.phone && !shippingFields.phone.value) shippingFields.phone.value = user.phone || '';
  if (shippingFields.address && !shippingFields.address.value) shippingFields.address.value = user.address || '';
  if (shippingFields.latitude && !shippingFields.latitude.value && user.latitude !== undefined) shippingFields.latitude.value = user.latitude;
  if (shippingFields.longitude && !shippingFields.longitude.value && user.longitude !== undefined) shippingFields.longitude.value = user.longitude;

  const form = document.querySelector('[data-profile-form]');
  if (!form) return;

  const photoInput = form.querySelector('[name="profilePhoto"]');
  const photoPreview = form.querySelector('[data-profile-photo-preview]');
  const previewImage = photoPreview ? photoPreview.querySelector('img') : null;
  const fileNameLabel = form.querySelector('[data-profile-file-name]');
  const selectPhotoButton = form.querySelector('[data-profile-select-button]');
  const submitButton = form.querySelector('button[type="submit"]');

  const updateSelectedFileLabel = (file) => {
    if (!fileNameLabel) return;
    fileNameLabel.textContent = file ? `Terpilih: ${file.name}` : '';
  };

  const syncProfilePhotoPreview = (photoUrl) => {
    if (!photoPreview) return;
    const resolvedPhoto = photoUrl || getUserPhotoUrl(user);
    if (resolvedPhoto) {
      photoPreview.classList.add('has-photo');
      if (previewImage) {
        previewImage.src = resolvedPhoto;
        previewImage.hidden = false;
      }
    } else {
      photoPreview.classList.remove('has-photo');
      if (previewImage) previewImage.hidden = true;
    }
  };

  if (selectPhotoButton && photoInput) {
    selectPhotoButton.addEventListener('click', () => photoInput.click());
    photoInput.addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];

      if (!file) {
        updateSelectedFileLabel(null);
        return;
      }

      if (!file.type || !file.type.startsWith('image/')) {
        showPopup('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).', 'Format tidak didukung', 'error');
        photoInput.value = '';
        updateSelectedFileLabel(null);
        return;
      }

      if (file.size > PROFILE_PHOTO_MAX_SOURCE_BYTES) {
        showPopup('Ukuran foto maksimal 2 MB. Silakan pilih foto yang lebih kecil.', 'Foto terlalu besar', 'error');
        photoInput.value = '';
        updateSelectedFileLabel(null);
        return;
      }

      updateSelectedFileLabel(file);

      // Hanya preview; versi terkompresi dibuat oleh uploadProfilePhoto() saat submit.
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        const result = String(loadEvent.target?.result || '');
        if (result) syncProfilePhotoPreview(result);
      };
      reader.readAsDataURL(file);
    });
  }

  if (submitButton) {
    submitButton.style.position = 'relative';
    submitButton.style.zIndex = '2';
    submitButton.style.pointerEvents = 'auto';
  }

  updateSelectedFileLabel(photoInput && photoInput.files && photoInput.files[0] ? photoInput.files[0] : null);
  syncProfilePhotoPreview(getUserPhotoUrl(user));

  const shippingMapPreview = form.querySelector('[data-shipping-map-preview]');
  const shippingMapLink = form.querySelector('[data-shipping-map-link]');
  const shippingMapsUrl = form.querySelector('#shippingMapsUrl');
  const shippingStatus = form.querySelector('[data-shipping-completeness]');
  const shippingLocationStatus = form.querySelector('[data-shipping-location-status]');
  const parseMapsButton = form.querySelector('[data-parse-shipping-map]');
  const shippingLocationButton = form.querySelector('[data-use-shipping-location]');

  if (shippingMapsUrl && typeof shipping.mapsUrl === 'string' && /^https:\/\//i.test(shipping.mapsUrl)) {
    shippingMapsUrl.value = shipping.mapsUrl;
  }

  const getShippingCoordinates = () => {
    const latitudeText = String(shippingFields.latitude?.value || '').trim();
    const longitudeText = String(shippingFields.longitude?.value || '').trim();
    if (!latitudeText || !longitudeText) return null;
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);
    return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
      Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
      ? { latitude, longitude }
      : null;
  };

  // Dideklarasikan lebih dulu agar bisa dipakai callback dropdown wilayah.
  let addressPicker = null;

  const updateShippingPreview = () => {
    const coordinates = getShippingCoordinates();
    const addressComplete = Boolean(
      shippingFields.recipientName?.value.trim() &&
      shippingFields.phone?.value.trim() &&
      shippingFields.address?.value.trim() &&
      addressPicker?.isComplete() &&
      coordinates
    );

    if (shippingStatus) {
      shippingStatus.textContent = addressComplete ? 'Alamat lengkap' : 'Alamat belum lengkap';
      shippingStatus.classList.toggle('is-complete', addressComplete);
      shippingStatus.classList.toggle('is-incomplete', !addressComplete);
    }

    if (!coordinates) {
      if (shippingMapPreview) shippingMapPreview.innerHTML = '<div class="map-placeholder"><span class="material-symbols-outlined map-placeholder-icon">location_on</span></div>';
      if (shippingMapLink) shippingMapLink.hidden = true;
      return;
    }

    const { latitude, longitude } = coordinates;
    const mapUrl = `https://maps.google.com/maps?q=${latitude},${longitude}&z=16&output=embed`;
    if (shippingMapPreview) {
      shippingMapPreview.innerHTML = `<iframe title="Titik alamat pengiriman" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapUrl}"></iframe>`;
    }
    if (shippingMapLink) {
      shippingMapLink.href = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
      shippingMapLink.hidden = false;
      shippingMapLink.textContent = 'Buka di Google Maps';
    }
  };

  // Dropdown Kota/Kabupaten -> Kecamatan -> Kelurahan/Desa (khusus Kalimantan Selatan)
  addressPicker = bindKalselAddressSelects(form, shipping, updateShippingPreview);

  const parseGoogleMapsCoordinates = (rawValue) => {
    let url;
    try {
      url = new URL(rawValue);
    } catch (error) {
      return null;
    }
    if (url.protocol !== 'https:') return null;

    const candidate = url.searchParams.get('q') || url.searchParams.get('query') || url.searchParams.get('ll') || '';
    const queryMatch = candidate.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    const pathMatch = url.href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    const placeMatch = url.href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    const match = queryMatch || pathMatch || placeMatch;
    if (!match) return null;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    return { latitude, longitude };
  };

  const syncShippingCoordinates = (latitude, longitude, message = '') => {
    if (shippingFields.latitude) shippingFields.latitude.value = String(Number(latitude.toFixed(6)));
    if (shippingFields.longitude) shippingFields.longitude.value = String(Number(longitude.toFixed(6)));
    const canonicalUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
    if (shippingMapsUrl) shippingMapsUrl.value = canonicalUrl;
    if (shippingLocationStatus) shippingLocationStatus.textContent = message;
    updateShippingPreview();
  };

  [shippingFields.recipientName, shippingFields.phone, shippingFields.address, shippingFields.latitude, shippingFields.longitude].forEach((field) => {
    field?.addEventListener('input', updateShippingPreview);
  });

  parseMapsButton?.addEventListener('click', () => {
    const url = String(shippingMapsUrl?.value || '').trim();
    const coordinates = parseGoogleMapsCoordinates(url);
    if (!coordinates) {
      showPopup('Link Google Maps HTTPS tidak berisi koordinat yang valid.', 'Link tidak valid', 'error');
      return;
    }
    syncShippingCoordinates(coordinates.latitude, coordinates.longitude, 'Koordinat diambil dari link Google Maps.');
  });

  shippingLocationButton?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      showPopup('Browser Anda tidak mendukung pembacaan lokasi otomatis.', 'Lokasi tidak tersedia', 'error');
      return;
    }
    shippingLocationButton.disabled = true;
    if (shippingLocationStatus) shippingLocationStatus.textContent = 'Mencari lokasi...';
    navigator.geolocation.getCurrentPosition((position) => {
      syncShippingCoordinates(position.coords.latitude, position.coords.longitude, 'Lokasi berhasil dipakai.');
      shippingLocationButton.disabled = false;
    }, (error) => {
      console.error('[marketplace] gagal membaca lokasi pengiriman:', error);
      if (shippingLocationStatus) shippingLocationStatus.textContent = 'Gagal mengambil lokasi';
      showPopup('Tidak dapat mengambil lokasi. Izinkan akses lokasi atau isi koordinat manual.', 'Lokasi gagal', 'error');
      shippingLocationButton.disabled = false;
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  updateShippingPreview();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const file = photoInput && photoInput.files && photoInput.files[0] ? photoInput.files[0] : null;
    const userId = user.id || user.uid || auth.currentUser?.uid || '';
    const region = addressPicker ? addressPicker.getValues() : { province: KALSEL_PROVINCE, city: '', district: '', village: '' };

    // Kalau kelurahan dipilih "Lainnya", namanya wajib diketik.
    if (region.city && region.district && !region.village) {
      showPopup('Pilih kelurahan/desa, atau ketik namanya jika tidak ada di daftar.', 'Alamat belum lengkap', 'error');
      return;
    }

    // Mulai dari foto kanonik saat ini (satu field), jangan bawa field foto lama.
    let photoUrl = getUserPhotoUrl(user) || '';
    let photoThumbUrl = user.photoThumbUrl || '';
        let redirecting = false;
    const returnTo = getSafeReturnUrl();

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = 'Menyimpan...';
    }

    try {
      if (file) {
        photoUrl = await uploadProfilePhoto(file);
        photoThumbUrl = await createAvatarThumbDataUrl(photoUrl);
      } else if (photoUrl && !photoThumbUrl) {
        // Pengguna lama yang belum punya thumbnail: buat dari foto yang sudah ada.
        try { photoThumbUrl = await createAvatarThumbDataUrl(photoUrl); } catch (thumbError) { photoThumbUrl = ''; }
      }

      const { photo: _legacyPhoto, profilePhotoUrl: _legacyProfilePhotoUrl, avatarUrl: _legacyAvatarUrl, role: _legacyRole, ...restUser } = user;

      const street = shippingFields.address?.value.trim() || '';
      const coordinates = getShippingCoordinates();
      const fullLocation = [
        street,
        region.village && `Kel./Desa ${region.village}`,
        region.district && `Kec. ${region.district}`,
        region.city,
        region.city ? region.province : ''
      ].filter(Boolean).join(', ');

      const updatedUser = {
        ...restUser,
        name: formData.get('fullName') || user.name,
        username: formData.get('username') || user.username,
        email: formData.get('email') || user.email,
        phone: formData.get('phone') || user.phone,
        bio: formData.get('bio') || user.bio,
        city: region.city || '',
        address: street,
        location: fullLocation,
        latitude: coordinates ? coordinates.latitude : (user.latitude || ''),
        longitude: coordinates ? coordinates.longitude : (user.longitude || ''),
        shipping: {
          recipientName: shippingFields.recipientName?.value.trim() || '',
          phone: shippingFields.phone?.value.trim() || '',
          address: street,
          province: KALSEL_PROVINCE,
          city: region.city,
          district: region.district,
          village: region.village,
          postalCode: shippingFields.postalCode?.value.trim() || '',
          note: shippingFields.note?.value.trim() || '',
          latitude: coordinates?.latitude ?? '',
          longitude: coordinates?.longitude ?? '',
          mapsUrl: coordinates
            ? `https://www.google.com/maps/search/?api=1&query=${coordinates.latitude},${coordinates.longitude}`
            : '',
          updatedAt: Date.now()
        },
        photoUrl,
        photoThumbUrl
      };

      if (userId) {
        // Tulis field foto kanonik dan hapus field duplikat lama dari Firestore.
        await setDoc(doc(db, 'marketplace_users', userId), {
          ...updatedUser,
          photo: deleteField(),
          profilePhotoUrl: deleteField(),
          avatarUrl: deleteField(),
          role: deleteField()
        }, { merge: true });
      }

      const users = readStorage(STORAGE_KEYS.USERS, []);
      const index = users.findIndex((item) => (item.email || '').toLowerCase() === (user.email || '').toLowerCase() || (item.id || item.uid || '').toLowerCase() === (userId || '').toLowerCase());
      if (index >= 0) {
        users[index] = updatedUser;
      } else {
        users.push(updatedUser);
      }
      writeStorage(STORAGE_KEYS.USERS, users);
      setCurrentUser(updatedUser);
      hydrateUserProfileUI();
      syncProfilePhotoPreview(photoUrl);
                  const addressNowComplete = getShippingAddressFromUser(updatedUser).complete;
      if (returnTo && addressNowComplete) {
        // Datang dari halaman lain (mis. keranjang) dan alamat sudah lengkap: kembali ke sana.
        redirecting = true;
        showToast('Profil tersimpan. Mengembalikan Anda ke halaman sebelumnya...', 'success');
        setTimeout(() => { window.location.href = returnTo; }, 900);
      } else if (returnTo && !addressNowComplete) {
        // Datang dari halaman lain tapi alamat masih kurang: tetap di profil, beri tahu apa yang kurang.
        showPopup('Profil tersimpan, tetapi alamat pengiriman belum lengkap. Lengkapi nama penerima, HP, kota/kecamatan/kelurahan, alamat lengkap, dan titik peta agar bisa checkout.', 'Alamat belum lengkap', 'info');
      } else {
        showPopup('Profil berhasil diperbarui.', 'Berhasil', 'success');
      }
    } catch (error) {
      console.error('Update profile error:', error);
      showPopup(error.message || 'Gagal memperbarui profil. Silakan coba lagi.', 'Gagal', 'error');
        } finally {
      if (submitButton && !redirecting) {
        submitButton.disabled = false;
        submitButton.textContent = 'Simpan perubahan';
      }
    }
  });
}

function bindPasswordToggles() {
  const toggles = document.querySelectorAll('[data-password-toggle]');
  toggles.forEach((button) => {
    const wrapper = button.closest('.password-field');
    const input = wrapper ? wrapper.querySelector('input') : null;
    if (!input) return;

    button.addEventListener('click', () => {
      const isPasswordHidden = input.type === 'password';
      input.type = isPasswordHidden ? 'text' : 'password';
      button.textContent = isPasswordHidden ? '🙈' : '👁';
      button.setAttribute('aria-label', isPasswordHidden ? 'Sembunyikan password' : 'Tampilkan password');
      button.setAttribute('title', isPasswordHidden ? 'Sembunyikan password' : 'Tampilkan password');
    });
  });
}

function bindBrandScrollToTop() {
  const brandLinks = document.querySelectorAll('.brand');
  if (!brandLinks.length) return;

  brandLinks.forEach((link) => {
    link.addEventListener('click', (event) => {
      const currentPath = window.location.pathname;
      const isMarketplaceHome = currentPath.endsWith('/marketplace/index.html') || currentPath.endsWith('/marketplace/') || currentPath.endsWith('/marketplace');

      if (isMarketplaceHome) {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      event.preventDefault();
      window.location.href = 'index.html';
    });
  });
}

function bindHeaderActionsMenu() {
  const headerToggle = document.querySelector('.header-menu-toggle');
  const headerActions = document.querySelector('[data-header-actions]');
  const mobileMenuPanel = document.querySelector('[data-mobile-menu-panel]');
  if (!headerToggle) return;

  const syncState = (isOpen) => {
    headerToggle.classList.toggle('is-active', isOpen);
    headerToggle.setAttribute('aria-expanded', String(isOpen));
    if (headerActions) {
      headerActions.classList.toggle('is-open', isOpen);
    }
    if (mobileMenuPanel) {
      mobileMenuPanel.classList.toggle('is-open', isOpen);
    }
  };

  headerToggle.addEventListener('click', () => {
    const isOpen = !headerToggle.classList.contains('is-active');
    syncState(isOpen);
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    const clickedInsideMenu = mobileMenuPanel ? mobileMenuPanel.contains(target) : false;
    const clickedInsideActions = headerActions ? headerActions.contains(target) : false;
    if (!clickedInsideMenu && !clickedInsideActions && !headerToggle.contains(target)) {
      syncState(false);
    }
  });

  if (mobileMenuPanel) {
    mobileMenuPanel.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => syncState(false));
    });
  }
}

function bindBackButton() {
  const backButton = document.querySelector('[data-back-button]');
  if (!backButton) return;

  backButton.addEventListener('click', () => {
    if (document.referrer && document.referrer.startsWith(window.location.origin)) {
      window.history.back();
      return;
    }

    window.location.href = 'index.html';
  });
}

function renderProductGallery(images, name) {
  const gallery = document.querySelector('[data-detail-gallery]');
  if (!gallery) return;

  const validImages = (images || []).filter(Boolean);
  const fallback = `<div class="detail-slide active"><div class="detail-image-fallback">${escapeHtml(name?.charAt(0)?.toUpperCase() || 'G')}</div></div>`;

  if (!validImages.length) {
    gallery.innerHTML = fallback;
    return;
  }

  const slides = validImages.map((src, index) => `
    <div class="detail-slide ${index === 0 ? 'active' : ''}">
      <img src="${src}" alt="${escapeHtml(name || 'Gambar produk')}" />
    </div>
  `).join('');

  gallery.innerHTML = `
    <div class="detail-gallery-track">${slides}</div>
    <button class="detail-gallery-btn prev" type="button" aria-label="Gambar sebelumnya">‹</button>
    <button class="detail-gallery-btn next" type="button" aria-label="Gambar berikutnya">›</button>
    <div class="detail-gallery-dots">${validImages.map((_, index) => `<span class="detail-dot ${index === 0 ? 'active' : ''}" data-index="${index}"></span>`).join('')}</div>
  `;

  const slidesEls = gallery.querySelectorAll('.detail-slide');
  const dots = gallery.querySelectorAll('.detail-dot');
  let activeIndex = 0;

  const updateGallery = (nextIndex) => {
    activeIndex = (nextIndex + slidesEls.length) % slidesEls.length;
    slidesEls.forEach((slide, index) => slide.classList.toggle('active', index === activeIndex));
    dots.forEach((dot, index) => dot.classList.toggle('active', index === activeIndex));
  };

  gallery.querySelector('.detail-gallery-btn.prev')?.addEventListener('click', () => updateGallery(activeIndex - 1));
  gallery.querySelector('.detail-gallery-btn.next')?.addEventListener('click', () => updateGallery(activeIndex + 1));
  dots.forEach((dot) => {
    dot.addEventListener('click', () => updateGallery(Number(dot.dataset.index || 0)));
  });
}

/* =========================================================================
 * JUMLAH DILIHAT PRODUK
 * - Satu browser dihitung 1 view per produk per 30 menit.
 * - Berlaku untuk pengunjung login maupun tanpa login.
 * ========================================================================= */
const PRODUCT_VIEW_STORAGE_KEY = 'gamon_marketplace_viewed_products';
const PRODUCT_VIEW_WINDOW_MS = 30 * 60 * 1000;

function shouldCountProductView(productId) {
  const viewed = readStorage(PRODUCT_VIEW_STORAGE_KEY, {});
  const last = Number(viewed?.[productId] || 0);
  return !(last && Date.now() - last < PRODUCT_VIEW_WINDOW_MS);
}

function markProductViewed(productId) {
  try {
    const viewed = readStorage(PRODUCT_VIEW_STORAGE_KEY, {}) || {};
    const now = Date.now();
    Object.keys(viewed).forEach((key) => {
      if (now - Number(viewed[key] || 0) >= PRODUCT_VIEW_WINDOW_MS) delete viewed[key];
    });
    viewed[productId] = now;
    writeStorage(PRODUCT_VIEW_STORAGE_KEY, viewed);
  } catch (error) {
    // Penyimpanan browser bisa diblokir (mode privat); abaikan saja.
  }
}

async function fetchProductViews(productId) {
  try {
    const snapshot = await getDoc(doc(db, 'marketplace_product_stats', String(productId)));
    const value = snapshot.exists() ? Number(snapshot.data().views) : 0;
    return Number.isFinite(value) && value >= 0 ? value : 0;
  } catch (error) {
    console.warn('[marketplace] gagal membaca jumlah dilihat:', error);
    return null;
  }
}

// Mengembalikan jumlah dilihat terbaru, atau null jika gagal dibaca.
async function trackProductView(productId) {
  const id = String(productId || '');
  if (!id) return null;
  if (!shouldCountProductView(id)) return fetchProductViews(id);

  try {
    const response = await fetch('/api/marketplace?action=view-product', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: id }),
      keepalive: true
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok && result.success !== false) {
      markProductViewed(id);
      const views = Number(result.views);
      if (Number.isFinite(views) && views >= 0) return views;
    }
  } catch (error) {
    console.warn('[marketplace] gagal mencatat view produk:', error);
  }
  return fetchProductViews(id);
}

function formatViewCount(value) {
  return `Dilihat ${Number(value || 0).toLocaleString('id-ID')} kali`;
}

function finishProductLoading() {
  document.body.classList.remove('is-loading');
  document.body.removeAttribute('aria-busy');
}

function renderProductLoadError() {
  finishProductLoading();
  document.querySelectorAll('[data-buy-now], [data-chat-product]').forEach((el) => { el.hidden = true; });
  const layout = document.querySelector('.listing-layout');
  if (!layout) return;
  layout.innerHTML = `
    <div class="panel" role="alert" style="grid-column:1/-1;position:static;">
      <h3>Produk belum bisa dimuat</h3>
      <p class="muted" style="margin-top:8px;">Koneksi internet lambat atau terputus. Periksa koneksi lalu coba lagi.</p>
      <button class="btn btn-primary" type="button" data-product-retry style="margin-top:14px;">Coba lagi</button>
    </div>`;
  layout.querySelector('[data-product-retry]')?.addEventListener('click', () => window.location.reload());
}

async function renderProductDetail() {
  const page = document.body.dataset.page;
  if (page !== 'product.html' && page !== 'user-product.html') return;

  bindBackButton();
  document.body.classList.add('is-loading');
  document.body.setAttribute('aria-busy', 'true');

  const isUserPage = page === 'user-product.html';
  if (isUserPage) {
    const user = requireAuth();
    if (!user) return;
  }

  const params = new URLSearchParams(window.location.search);
  const productId = params.get('id');
  if (!productId) {
    showPopup('Produk tidak ditemukan.', 'Tidak ditemukan', 'error');
    window.location.href = 'index.html';
    return;
  }

  let product = null;
  let loadError = null;
  try {
    const snapshot = await withTimeout(
      getDoc(doc(db, 'marketplace_products', productId)),
      20000,
      'Memuat produk'
    );
    // id dokumen ikut disertakan supaya keranjang, chat, dan view memakai id yang benar.
    product = snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
  } catch (error) {
    loadError = error;
    console.error('[marketplace] gagal memuat detail produk:', error);
  }

  // Cache lokal hanya dipakai bila koneksi bermasalah (bukan bila produk memang sudah dihapus).
  if (!product && loadError) {
    const localProducts = readStorage(STORAGE_KEYS.PRODUCTS, productSeed);
    product = (Array.isArray(localProducts) ? localProducts : []).find((item) => String(item.id) === String(productId)) || null;
  }

  if (!product && loadError) {
    renderProductLoadError();
    return;
  }

  if (!product) {
    showPopup('Produk tidak ditemukan.', 'Tidak ditemukan', 'error');
    window.location.href = 'index.html';
    return;
  }

  const normalized = normalizeProduct(product);
  const isInactive = !normalized.active;
  // Produk nonaktif: halaman tetap bisa dibuka (link lama), tapi tidak bisa dibeli.
  if (isInactive) normalized.stock = 0;
  renderProductGallery(normalized.images || [normalized.imageUrl || normalized.image], normalized.name);

  const detailImage = document.querySelector('[data-detail-image]');
  if (detailImage) {
    const image = normalized.imageUrl ? `<img src="${normalized.imageUrl}" alt="${escapeHtml(normalized.name)}" style="width: 100%; height: 100%; object-fit: cover;" />` : normalized.image;
    detailImage.innerHTML = image;
  }

  const detailPrice = document.querySelector('[data-detail-price]');
  if (detailPrice) detailPrice.textContent = formatProductPrice(normalized);

  const detailCondition = document.querySelector('[data-detail-condition]');
  if (detailCondition) detailCondition.textContent = normalized.condition;

  const detailStatus = document.querySelector('[data-detail-status]');
  if (detailStatus) detailStatus.textContent = isInactive ? 'Tidak dijual' : normalized.stock > 0 ? 'Tersedia' : 'Terjual/Habis';
  const detailStock = document.querySelector('[data-detail-stock]');
  if (detailStock) detailStock.textContent = isInactive ? 'Tidak dijual' : normalized.stock > 0 ? `Stok: ${normalized.stock}` : 'Stok habis';

  const detailName = document.querySelector('[data-detail-name]');
  if (detailName) detailName.textContent = normalized.name;

  const detailDescription = document.querySelector('[data-detail-description]');
  if (detailDescription) {
    detailDescription.textContent = normalized.description;
    applyDescriptionClamp(detailDescription, 5);
  }

  const detailCategory = document.querySelector('[data-detail-category]');
  if (detailCategory) detailCategory.textContent = normalized.label;

  // Kota & alamat diambil dari data produk asli (tanpa bawaan "Jakarta").
  const rawCity = String(product.city || '').trim();
  const rawAddress = String(product.address || product.location || '').trim();

  const detailCity = document.querySelector('[data-detail-city]');
  if (detailCity) {
    detailCity.textContent = rawCity;
    detailCity.hidden = !rawCity;
  }

  const detailSeller = document.querySelector('[data-detail-seller]');
  if (detailSeller) detailSeller.textContent = 'Marketplace Mantan';

  const detailSellerInitial = document.querySelector('[data-detail-seller-initial]');
  if (detailSellerInitial) {
    detailSellerInitial.textContent = 'M';
    detailSellerInitial.classList.remove('has-photo');
  }

  const detailLocation = document.querySelector('[data-detail-location]');
  if (detailLocation) detailLocation.value = rawAddress || rawCity || '-';

  const detailMap = document.querySelector('[data-detail-map]');
  if (detailMap) {
    const latitude = Number(normalized.latitude || 0);
    const longitude = Number(normalized.longitude || 0);
    if (latitude && longitude) {
      const mapUrl = `https://maps.google.com/maps?q=${latitude},${longitude}&z=14&output=embed`;
      detailMap.innerHTML = `<iframe title="Lokasi produk" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${mapUrl}"></iframe>`;
    } else {
      detailMap.innerHTML = '<div class="map-placeholder">📍</div>';
    }
  }

  const detailStory = document.querySelector('[data-detail-story]');
  if (detailStory) {
    const storyLabel = (normalized.storyType || 'barang-kenangan').replace(/-/g, ' ');
    detailStory.textContent = storyLabel;
  }

  const detailSummary = document.querySelector('[data-detail-summary]');
  if (detailSummary) {
    const storySentence = normalized.storyNote ? `Cerita singkat: ${normalized.storyNote}. ` : '';
    detailSummary.value = `${storySentence}Barang ini termasuk kategori ${normalized.label}. Kondisi ${normalized.condition}. Dapat ditanyakan lebih lanjut melalui chat agar proses transaksi lebih aman.`;
  }

  const chatButton = document.querySelector('[data-chat-product]');
  if (chatButton) {
    const currentUserData = currentUser();
    const chatUrl = getBuyerChatUrl(normalized.id, normalized.name);

    chatButton.style.display = normalized.stock > 0 ? '' : 'none';
    chatButton.href = currentUserData ? chatUrl : getAuthTarget();
    chatButton.removeAttribute('aria-disabled');
    chatButton.removeAttribute('tabindex');
  }

  const quantityOutput = document.querySelector('[data-product-quantity]');
  const decreaseQuantity = document.querySelector('[data-product-quantity-step="-1"]');
  const increaseQuantity = document.querySelector('[data-product-quantity-step="1"]');
  let quantity = 1;
  const maxQty = normalized.isFree ? 1 : normalized.stock;
  const syncQuantity = () => {
    quantity = Math.max(1, Math.min(maxQty || 1, quantity));
    if (quantityOutput) quantityOutput.textContent = String(quantity);
    if (decreaseQuantity) decreaseQuantity.disabled = normalized.stock <= 0 || quantity <= 1;
    if (increaseQuantity) increaseQuantity.disabled = normalized.stock <= 0 || quantity >= maxQty || quantity >= 99;
  };
  decreaseQuantity?.addEventListener('click', () => { quantity -= 1; syncQuantity(); });
  increaseQuantity?.addEventListener('click', () => { quantity += 1; syncQuantity(); });
  syncQuantity();

  const addButton = document.querySelector('[data-add-to-cart]');
  const buyButton = document.querySelector('[data-buy-now]');
  if (addButton) addButton.hidden = normalized.isFree;
  [addButton, buyButton].forEach((button) => {
    if (!button) return;
    button.disabled = normalized.stock <= 0;
    if (normalized.stock <= 0) button.textContent = isInactive ? 'Tidak dijual' : 'Stok habis';
    else if (normalized.isFree) button.textContent = 'Klaim Gratis';
    button.addEventListener('click', () => {
      if (normalized.stock <= 0) return;
      if (!currentUser()) {
        window.location.href = getAuthTarget();
        return;
      }
      addProductToCart(normalized.id, quantity, button === buyButton);
    });
  });

  // Produk gratis yang sudah pernah diklaim: nonaktifkan tombol.
  if (normalized.isFree && normalized.stock > 0 && currentUser()) {
    waitForMarketplaceFirebaseUser().then(async (firebaseUser) => {
      if (!firebaseUser) return;
      const claimedIds = await getClaimedFreeProductIds(firebaseUser.uid);
      if (!claimedIds.has(String(normalized.id))) return;
      [addButton, buyButton].forEach((button) => {
        if (!button) return;
        button.disabled = true;
        button.textContent = 'Sudah diklaim';
      });
      if (increaseQuantity) increaseQuantity.disabled = true;
    }).catch((error) => console.warn('[marketplace] cek klaim gratis dilewati:', error));
  }

  // Semua data inti sudah terisi: matikan skeleton.
  finishProductLoading();

  // Jumlah dilihat: skeleton sendiri sampai angkanya datang (login maupun tanpa login).
  const viewsEl = document.querySelector('[data-detail-views-count]');
  const viewsTag = viewsEl ? viewsEl.closest('.views-tag') : null;
  trackProductView(productId).then((views) => {
    if (viewsEl && views !== null) viewsEl.textContent = formatViewCount(views);
    if (viewsTag) {
      viewsTag.classList.remove('sk');
      if (views === null) viewsTag.hidden = true;
    }
  }).catch(() => {
    if (viewsTag) {
      viewsTag.classList.remove('sk');
      viewsTag.hidden = true;
    }
  });
}

function handleSidebarState() {
  const current = document.body.dataset.page;
  const links = document.querySelectorAll('.sidebar nav a');
  links.forEach((link) => {
    const target = (link.getAttribute('href') || '').split('/').pop();
    if (current && target === current) {
      link.classList.add('active');
    }
  });
}

async function handleLogout() {
  try {
    await signOut(auth);
  } catch (error) {
    console.error('Logout gagal:', error);
  } finally {
    clearCurrentUser();
    const path = window.location.pathname;
    window.location.href = path === '/marketplace' || path.startsWith('/marketplace/')
      ? '/marketplace/'
      : '/index.html';
  }
}

function bindLogoutButtons() {
  const buttons = document.querySelectorAll('[data-logout-button]');
  buttons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      showConfirm({
        title: 'Keluar dari akun?',
        message: 'Anda akan keluar dari akun marketplace dan diarahkan kembali ke halaman utama.',
        confirmText: 'Keluar',
        cancelText: 'Batal',
        tone: 'warning',
        onConfirm: () => {
          handleLogout();
        }
      });
    });
  });
}
/* =========================================================================
 * JUAL BARANG (sisi user)
 * Koleksi: marketplace_sell_requests  |  Pengaturan lokasi: marketplace_settings/cod_location
 * Nama field HARUS sama dengan firestore.rules (requestCode, sellerName, sellerEmail,
 * sellerPhone, name, askingPrice, dst). Foto disimpan sebagai data URL di dokumen.
 * ========================================================================= */
const SELL_COLLECTION = 'marketplace_sell_requests';
const SELL_DEFAULT_MAPS_URL = 'https://maps.app.goo.gl/fFKAgcK87iMCH85e6';
const SELL_MAX_PHOTOS = 3;
const SELL_MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const SELL_MAX_PHOTO_CHARS = 190000; // rules: maksimal 200.000 karakter per foto
const SELL_MAX_ACTIVE_REQUESTS = 5;
const SELL_CATEGORIES = ['pakaian', 'aksesori', 'barang'];
const SELL_CONDITIONS = ['Baru', 'Seperti baru', 'Bekas, masih bagus', 'Bekas, ada cacat'];
const SELL_PHOTO_STEPS = [
  { targetWidth: 720, targetHeight: 720, quality: 0.65 },
  { targetWidth: 560, targetHeight: 560, quality: 0.55 },
  { targetWidth: 420, targetHeight: 420, quality: 0.45 },
  { targetWidth: 340, targetHeight: 340, quality: 0.4 }
];
const SELL_STATUS = {
  pending: { label: 'Menunggu tinjauan', hint: 'Pengajuanmu sudah masuk. Admin akan meninjau lalu menghubungimu lewat Chat Admin atau WhatsApp.' },
  approved: { label: 'Disetujui', hint: 'Pengajuan disetujui. Datang ke lokasi COD sesuai jadwal, barang dicek bersama lalu dibayar tunai.' },
  rejected: { label: 'Ditolak', hint: 'Pengajuan belum bisa kami terima. Lihat catatan admin di bawah atau tanya lewat Chat Admin.' },
  completed: { label: 'Selesai', hint: 'Transaksi selesai. Terima kasih sudah menjual barangmu!' },
  cancelled: { label: 'Dibatalkan', hint: 'Pengajuan ini dibatalkan.' }
};

async function sellCompressPhoto(file) {
  for (const step of SELL_PHOTO_STEPS) {
    const compressed = await prepareImageForUpload(file, step);
    const dataUrl = await fileToDataUrl(compressed);
    if (dataUrl.length <= SELL_MAX_PHOTO_CHARS) return dataUrl;
  }
  throw new Error(`Foto "${file.name}" terlalu detail untuk dikompres. Pilih foto lain.`);
}

function sellNormalizePhone(value) {
  const digits = String(value || '').replace(/[\s.\-()]/g, '');
  return /^(\+62|62|0)8\d{7,12}$/.test(digits) ? digits : '';
}

function sellBuildRequestCode() {
  return `JB-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

async function renderSellPage() {
  const user = requireAuth();
  if (!user) return;

  const form = document.querySelector('[data-sell-form]');
  const listEl = document.querySelector('[data-sell-list]');
  if (!form || !listEl) return;

  const firebaseUser = auth.currentUser || await waitForMarketplaceFirebaseUser();
  if (!firebaseUser) {
    window.location.href = getAuthTarget();
    return;
  }
  const userId = firebaseUser.uid;

  const statusEl = form.querySelector('[data-sell-status]');
  const submitBtn = form.querySelector('[data-sell-submit]');
  const picker = form.querySelector('[data-sell-photo-picker]');
  const addBtn = form.querySelector('[data-sell-photo-add]');
  const fileInput = form.querySelector('.sell-photo-input');
  const codEl = document.querySelector('[data-cod-location]');

  let photos = [];
  let requests = [];
  let requestsPage = 1;
  const REQUESTS_PAGE_SIZE = 10;
  let busy = false;

  const setStatus = (message, ok = false) => {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.classList.toggle('is-ok', Boolean(ok));
  };

  bindPriceFieldFormatting(form);
  const phoneField = form.querySelector('[name="contactPhone"]');
  if (phoneField && !phoneField.value) phoneField.value = user.phone || '';

  /* ---------- Lokasi COD (diatur admin) ---------- */
  const renderCod = (data) => {
    if (!codEl) return;
    const mapsUrl = /^https:\/\//i.test(String(data?.mapsUrl || '')) ? data.mapsUrl : SELL_DEFAULT_MAPS_URL;
    const address = String(data?.address || '').trim() || 'Alamat lengkap akan diinfokan admin. Lihat titik lokasi di Google Maps.';
    const hours = String(data?.hours || '').trim();
    const note = String(data?.note || '').trim();
    codEl.innerHTML = `<strong>Lokasi COD</strong>
      <p>${escapeHtml(address)}</p>
      ${hours ? `<p>Jam buka: ${escapeHtml(hours)}</p>` : ''}
      ${note ? `<p>${escapeHtml(note)}</p>` : ''}
      <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a>`;
  };
  renderCod(null);
  getDoc(doc(db, 'marketplace_settings', 'cod_location'))
    .then((snap) => renderCod(snap.exists() ? snap.data() : null))
    .catch((error) => console.error('[marketplace jual] gagal memuat lokasi COD:', error));

  /* ---------- Foto ---------- */
  const renderPhotos = () => {
    picker.querySelectorAll('.sell-photo-item').forEach((node) => node.remove());
    photos.forEach((photo, index) => {
      const item = document.createElement('div');
      item.className = 'sell-photo-item';
      item.innerHTML = `<img src="${escapeHtml(photo)}" alt="Foto ${index + 1}" /><button class="sell-photo-remove" type="button" data-sell-photo-remove="${index}" aria-label="Hapus foto ${index + 1}">&times;</button>`;
      picker.insertBefore(item, addBtn);
    });
    addBtn.disabled = photos.length >= SELL_MAX_PHOTOS;
  };

  addBtn.addEventListener('click', () => {
    if (!addBtn.disabled && !busy) fileInput.click();
  });

  picker.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-sell-photo-remove]');
    if (!remove) return;
    photos.splice(Number(remove.dataset.sellPhotoRemove), 1);
    renderPhotos();
  });

  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (!files.length) return;

    const slots = SELL_MAX_PHOTOS - photos.length;
    if (files.length > slots) showToast(`Maksimal ${SELL_MAX_PHOTOS} foto. Sisanya diabaikan.`, 'info');

    busy = true;
    addBtn.disabled = true;
    setStatus('Memproses foto...', true);
    try {
      for (const file of files.slice(0, slots)) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          showPopup(`"${file.name}" bukan JPG, PNG, atau WebP.`, 'Format tidak didukung', 'error');
          continue;
        }
        if (file.size > SELL_MAX_SOURCE_BYTES) {
          showPopup(`"${file.name}" lebih dari 5 MB. Pilih foto yang lebih kecil.`, 'Foto terlalu besar', 'error');
          continue;
        }
        photos.push(await sellCompressPhoto(file));
      }
      setStatus('');
    } catch (error) {
      console.error('[marketplace jual] kompres foto gagal:', error);
      setStatus('');
      showPopup(error.message || 'Foto gagal diproses.', 'Foto gagal', 'error');
    } finally {
      busy = false;
      renderPhotos();
    }
  });
  renderPhotos();

  /* ---------- Kirim pengajuan ---------- */
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;

    const data = new FormData(form);
    const name = String(data.get('itemName') || '').trim();
    const category = String(data.get('category') || '');
    const condition = String(data.get('condition') || '');
    const askingPrice = Math.trunc(Number(String(data.get('price') || '').replace(/\D/g, '')));
    const sellerPhone = sellNormalizePhone(data.get('contactPhone'));
    const description = String(data.get('description') || '').trim();
    const storyNote = String(data.get('storyNote') || '').trim();
    const visitPlan = String(data.get('visitPlan') || '').trim();
    const agreed = form.querySelector('[name="agree"]').checked;

    const fail = (message) => {
      setStatus(message);
      showPopup(message, 'Data belum lengkap', 'error');
    };

    if (name.length < 3 || name.length > 80) return fail('Nama barang harus 3–80 karakter.');
    if (!SELL_CATEGORIES.includes(category)) return fail('Pilih kategori yang valid.');
    if (!SELL_CONDITIONS.includes(condition)) return fail('Pilih kondisi yang valid.');
    if (!askingPrice || askingPrice < 1000 || askingPrice > 1000000000) return fail('Harga harapan harus antara Rp 1.000 dan Rp 1.000.000.000.');
    if (!sellerPhone) return fail('Nomor HP/WhatsApp tidak valid. Contoh: 08123456789.');
    if (description.length < 10 || description.length > 600) return fail('Deskripsi barang harus 10–600 karakter.');
    if (storyNote.length > 300) return fail('Cerita singkat maksimal 300 karakter.');
    if (visitPlan.length < 2 || visitPlan.length > 150) return fail('Isi kapan kamu bisa datang ke lokasi.');
    if (!photos.length) return fail('Tambahkan minimal 1 foto barang.');
    if (photos.some((p) => p.length > SELL_MAX_PHOTO_CHARS)) return fail('Ada foto yang terlalu besar. Hapus lalu pilih foto lain.');
    if (!agreed) return fail('Centang pernyataan persetujuan dulu.');

    const activeCount = requests.filter((r) => r.status === 'pending' || r.status === 'approved').length;
    if (activeCount >= SELL_MAX_ACTIVE_REQUESTS) {
      return fail(`Kamu masih punya ${activeCount} pengajuan aktif. Tunggu diproses atau batalkan salah satunya.`);
    }

    setStatus('');
    busy = true;
    setButtonLoading(submitBtn, true, 'Mengirim...');
    try {
      const now = Date.now();
      const ref = doc(collection(db, SELL_COLLECTION));
      // Hanya field yang diizinkan firestore.rules, tidak boleh ada field tambahan.
      await withTimeout(setDoc(ref, {
        requestCode: sellBuildRequestCode(),
        userId,
        sellerName: getSafeUserName(user.name || firebaseUser.displayName).slice(0, 120),
        sellerEmail: String(user.email || firebaseUser.email || '').slice(0, 180),
        sellerPhone,
        name,
        category,
        condition,
        askingPrice,
        description,
        storyNote,
        visitPlan,
        photos: [...photos],
        status: 'pending',
        adminNote: '',
        createdAt: now,
        updatedAt: now
      }), 30000, 'Pengiriman pengajuan');

      form.reset();
      if (phoneField) phoneField.value = sellerPhone;
      photos = [];
      renderPhotos();
      setStatus('Pengajuan terkirim. Pantau statusnya di bagian "Pengajuan saya".', true);
      showPopup('Pengajuan berhasil dikirim. Admin akan meninjau dan menghubungimu.', 'Pengajuan terkirim', 'success');
      listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      console.error('[marketplace jual] gagal mengirim pengajuan:', error);
      const message = error?.code === 'permission-denied'
        ? 'Pengajuan ditolak server (permission-denied). Pastikan kamu login sebagai user biasa (bukan akun admin) dan data sesuai aturan.'
        : (error?.message || 'Pengajuan gagal dikirim. Coba lagi.');
      setStatus(message);
      showPopup(message, 'Gagal mengirim', 'error');
    } finally {
      busy = false;
      setButtonLoading(submitBtn, false);
    }
  });

  /* ---------- Daftar pengajuan saya ---------- */
  const formatDate = (value) => {
    const ms = getCreatedAtMs(value);
    return ms ? new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  };

  const renderRequests = () => {
    const page = paginateUserItems(listEl, requests, requestsPage, REQUESTS_PAGE_SIZE, goToRequestsPage, 'pengajuan');
    requestsPage = page.page;
    if (!requests.length) {
      listEl.innerHTML = '<p class="muted">Belum ada pengajuan. Isi form di atas untuk mulai menjual.</p>';
      return;
    }
    listEl.innerHTML = page.items.map((item) => {
      const st = SELL_STATUS[item.status] || SELL_STATUS.pending;
      const firstPhoto = safeMarketplaceImageUrl(Array.isArray(item.photos) ? item.photos[0] : '');
      const thumb = firstPhoto
        ? `<img src="${escapeHtml(firstPhoto)}" alt="${escapeHtml(item.name)}" />`
        : escapeHtml((item.name || 'B').charAt(0).toUpperCase());
      const canCancel = item.status === 'pending'; // sesuai rules: user hanya bisa membatalkan saat pending
      const notes = [
        item.visitSchedule ? `<strong>Jadwal datang:</strong> ${escapeHtml(item.visitSchedule)}` : '',
        Number(item.agreedPrice) > 0 ? `<strong>Harga disepakati:</strong> ${formatCurrency(item.agreedPrice)}` : '',
        item.adminNote ? `<strong>Catatan admin:</strong> ${escapeHtml(item.adminNote)}` : ''
      ].filter(Boolean);
      return `<article class="sell-card" data-sell-id="${escapeHtml(item.id)}">
        <div class="sell-card-thumb">${thumb}</div>
        <div>
          <div class="sell-card-head">
            <h3>${escapeHtml(item.name)}</h3>
            <span class="sell-status-pill status-${escapeHtml(item.status)}">${escapeHtml(st.label)}</span>
          </div>
          <p class="sell-card-meta">${escapeHtml(item.requestCode || '')} · ${escapeHtml(productLabel(item.category))} · ${escapeHtml(item.condition || '')} · Harapan ${formatCurrency(item.askingPrice)} · ${escapeHtml(formatDate(item.createdAt))}</p>
          <p class="sell-card-hint">${escapeHtml(st.hint)}</p>
          ${notes.length ? `<div class="sell-card-note">${notes.join('<br>')}</div>` : ''}
          <div class="sell-card-actions">
            <a class="btn btn-secondary" href="chat.html">Chat Admin</a>
            ${canCancel ? `<button class="btn btn-secondary" type="button" data-sell-cancel="${escapeHtml(item.id)}">Batalkan</button>` : ''}
          </div>
        </div>
      </article>`;
    }).join('');
  };
  function goToRequestsPage(page) {
    requestsPage = page;
    renderRequests();
  }

  listEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sell-cancel]');
    if (!button) return;
    const id = button.dataset.sellCancel;
    showConfirm({
      title: 'Batalkan pengajuan?',
      message: 'Pengajuan ini akan dibatalkan dan tidak diproses admin.',
      confirmText: 'Ya, batalkan',
      cancelText: 'Kembali',
      tone: 'warning',
      onConfirm: async () => {
        try {
          await updateDoc(doc(db, SELL_COLLECTION, id), { status: 'cancelled', updatedAt: Date.now() });
          showToast('Pengajuan dibatalkan.', 'success');
        } catch (error) {
          console.error('[marketplace jual] gagal membatalkan:', error);
          showPopup(error?.message || 'Pengajuan gagal dibatalkan.', 'Gagal', 'error');
        }
      }
    });
  });

  const unsubscribe = onSnapshot(
    query(collection(db, SELL_COLLECTION), where('userId', '==', userId)),
    (snapshot) => {
      requests = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));
      renderRequests();
    },
    (error) => {
      console.error('[marketplace jual] gagal memuat daftar pengajuan:', error);
      listEl.innerHTML = `<p class="sell-status" role="alert">Daftar pengajuan gagal dimuat (${escapeHtml(error?.code || 'unknown')}).</p>`;
    }
  );

  window.__marketplaceSellCleanup = unsubscribe;
}

/* ======================= end jual barang ======================= */

/* =========================================================================
 * SIDEBAR USER (satu sumber untuk semua halaman user)
 * Tambah halaman baru cukup menambah satu baris di USER_SIDEBAR_LINKS.
 * ========================================================================= */
const USER_SIDEBAR_LINKS = [
  { href: 'dashboard.html', icon: 'dashboard', label: 'Dashboard' },
  { href: 'beli.html', icon: 'shopping_cart', label: 'Katalog' },
  ...(LC_FEATURE_ENABLED ? [{ href: 'lapar-chicken.html', icon: 'lunch_dining', label: 'Mantan x Lapar Chicken (Beta)' }] : []),
  { href: 'keranjang.html', icon: 'shopping_bag', label: 'Keranjang', cartBadge: true },
  { href: 'pesanan.html', icon: 'receipt_long', label: 'Pesanan Saya' },
  { href: 'jual.html', icon: 'sell', label: 'Jual Barang' },
  { href: 'chat.html', icon: 'chat', label: 'Chat Admin' },
  { href: 'profil.html', icon: 'person', label: 'Profil' }
];

function renderUserSidebar() {
  const sidebar = document.querySelector('.sidebar');
  const nav = sidebar ? sidebar.querySelector('nav') : null;
  if (!nav) return;

  const page = document.body.dataset.page || '';
  // Halaman detail produk dianggap bagian dari Katalog.
  const activeHref = (page === 'product.html' || page === 'user-product.html') ? 'beli.html' : page;

  nav.innerHTML = USER_SIDEBAR_LINKS.map((item) => {
    const isActive = item.href === activeHref;
    const dockSection = item.href === 'beli.html' ? 'catalog'
      : item.href === 'keranjang.html' ? 'cart'
        : item.href === 'pesanan.html' ? 'orders'
          : item.href === 'profil.html' ? 'account' : '';
    const requiresAuth = ['dashboard.html', 'keranjang.html', 'pesanan.html', 'chat.html', 'profil.html', 'lapar-chicken.html'].includes(item.href);
    const authAttribute = requiresAuth ? ' data-marketplace-nav-auth="signed-in"' : '';
    const cartAttribute = item.cartBadge ? ' data-cart-link' : '';
    return `<a class="${isActive ? 'active' : ''}" href="${item.href}"${isActive ? ' aria-current="page"' : ''}${dockSection ? ` data-sidebar-dock-item="${dockSection}"` : ''}${authAttribute}${cartAttribute}>`
      + `<span class="material-symbols-outlined" style="font-size:17px;vertical-align:middle;">${item.icon}</span> ${item.label}`
      + `${item.cartBadge ? ' <span data-cart-count hidden>0</span>' : ''}</a>`;
  }).join('')
    + '<a href="../index.html" data-gamon-home-link><span class="material-symbols-outlined" style="font-size:17px;vertical-align:middle;">home</span> Gamon Space</a>'
    + '<a href="login.html" data-marketplace-nav-auth="signed-out"><span class="material-symbols-outlined" style="font-size:17px;vertical-align:middle;">login</span> Masuk</a>'
    + '<a href="register.html" data-marketplace-nav-auth="signed-out"><span class="material-symbols-outlined" style="font-size:17px;vertical-align:middle;">person_add</span> Daftar</a>';

  const roleLabel = sidebar.querySelector('.profile-box small');
  if (roleLabel) roleLabel.textContent = 'Pembeli & penjual';
}

/* =========================================================================
 * TESTIMONI DI BERANDA (membaca marketplace_reviews, publik)
 * ========================================================================= */
 
/* ---------- 4. ---------- */
async function renderHomeReviews() {
  const list = document.querySelector('[data-review-list]');
  if (!list) return;
  const loader = document.querySelector('[data-review-loading]');
  const emptyEl = document.querySelector('[data-review-empty]');
  const errorEl = document.querySelector('[data-review-error]');
  const summaryEl = document.querySelector('[data-review-summary]');

  // Hanya SATU state yang tampil pada satu waktu.
  const show = (state) => {
    if (loader) loader.hidden = state !== 'loading';
    list.hidden = state !== 'list';
    if (summaryEl) summaryEl.hidden = state !== 'list';
    if (emptyEl) emptyEl.hidden = state !== 'empty';
    if (errorEl) errorEl.hidden = state !== 'error';
  };

  if (errorEl && errorEl.dataset.retryBound !== 'true') {
    errorEl.dataset.retryBound = 'true';
    errorEl.querySelector('[data-review-retry]')?.addEventListener('click', () => renderHomeReviews());
  }

  show('loading');

  try {
    // Ulasan produk biasa (API server, cadangan Firestore langsung).
    let mainFailed = false;
    const fetchMain = async () => {
      let raw = null;
      try {
        const response = await withTimeout(
          fetch('/api/marketplace?action=public-reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', cache: 'no-store' }),
          10000,
          'Memuat testimoni'
        );
        if (response.ok) {
          const payload = await response.json();
          if (payload?.success && Array.isArray(payload.reviews)) raw = payload.reviews;
        }
      } catch (apiError) {
        console.warn('[marketplace] API testimoni tidak tersedia, memakai data Firestore langsung:', apiError);
      }
      if (!raw) {
        try {
          const snapshot = await getDocs(query(collection(db, 'marketplace_reviews'), orderBy('createdAt', 'desc'), limit(30)));
          raw = snapshot.docs.map((reviewDoc) => ({ id: reviewDoc.id, ...reviewDoc.data() }));
        } catch (fsError) {
          console.error('[marketplace] testimoni produk gagal dimuat:', fsError);
          mainFailed = true;
          raw = [];
        }
      }
      return raw;
    };

    // Ulasan voucher Lapar Chicken.
    const fetchVoucher = async () => {
      if (!LC_FEATURE_ENABLED) return [];
      try {
        const response = await withTimeout(
          fetch('/api/marketplace?action=lc-public-reviews', { cache: 'no-store' }),
          10000,
          'Memuat ulasan voucher'
        );
        if (!response.ok) return [];
        const payload = await response.json();
        return payload?.success && Array.isArray(payload.reviews)
          ? payload.reviews.map((item) => ({ ...item, kind: 'voucher' }))
          : [];
      } catch (voucherError) {
        console.warn('[marketplace] ulasan voucher dilewati:', voucherError);
        return [];
      }
    };

    const [mainReviews, voucherReviews] = await Promise.all([fetchMain(), fetchVoucher()]);
    if (mainFailed && !voucherReviews.length) {
      show('error');
      return;
    }

    const reviews = [...mainReviews, ...voucherReviews]
      .filter((review) => Number.isInteger(Number(review.rating)) && Number(review.rating) >= 1 && Number(review.rating) <= 5)
      .sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt));

    // Pesan "belum ada testimoni" HANYA bila database memang kosong.
    if (!reviews.length) {
      show('empty');
      return;
    }

    const average = reviews.reduce((sum, review) => sum + Number(review.rating), 0) / reviews.length;
    if (summaryEl) {
      const rounded = Math.round(average);
      summaryEl.innerHTML = `<strong>${average.toFixed(1)}</strong><span class="mm-review-stars" aria-hidden="true">${'★'.repeat(rounded)}${'☆'.repeat(5 - rounded)}</span><span>dari ${reviews.length} ulasan terbaru</span>`;
    }

    const shown = reviews.slice(0, 15);

    list.innerHTML = shown.map((review) => {
      const rating = Number(review.rating);
      const isVoucher = review.kind === 'voucher';
      const productId = String(review.productId || '');
      const baseName = String(review.productName || (isVoucher ? 'Voucher' : 'Produk'));
      const productName = isVoucher ? `Mantan x Lapar Chicken: ${baseName}` : baseName;
      const image = isVoucher ? '' : safeMarketplaceImageUrl(review.productImage);
      const thumb = isVoucher
        ? '<span class="material-symbols-outlined" aria-hidden="true" style="font-size:24px">lunch_dining</span>'
        : image
          ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(productName)}" loading="lazy" />`
          : `<span>${escapeHtml(productName.charAt(0).toUpperCase())}</span>`;
      const href = isVoucher ? 'lapar-chicken.html' : getProductDetailUrl(productId);
      const thumbKey = isVoucher ? '' : productId;

      const buyerName = String(review.buyerName || 'Pembeli');
      const buyerPhoto = safeMarketplaceImageUrl(review.buyerPhotoUrl);
      const avatar = buyerPhoto
        ? `<span class="mm-review-avatar"><img src="${escapeHtml(buyerPhoto)}" alt="${escapeHtml(buyerName)}" loading="lazy" referrerpolicy="no-referrer" /></span>`
        : `<span class="mm-review-avatar">${escapeHtml(buyerName.charAt(0).toUpperCase())}</span>`;

      const ms = getCreatedAtMs(review.createdAt);
      const date = ms ? new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

      return `<article class="mm-review">
        <div class="mm-review-product">
          <span class="mm-review-thumb" data-review-thumb="${escapeHtml(thumbKey)}">${thumb}</span>
          <a href="${href}">${escapeHtml(productName)}</a>
        </div>
        <div class="mm-review-stars" role="img" aria-label="Rating ${rating} dari 5">${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}</div>
        <p class="mm-review-text">${review.comment ? escapeHtml(review.comment) : '<em>Pembeli tidak menulis komentar.</em>'}</p>
        <div class="mm-review-foot"><span class="mm-review-buyer">${avatar}<strong style="overflow-wrap:anywhere;">${escapeHtml(buyerName)}</strong></span><span>${escapeHtml(date)}</span></div>
      </article>`;
    }).join('');

    // Data sudah ada -> langsung tampilkan, jangan menunggu gambar produk.
    show('list');

    // Foto produk dilengkapi di belakang layar (hanya untuk ulasan produk biasa).
    const productIds = [...new Set(shown
      .filter((review) => review.kind !== 'voucher' && !safeMarketplaceImageUrl(review.productImage))
      .map((review) => String(review.productId || ''))
      .filter(Boolean))];
    productIds.forEach(async (productId) => {
      try {
        const productSnap = await getDoc(doc(db, 'marketplace_products', productId));
        if (!productSnap.exists()) return;
        const data = productSnap.data() || {};
        const firstImage = Array.isArray(data.images) ? data.images[0] : '';
        const image = safeMarketplaceImageUrl(data.imageUrl || firstImage || data.image);
        if (!image) return;
        list.querySelectorAll('[data-review-thumb]').forEach((thumbEl) => {
          if (thumbEl.dataset.reviewThumb !== productId) return;
          thumbEl.innerHTML = `<img src="${escapeHtml(image)}" alt="" loading="lazy" />`;
        });
      } catch (error) {
        console.warn('[marketplace] gambar produk ulasan dilewati:', productId, error);
      }
    });
  } catch (error) {
    console.error('[marketplace] gagal memuat testimoni:', error);
    show('error');
  }
}

function bindJasaMobileMenu() {
  const nav = document.querySelector('.topbar .nav');
  const actions = nav?.querySelector('.nav-actions');
  if (!nav || !actions || nav.querySelector('.mobile-menu-toggle')) return;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'mobile-menu-toggle';
  toggle.setAttribute('aria-label', 'Buka menu');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = '<span></span><span></span><span></span>';
  nav.appendChild(toggle);
  const setOpen = (open) => {
    actions.classList.toggle('is-open', open);
    toggle.classList.toggle('is-active', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  };
  toggle.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!actions.classList.contains('is-open')); });
  actions.addEventListener('click', (e) => { if (e.target.closest('a,button')) setOpen(false); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) setOpen(false); });
  window.addEventListener('resize', () => { if (window.innerWidth > 980) setOpen(false); });
}

async function init() {
  const initialPage = String(document.body.dataset.page || '');
  if (initialPage.startsWith('jasa-')) {
    bindPasswordToggles();
    bindJasaMobileMenu();
    onAuthStateChanged(auth, async (firebaseUser) => {
      if (window.__marketplaceAuthBusy) return;
      try {
        if (firebaseUser && firebaseUser.emailVerified && String(firebaseUser.email || '').toLowerCase() !== ADMIN_ACCOUNT_EMAIL) {
          await syncCurrentUserFromFirebase(firebaseUser, localStorage.getItem('gamon_marketplace_remember_me') === '1');
        } else if (!firebaseUser) {
          clearCurrentUser();
        }
        hydrateUserProfileUI();
        window.dispatchEvent(new Event('jasa-user-synced'));
      } catch (error) {
        console.error('[jasa] gagal menyinkronkan sesi:', error);
      }
    });
    if (initialPage === 'jasa-login' || initialPage === 'jasa-register') return bindAuthPage();
    return initJasaPage(initialPage);
  }

  if (initialPage.startsWith('rental-')) {
    bindPasswordToggles();
    if (initialPage === 'rental-login' || initialPage === 'rental-register') return bindAuthPage();
    return initRentalPage(initialPage);
  }

  if (initialPage.startsWith('adopsi-')) {
    bindPasswordToggles();
    if (initialPage === 'adopsi-login' || initialPage === 'adopsi-register') return bindAuthPage();
    return initAdopsiPage(initialPage);
  }

  ensureDemoData();
   ensureGamonSpaceNavLink();
   renderUserSidebar();   
  handleSidebarState();
  bindLogoutButtons();
  bindMobileSidebar();
   ensureChatBadgeElements();
   updateMarketplaceNavigation();
  bindHeaderActionsMenu();
  bindPasswordToggles();
  hydrateUserProfileUI();
 
    const PROTECTED_PAGES = ['dashboard.html', 'pesanan.html', 'keranjang.html', 'jual.html', 'profil.html', 'chat.html','lapar-chicken.html'];

  onAuthStateChanged(auth, async (firebaseUser) => {
    if (window.__marketplaceAuthBusy) return;
    try {
      if (firebaseUser && String(firebaseUser.email || '').toLowerCase() !== ADMIN_ACCOUNT_EMAIL) {
        // Sesi lama dengan email belum terverifikasi: keluarkan.
        if (!firebaseUser.emailVerified) {
          clearCurrentUser();
          await signOut(auth).catch(() => {});
          if (PROTECTED_PAGES.includes(document.body.dataset.page)) {
            window.location.href = 'login.html';
          }
          return;
        }

        await syncCurrentUserFromFirebase(firebaseUser, localStorage.getItem('gamon_marketplace_remember_me') === '1');
        hydrateUserProfileUI();
        updateMarketplaceNavigation();

        if (!window.__marketplaceCartUnsubscribe) {
          window.__marketplaceCartUnsubscribe = subscribeToCartBadge();
        }

        if (!window.__marketplaceGlobalChatUnsubscribe) {
          const currentUserId = getCurrentUserIdentifier();
          if (currentUserId) {
            window.__marketplaceGlobalChatUnsubscribe = subscribeToGlobalChatNotifications(currentUserId);
          }
        }
      }
    } catch (error) {
      console.error('[marketplace] gagal menyinkronkan sesi pembeli:', error);
    }
  });
 
  const page = document.body.dataset.page;
  bindKineticHeroIfNeeded();
  bindBrandScrollToTop();
 
  if (page === 'login' || page === 'register') {
    bindAuthPage();
    return;
  }
 
  if (page === 'dashboard.html') {
    await renderDashboard();
    return;
  }
 
  if (page === 'beli.html') {
    await renderHomeProducts();
    return;
  }
 
  if (page === 'pesanan.html') {
    await renderOrdersForBuyer();
    return;
  }
 
  if (page === 'keranjang.html') {
    await renderCartPage();
    return;
  }
 
  if (page === 'jual.html') {
    await renderSellPage();
    return;
  }
  
  if (page === 'lapar-chicken.html') {
    if (!LC_FEATURE_ENABLED) window.location.replace('dashboard.html');
    return;
  }
 
  if (page === 'profil.html') {
    renderProfile();
    return;
  }
 
  if (page === 'chat.html') {
    await renderChat();
    return;
  }
 
  if (page === 'product.html' || page === 'user-product.html') {
    await renderProductDetail();
    return;
  }
 
  renderHomeReviews();
  await renderHomeProducts();
}

// === JASA START ===
function jasaFormatRupiah(value) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value || 0));
}

function jasaFormatDate(value) {
  const date = new Date(Number(value) || value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function jasaWaitForUser() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user || null);
    }, () => resolve(null));
  });
}

function jasaSetReturnTo(pathname = window.location.pathname, search = window.location.search) {
  const file = pathname.split('/').pop() || 'index.html';
  const candidate = `${file}${search || ''}`;
  if (/^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/.test(candidate) && !candidate.startsWith('//')) {
    localStorage.setItem('gamon_return_to', candidate);
    return true;
  }
  return false;
}

async function jasaRequest(action, body, user) {
  const response = await fetch(`/api/marketplace?action=${encodeURIComponent(action)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {})
    },
    body: JSON.stringify(body || {})
  });
  let result = {};
  try { result = await response.json(); } catch (error) { throw new Error('Respons server tidak dapat dibaca. Coba lagi.'); }
  if (!response.ok || !result.success) throw Object.assign(new Error(result.message || 'Permintaan jasa gagal. Coba lagi.'), { code: result.code || '' });
  return result;
}

function jasaIsNetworkError(error) {
  return error?.code === 'network-error' || error?.code === 'firestore-timeout' ||
    (error instanceof TypeError && /fetch|network|load/i.test(error.message || ''));
}

function jasaSetBanner(message, tone = 'info') {
  const status = document.querySelector('[data-jasa-status]');
  if (!status) return;
  status.textContent = message || '';
  status.hidden = !message;
  status.classList.toggle('is-error', tone === 'error');
  status.classList.toggle('is-success', tone === 'success');
  status.classList.toggle('is-info', tone === 'info' && Boolean(message));
}

function jasaShowActionError(title, error, retry) {
  const message = jasaIsNetworkError(error) ? 'Koneksi ke database terputus. Coba lagi.' : error?.message || 'Koneksi bermasalah. Coba lagi.';
  jasaSetBanner(message, 'error');
  showPopup(message, title || 'Permintaan gagal', 'error');
  const overlay = document.querySelector('[data-popup-overlay]');
  const actions = overlay?.querySelector('.modal-actions');
  if (!actions) return;
  actions.querySelector('[data-jasa-retry]')?.remove();
  if (!jasaIsNetworkError(error) || !retry) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-secondary';
  button.dataset.jasaRetry = '';
  button.textContent = 'Coba lagi';
  button.addEventListener('click', () => {
    overlay.classList.remove('show');
    retry();
  }, { once: true });
  actions.prepend(button);
}

async function jasaRun(button, { loadingText = 'Memproses…', successMessage = '', errorTitle = 'Permintaan gagal' } = {}, asyncFn) {
  if (button?.disabled) return null;
  setButtonLoading(button, true, loadingText);
  jasaSetBanner(loadingText, 'info');
  try {
    const result = await asyncFn();
    if (successMessage) {
      showToast(successMessage, 'success');
      jasaSetBanner(successMessage, 'success');
    }
    return result;
  } catch (error) {
    jasaShowActionError(errorTitle, error, () => jasaRun(button, { loadingText, successMessage, errorTitle }, asyncFn));
    return null;
  } finally {
    setButtonLoading(button, false);
  }
}

function jasaStatusLabel(status, order = {}) {
  if (status === 'awaiting_confirmation') {
    return order.paymentPlan === 'free' ? 'Menunggu konfirmasi admin' : 'Menunggu konfirmasi tunai';
  }
  return ({
    awaiting_payment: 'Menunggu pembayaran',
    awaiting_quote: 'Menunggu penawaran harga',
    paid: 'Sudah dibayar',
    scheduled: 'Terjadwal',
    in_progress: 'Sedang berlangsung',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
    expired: 'Kedaluwarsa'
  })[status] || status || 'Status belum tersedia';
}

function jasaPaymentStatusLabel(status) {
  return ({
    UNPAID: 'Belum dibayar',
    PARTIAL: 'DP lunas · menunggu pelunasan',
    PAID: 'Lunas',
    CASH_PENDING: 'Menunggu pembayaran tunai',
    FREE: 'Gratis (tanpa pembayaran)',
    CANCELLED: 'Dibatalkan',
    EXPIRED: 'Kedaluwarsa'
  })[status] || status || 'Belum dibayar';
}

// Alamat satu baris dari snapshot alamat pesanan / profil.
function jasaFormatAddress(addr) {
  if (!addr) return '';
  return [addr.address, addr.village && `Kel./Desa ${addr.village}`, addr.district && `Kec. ${addr.district}`, addr.city]
    .filter(Boolean).join(', ');
}

// Ambil koordinat dari link Google Maps (https). Mengembalikan { latitude, longitude } atau null.
function jasaParseMapsUrl(raw) {
  let url;
  try { url = new URL(String(raw || '').trim()); } catch (error) { return null; }
  if (url.protocol !== 'https:') return null;
  const candidate = url.searchParams.get('q') || url.searchParams.get('query') || url.searchParams.get('ll') || '';
  const match = candidate.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/) ||
    url.href.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
    url.href.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

// Data akun terbaru (Firestore) digabung dengan cache lokal.
async function jasaLoadAccount(user) {
  const saved = await fetchUserDoc(user.uid);
  return { ...(currentUser() || {}), ...(saved || {}) };
}

// Kelengkapan profil akun untuk memesan jasa (nama, HP, alamat Kalsel, titik peta).
function jasaProfileStatus(profile) {
  const shipping = getShippingAddressFromUser(profile || {});
  const phone = String(profile?.phone || shipping.phone || '').trim();
  const missing = [];
  if (!String(profile?.name || '').trim()) missing.push('nama lengkap');
  if (!phone) missing.push('nomor HP');
  if (!shipping.address.trim()) missing.push('alamat lengkap');
  if (!KALSEL_REGIONS[shipping.city] || !shipping.district.trim() || !shipping.village.trim()) missing.push('kota/kabupaten, kecamatan, dan kelurahan');
  if (shipping.latitude === null) missing.push('titik peta');
  else if (shipping.outsideKalsel) missing.push('titik peta (harus di Kalimantan Selatan)');
  return { ready: missing.length === 0, missing, shipping, phone };
}

async function initJasaPage(page) {
  const content = document.querySelector('[data-jasa-content]');
  const status = document.querySelector('[data-jasa-status]');
  const setStatus = (message, isError = false, isSuccess = false) => {
    if (!status) return;
    status.textContent = message || '';
    status.classList.toggle('is-error', Boolean(isError));
    status.classList.toggle('is-success', Boolean(message) && isSuccess);
    status.classList.toggle('is-info', Boolean(message) && !isError && !isSuccess);
    status.hidden = !message;
  };
  const nav = document.querySelector('[data-jasa-nav], .nav-actions');
  let jasaUnreadUnsubscribe = () => {};
  let jasaUnreadUid = '';
  let jasaUnreadCount = 0;
  const updateJasaUnreadBadge = () => {
    const badge = nav?.querySelector('[data-jasa-chat-unread]');
    if (!badge) return;
    badge.textContent = jasaUnreadCount > 99 ? '99+' : String(jasaUnreadCount);
    badge.hidden = jasaUnreadCount === 0;
    badge.setAttribute('aria-label', `${jasaUnreadCount} pesan belum dibaca`);
  };
  const renderNav = (user, profileOverride = null) => {
    if (!nav) return;
    if (user?.emailVerified) {
      const profile = profileOverride || currentUser() || {};
      const name = profile.name || user.displayName || user.email || 'Akun';
      const avatar = profile.photoThumbUrl || getUserPhotoUrl(profile);
      nav.innerHTML = `<a class="btn btn-secondary" href="../../index.html">Gamon Space</a>`
        + `<a class="btn btn-secondary" href="index.html">Semua jasa</a>`
        + `<a class="btn btn-secondary" href="pesanan.html">Pesanan saya</a>`
        + `<a class="btn btn-secondary" href="chat.html">Chat Admin <span class="chat-list-badge" data-jasa-chat-unread hidden></span></a>`
        + `<a class="btn btn-secondary jx-account-link" href="akun.html"><span class="jx-avatar" aria-hidden="true">${escapeHtml(name.charAt(0).toUpperCase())}${avatar ? `<img src="${escapeHtml(avatar)}" alt="" onerror="this.hidden=true">` : ''}</span><span>${escapeHtml(name)}</span></a>`
        + `<button class="btn btn-primary" type="button" data-jasa-logout>Keluar</button>`;
      updateJasaUnreadBadge();
      if (jasaUnreadUid !== user.uid) {
        jasaUnreadUnsubscribe();
        jasaUnreadUid = user.uid;
        jasaUnreadCount = 0;
        updateJasaUnreadBadge();
        jasaUnreadUnsubscribe = onSnapshot(
          query(collection(db, 'jasa_chats'), where('buyerId', '==', user.uid)),
          (snapshot) => {
            if (jasaUnreadUid !== user.uid) return;
            jasaUnreadCount = snapshot.docs.reduce((total, threadDoc) => total + Math.max(0, Number(threadDoc.data().unreadForUser) || 0), 0);
            updateJasaUnreadBadge();
          },
          (error) => console.error('[jasa chat] gagal memantau pesan belum dibaca:', error)
        );
      }
    } else {
      jasaUnreadUnsubscribe();
      jasaUnreadUnsubscribe = () => {};
      jasaUnreadUid = '';
      jasaUnreadCount = 0;
      nav.innerHTML = `<a class="btn btn-secondary" href="../../index.html">Gamon Space</a><a class="btn btn-secondary" href="index.html">Semua jasa</a><a class="btn btn-primary" data-jasa-return href="masuk.html">Masuk</a><a class="btn btn-secondary" data-jasa-return href="daftar.html">Daftar</a>`;
    }
    nav.querySelectorAll('[data-jasa-return]').forEach((link) => link.addEventListener('click', () => jasaSetReturnTo()));
    nav.querySelectorAll('[data-jasa-logout]').forEach((button) => button.addEventListener('click', async () => {
      await signOut(auth);
      window.location.href = 'index.html';
    }));
  };
  renderNav(auth.currentUser);
  onAuthStateChanged(auth, renderNav, () => renderNav(null));
  window.addEventListener('jasa-user-synced', () => renderNav(auth.currentUser));

  const loginPrompt = (message) => {
    setStatus(message, true);
    if (content) content.innerHTML = '<section class="panel"><h2>Masuk dulu untuk melanjutkan</h2><p class="muted">Gunakan akun Gamon Space yang emailnya sudah terverifikasi.</p><div class="jx-actions"><a class="btn btn-primary" data-jasa-return href="masuk.html">Masuk</a><a class="btn btn-secondary" data-jasa-return href="daftar.html">Daftar</a></div></section>';
    content?.querySelectorAll('[data-jasa-return]').forEach((link) => link.addEventListener('click', () => jasaSetReturnTo()));
  };

  if (page === 'jasa-chat') {
    const user = await jasaWaitForUser();
    if (!user?.emailVerified) {
      jasaSetReturnTo();
      window.location.href = 'masuk.html';
      return;
    }
    await renderJasaChat(user);
    return;
  }

  const catalog = async () => {
    let response;
    try {
      response = await fetch('/api/marketplace?action=jasa-public-catalog', { headers: { Accept: 'application/json' } });
    } catch (error) {
      throw Object.assign(new Error('Koneksi ke database terputus. Coba lagi.'), { code: 'network-error' });
    }
    let result;
    try { result = await response.json(); } catch (error) { throw new Error('Respons katalog jasa tidak dapat dibaca. Coba lagi.'); }
    if (!response.ok || !result.success) throw Object.assign(new Error(result.message || 'Katalog jasa gagal dimuat.'), { code: result.code || '' });
    return result;
  };

  /* ===================== BERANDA AKUN ===================== */
  if (page === 'jasa-dashboard') {
    const user = await jasaWaitForUser();
    if (!user?.emailVerified) { loginPrompt('Masuk untuk membuka beranda akun.'); return; }
    try {
      const profile = await jasaLoadAccount(user);
      renderNav(user, profile);
      const state = jasaProfileStatus(profile);
      if (!content) return;
      content.innerHTML = `
        <section class="panel">
          <span class="eyebrow">Akun Gamon Space</span>
          <h1 style="margin:12px 0">Halo, ${escapeHtml(profile.name || user.displayName || 'Pengguna')}</h1>
          <p class="muted">Pesan atau klaim layanan dengan satu klik. Nama, kontak, dan alamat diambil dari profil akunmu.</p>
          <div class="jx-actions">
            <a class="btn btn-primary" href="index.html">Jelajahi layanan</a>
            <a class="btn btn-secondary" href="pesanan.html">Pesanan saya</a>
            <a class="btn btn-secondary" href="akun.html">Profil akun</a>
          </div>
        </section>
        <section class="jx-status-card ${state.ready ? 'is-ready' : 'is-missing'}">
          <h3>${state.ready ? 'Profil sudah lengkap' : 'Profil belum lengkap'}</h3>
          <p>${state.ready
            ? escapeHtml(jasaFormatAddress(state.shipping))
            : `Lengkapi dulu agar bisa memesan atau klaim layanan: ${escapeHtml(state.missing.join(', '))}.`}</p>
          <div><a class="btn ${state.ready ? 'btn-secondary' : 'btn-primary'}" href="akun.html">${state.ready ? 'Ubah profil' : 'Lengkapi profil'}</a></div>
        </section>`;
    } catch (error) {
      setStatus(error.message || 'Beranda akun gagal dimuat.', true);
    }
    return;
  }

  /* ===================== BERANDA JASA ===================== */
  if (page === 'jasa-home') {
    try {
      setStatus('Memuat layanan jasa…');
      const data = await catalog();
      setStatus('');
      const categories = Array.isArray(data.categories) ? data.categories : [];
      const services = Array.isArray(data.services) ? data.services : [];
      let activeCategory = 'all';
      let currentPage = 1;
      const PAGE_SIZE = 9;
      const serviceCard = (service) => {
        const packages = Array.isArray(service.packages) ? service.packages : [];
        const packageItem = packages.find((item) => item.priceType !== 'quote') || packages[0];
        const isFreeService = service.isFree === true || packageItem?.priceType === 'free';
        const priceLine = isFreeService
          ? 'GRATIS'
          : packageItem?.priceType === 'quote'
            ? 'Harga disepakati'
            : `${jasaFormatRupiah(packageItem?.price)}${service.unit ? ` / ${service.unit}` : ''}`;
        return `<article class="commerce-panel" data-jasa-category-card="${escapeHtml(service.categoryId || '')}">
          ${service.image ? `<img src="${escapeHtml(service.image)}" alt="" loading="lazy" onerror="this.hidden=true" style="width:100%;max-height:200px;aspect-ratio:16/9;object-fit:cover;border-radius:12px">` : ''}
          <h3>${escapeHtml(service.name || 'Layanan')}</h3>
          <p>${escapeHtml(service.description || service.summary || '')}</p>
          <p><strong class="jx-price${isFreeService ? ' is-free' : ''}">${escapeHtml(priceLine)}</strong></p>
          <a class="btn btn-primary" href="layanan.html?id=${encodeURIComponent(service.id)}">${isFreeService ? 'Klaim gratis' : 'Pesan'}</a>
        </article>`;
      };
      if (!content) return;
      if (!services.length) {
        content.innerHTML = '<div class="panel"><h2>Jasa sedang disiapkan</h2><p class="muted">Belum ada layanan yang aktif. Silakan kembali lagi nanti.</p></div>';
        return;
      }
      content.innerHTML = `
        <section class="panel">
          <span class="eyebrow">Jasa Mantan (Beta)</span>
          <h1 style="margin:12px 0">Pesan jasa panggilan dengan mudah.</h1>
          <p class="muted">Lengkapi profil akun sekali, lalu pesan atau klaim layanan tanpa mengisi data berulang.</p>
        </section>
        <section class="panel">
          <h2>Layanan yang tersedia</h2>
          ${categories.length > 1 ? `<div class="jasa-actions" role="group" aria-label="Filter kategori jasa">
            <button type="button" class="btn btn-primary" data-jasa-category-filter="all" aria-pressed="true">Semua</button>
            ${categories.map((category) => `<button type="button" class="btn btn-secondary" data-jasa-category-filter="${escapeHtml(category.id)}" aria-pressed="false">${escapeHtml(category.name || 'Kategori')}</button>`).join('')}
          </div>` : ''}
          <div class="jasa-grid" data-jasa-service-list></div>
        </section>`;
      const filterButtons = content.querySelectorAll('[data-jasa-category-filter]');
      const serviceList = content.querySelector('[data-jasa-service-list]');
      const drawServices = () => {
        const filtered = activeCategory === 'all'
          ? services
          : services.filter((service) => service.categoryId === activeCategory);
        const page = paginateUserItems(serviceList, filtered, currentPage, PAGE_SIZE, goToPage, 'layanan');
        currentPage = page.page;
        serviceList.innerHTML = page.items.map(serviceCard).join('');
      };
      function goToPage(page) {
        currentPage = page;
        drawServices();
      }
      drawServices();
      filterButtons.forEach((button) => button.addEventListener('click', () => {
        activeCategory = button.dataset.jasaCategoryFilter || 'all';
        currentPage = 1;
        filterButtons.forEach((filterButton) => {
          const selected = filterButton === button;
          filterButton.setAttribute('aria-pressed', String(selected));
          filterButton.classList.toggle('btn-primary', selected);
          filterButton.classList.toggle('btn-secondary', !selected);
        });
        drawServices();
      }));
    } catch (error) {
      setStatus(error.message || 'Katalog jasa gagal dimuat. Coba muat ulang halaman.', true);
      jasaShowActionError('Katalog jasa belum dapat dimuat', error, () => window.location.reload());
      if (content) content.innerHTML = '<div class="panel" role="status">Katalog belum dapat ditampilkan.</div>';
    }
    return;
  }

  /* ===================== DETAIL LAYANAN + PESAN / KLAIM ===================== */
  if (page === 'jasa-detail') {
    try {
      setStatus('Memuat detail layanan…');
      const data = await catalog();
      setStatus('');
      const id = new URLSearchParams(window.location.search).get('id') || '';
      const service = (data.services || []).find((item) => item.id === id);
      const category = (data.categories || []).find((item) => item.id === service?.categoryId);
      if (!service || !content) {
        setStatus('Layanan tidak ditemukan atau sedang tidak tersedia.', true);
        if (content) content.innerHTML = '<div class="panel"><p>Layanan ini mungkin sudah dinonaktifkan.</p><a class="btn btn-secondary" href="index.html">Kembali ke Jasa Mantan (Beta)</a></div>';
        return;
      }
      const packages = Array.isArray(service.packages) ? service.packages : [];
      const orderPackage = packages.find((item) => item.id === 'default') || packages[0];
      const isFreeService = service.isFree === true || orderPackage?.priceType === 'free';
      const scheduleMode = service.scheduleMode === 'date' ? 'date'
        : ['datetime', 'recurring'].includes(service.scheduleMode) ? 'datetime' : 'none';
      const needsDate = scheduleMode !== 'none';
      const needsTime = scheduleMode === 'datetime';
      const askNote = service.askNote === true;
      const paymentOptions = (Array.isArray(service.paymentOptions) ? service.paymentOptions : ['full'])
        .filter((plan) => ['full', 'cash'].includes(plan));
      if (!paymentOptions.length) paymentOptions.push('full');

      const authUser = await jasaWaitForUser();
      const canOrder = Boolean(authUser?.emailVerified);
      let profile = {};
      let alreadyClaimed = false;
      if (canOrder) {
        profile = await jasaLoadAccount(authUser);
        if (isFreeService) {
          try {
            const claimed = await jasaRequest('jasa-claimed-free', {}, authUser);
            alreadyClaimed = (claimed.serviceIds || []).includes(service.id);
          } catch (error) {
            console.warn('[jasa] status klaim gratis tidak dapat dimuat:', error?.message || error);
          }
        }
      }
      renderNav(authUser, profile);
      const profileState = jasaProfileStatus(profile);

      const priceLabel = isFreeService
        ? 'GRATIS'
        : orderPackage?.priceType === 'quote'
          ? 'Harga disepakati'
          : `${jasaFormatRupiah(orderPackage?.price)}${service.unit ? ` / ${service.unit}` : ''}`;
      const paymentLabel = (plan) => plan === 'cash' ? 'Bayar tunai di tempat' : 'Bayar online (DOKU)';
      const actionLabel = isFreeService ? 'Klaim layanan gratis' : orderPackage?.priceType === 'quote' ? 'Minta penawaran' : 'Pesan sekarang';

      const infoSection = `
        <section class="panel">
          <a class="btn btn-secondary" href="index.html">← Semua layanan</a>
          <p class="eyebrow" style="margin-top:20px">${escapeHtml(category?.name || 'Jasa Mantan (Beta)')}</p>
          <h1>${escapeHtml(service.name || 'Layanan')}</h1>
          ${service.image ? `<img src="${escapeHtml(service.image)}" alt="" loading="lazy" onerror="this.hidden=true" style="width:100%;max-height:320px;aspect-ratio:16/9;object-fit:cover;border-radius:16px;margin-top:16px">` : ''}
          <p style="white-space:pre-line;margin-top:16px">${escapeHtml(service.description || service.summary || '')}</p>
          <p><strong class="jx-price${isFreeService ? ' is-free' : ''}">${escapeHtml(priceLabel)}</strong></p>
          ${service.disclaimer ? `<p class="jasa-note" role="note">${escapeHtml(service.disclaimer)}</p>` : ''}
        </section>`;

      let orderSection;
      if (!canOrder) {
        orderSection = `<section class="panel"><h2>Masuk untuk ${isFreeService ? 'klaim' : 'memesan'}</h2><p class="muted">${authUser ? 'Email akun Anda belum terverifikasi. Masuk lalu pilih “Kirim ulang email verifikasi”.' : 'Gunakan akun Gamon Space yang emailnya sudah terverifikasi.'}</p><a class="btn btn-primary" data-jasa-return href="masuk.html">Masuk</a>${authUser ? '' : '<a class="btn btn-secondary" data-jasa-return href="daftar.html">Daftar</a>'}</section>`;
      } else if (!profileState.ready) {
        orderSection = `<section class="panel"><h2>Lengkapi profil akun dulu</h2><p class="muted">Nama, kontak, dan alamat diambil dari profil akun, jadi Anda tidak perlu mengisinya setiap memesan. Yang belum lengkap: ${escapeHtml(profileState.missing.join(', '))}.</p><a class="btn btn-primary" data-jasa-return href="akun.html">Lengkapi profil akun</a></section>`;
      } else {
        const planField = isFreeService
          ? '<input type="hidden" name="paymentPlan" value="free">'
          : paymentOptions.length === 1
            ? `<input type="hidden" name="paymentPlan" value="${escapeHtml(paymentOptions[0])}">`
            : '';
        const planChoices = !isFreeService && paymentOptions.length > 1
          ? `<fieldset class="jasa-fieldset"><legend>Metode bayar</legend>${paymentOptions.map((plan, index) => `<label class="jasa-choice"><input type="radio" name="paymentPlan" value="${escapeHtml(plan)}" ${index === 0 ? 'checked' : ''} required><span><strong>${escapeHtml(paymentLabel(plan))}</strong></span></label>`).join('')}</fieldset>`
          : '';
        const singlePlanInfo = !isFreeService && paymentOptions.length === 1 && orderPackage?.priceType !== 'quote'
          ? `<p class="jx-hint"><strong>Pembayaran:</strong> ${escapeHtml(paymentLabel(paymentOptions[0]))}</p>` : '';
        const hint = isFreeService
          ? 'Layanan gratis, tanpa pembayaran. Data dari profil akun dikirim ke admin dan dikonfirmasi dalam 24 jam. Satu akun hanya bisa klaim satu kali per layanan.'
          : 'Dengan menekan tombol, Anda menyetujui detail layanan di atas dan penggunaan data profil akun untuk menjalankan layanan.';
        orderSection = `
          <form class="panel form-panel" data-jasa-checkout-form>
            <h2>${isFreeService ? 'Klaim layanan ini' : 'Pesan layanan ini'}</h2>
            <div class="jx-profile-card">
              <div class="jx-row"><strong>${escapeHtml(profile.name || '')}</strong><span>${escapeHtml(profileState.phone)}</span></div>
              <p>${escapeHtml(jasaFormatAddress(profileState.shipping))}</p>
              <a data-jasa-return href="akun.html">Ubah data di profil akun</a>
            </div>
            ${needsDate ? `<div class="form-row">
              <div class="field"><label for="jasaScheduleDate">Tanggal *</label><input id="jasaScheduleDate" name="scheduleDate" type="date" required></div>
              ${needsTime ? '<div class="field"><label for="jasaScheduleTime">Jam *</label><input id="jasaScheduleTime" name="scheduleTime" type="time" required></div>' : ''}
            </div>` : ''}
            ${askNote ? '<div class="field"><label for="jasaNote">Catatan untuk admin (opsional)</label><textarea id="jasaNote" name="catatan" maxlength="500"></textarea></div>' : ''}
            ${planField}${planChoices}${singlePlanInfo}
            <p class="jx-hint">${escapeHtml(hint)}</p>
            ${alreadyClaimed
              ? '<button class="btn btn-secondary" type="button" disabled>Sudah diklaim</button><p class="jx-hint">Anda sudah mengklaim layanan ini. <a href="pesanan.html">Lihat pesanan saya</a></p>'
              : `<button class="btn btn-primary" type="submit">${escapeHtml(actionLabel)}</button>`}
          </form>`;
      }
      content.innerHTML = infoSection + orderSection;
      content.querySelectorAll('[data-jasa-return]').forEach((link) => link.addEventListener('click', () => jasaSetReturnTo()));

      const form = content.querySelector('[data-jasa-checkout-form]');
      if (!form) return;
      if (form.elements.scheduleDate) form.elements.scheduleDate.min = new Date().toISOString().slice(0, 10);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const user = await jasaWaitForUser();
        if (!user || !user.emailVerified) {
          setStatus('Masuk dengan akun Gamon Space yang emailnya sudah terverifikasi untuk memesan.', true);
          return;
        }
        const button = form.querySelector('button[type="submit"]');
        const overlay = createCheckoutOverlay();
        const quote = orderPackage?.priceType === 'quote';
        await jasaRun(button, {
          loadingText: isFreeService ? 'Memproses klaim…' : 'Memproses pesanan…',
          errorTitle: isFreeService ? 'Klaim belum berhasil' : 'Pemesanan belum berhasil'
        }, async () => {
          const chosenPlan = form.elements.paymentPlan?.value || 'full';
          const freeClaim = chosenPlan === 'free';
          overlay.show(freeClaim ? 'COD' : chosenPlan === 'cash' ? 'Tunai' : 'DOKU');
          if (freeClaim) {
            overlay.setLabels(['Memeriksa profil akun', 'Membuat klaim gratis', 'Mengirim ke admin'], 'Memproses klaim gratis', 'Mohon tunggu sebentar.');
          } else {
            overlay.setLabels(
              ['Memeriksa data pemesanan', 'Membuat pesanan', quote ? 'Menyimpan permintaan penawaran' : 'Menyiapkan pembayaran', quote ? 'Mengirim permintaan penawaran' : 'Mengalihkan ke DOKU'],
              quote ? 'Mengirim permintaan penawaran' : 'Menyiapkan pembayaran',
              'Mohon tunggu. Proses biasanya hanya memerlukan beberapa saat.'
            );
          }
          const timer = setTimeout(() => overlay.updateStep(1), 900);
          const secondTimer = setTimeout(() => overlay.updateStep(2), 2600);
          let timeoutId;
          const timeout = new Promise((resolve, reject) => { timeoutId = setTimeout(() => reject(Object.assign(new Error('Proses memerlukan lebih dari 60 detik. Periksa halaman Pesanan saya sebelum mencoba lagi.'), { code: 'jasa-timeout' })), 60000); });
          const clearTimers = () => { clearTimeout(timer); clearTimeout(secondTimer); clearTimeout(timeoutId); };
          try {
            const result = await Promise.race([jasaRequest('jasa-checkout', {
              serviceId: service.id,
              categoryId: service.categoryId,
              packageId: orderPackage?.id || 'default',
              paymentPlan: chosenPlan,
              formData: { catatan: form.elements.catatan?.value || '' },
              schedule: needsDate ? {
                date: form.elements.scheduleDate.value,
                time: needsTime ? form.elements.scheduleTime.value : '',
                recurring: false,
                days: []
              } : {}
            }, user), timeout]);
            clearTimers();
            overlay.updateStep(2);
            overlay.finish();
            overlay.hide();
            if (result.paymentUrl) {
              setStatus('Pesanan berhasil dibuat. Mengalihkan ke pembayaran…', false, true);
              window.location.href = result.paymentUrl;
              return result;
            }
            if (freeClaim) showPopup('Klaim sudah diterima. Admin akan mengonfirmasi dalam 24 jam.', 'Klaim diterima', 'success');
            else if (quote) showPopup('Permintaan penawaran sudah diterima. Pantau di Pesanan saya.', 'Permintaan terkirim', 'success');
            else if (chosenPlan === 'cash') showPopup('Pesanan tunai sudah diterima. Admin akan mengonfirmasi dalam 24 jam.', 'Menunggu konfirmasi admin', 'success');
            await new Promise((resolve) => setTimeout(resolve, 900));
            window.location.href = `pesanan.html?orderId=${encodeURIComponent(result.orderId)}`;
            return result;
          } catch (error) {
            clearTimers();
            overlay.hide();
            throw error;
          }
        });
      });
    } catch (error) {
      setStatus(error.message || 'Detail layanan gagal dimuat.', true);
      jasaShowActionError('Detail layanan belum dapat dimuat', error, () => window.location.reload());
    }
    return;
  }

  /* ===================== PROFIL AKUN (satu-satunya sumber data pemesan) ===================== */
  if (page === 'jasa-account') {
    const user = await jasaWaitForUser();
    if (!user?.emailVerified) { loginPrompt(user ? 'Email akun Anda belum terverifikasi.' : 'Masuk untuk mengelola profil akun.'); return; }

    try {
      setStatus('Memuat profil akun…');
      let profile = await jasaLoadAccount(user);
      renderNav(user, profile);
      if (!content) return;
      const saved = profile.shipping || {};
      content.innerHTML = `
        <div data-jasa-readiness></div>
        <form class="jx-stack" data-jasa-account-form>
          <section class="panel form-panel">
            <h2>Informasi akun</h2>
            <div class="field">
              <label for="jasaAccountPhoto">Foto profil</label>
              <div class="jx-photo"><img data-jasa-account-photo-preview alt="Foto profil" hidden><input id="jasaAccountPhoto" name="profilePhoto" type="file" accept="image/jpeg,image/png,image/webp"></div>
              <small class="muted">JPG, PNG, atau WebP, maksimal 2 MB.</small>
            </div>
            <div class="form-row">
              <div class="field"><label for="jasaAccountName">Nama lengkap *</label><input id="jasaAccountName" name="name" type="text" maxlength="120" value="${escapeHtml(profile.name || user.displayName || '')}" required></div>
              <div class="field"><label for="jasaAccountPhone">Nomor HP/WhatsApp *</label><input id="jasaAccountPhone" name="phone" type="tel" autocomplete="tel" maxlength="40" value="${escapeHtml(profile.phone || saved.phone || '')}" required></div>
            </div>
            <div class="field"><label for="jasaAccountEmail">Email</label><input id="jasaAccountEmail" name="email" type="email" value="${escapeHtml(user.email || profile.email || '')}" readonly></div>
          </section>

          <section class="panel form-panel">
            <h2>Alamat layanan</h2>
            <p class="muted">Dipakai otomatis setiap kali memesan atau klaim layanan. Layanan tersedia di Kalimantan Selatan.</p>
            <div class="field"><label for="jasaAddress">Alamat lengkap *</label><textarea id="jasaAddress" name="address" maxlength="300" placeholder="Nama jalan, nomor rumah, RT/RW" required>${escapeHtml(saved.address || profile.address || '')}</textarea></div>
            <div class="form-row">
              <div class="field"><label for="jasaCity">Kota/Kabupaten *</label><select id="jasaCity" name="shippingCity"></select></div>
              <div class="field"><label for="jasaDistrict">Kecamatan *</label><select id="jasaDistrict" name="shippingDistrict" disabled></select></div>
            </div>
            <div class="form-row">
              <div class="field"><label for="jasaVillage">Kelurahan/Desa *</label><select id="jasaVillage" name="shippingVillage" disabled></select><input name="shippingVillageManual" maxlength="100" aria-label="Nama kelurahan/desa" placeholder="Ketik kelurahan/desa" hidden></div>
              <div class="field"><label for="jasaPostal">Kode pos (opsional)</label><input id="jasaPostal" name="postalCode" maxlength="10" inputmode="numeric" value="${escapeHtml(saved.postalCode || '')}"></div>
            </div>
            <div class="field"><label for="jasaMapsUrl">Titik lokasi di peta *</label><input id="jasaMapsUrl" name="mapsUrl" type="url" placeholder="Tempel link Google Maps (https://…)" value="${escapeHtml(saved.mapsUrl || '')}"></div>
            <div class="jx-actions" style="margin-top:0">
              <button class="btn btn-secondary" type="button" data-parse-map>Ambil dari link</button>
              <button class="btn btn-secondary" type="button" data-use-location>Gunakan lokasi saya</button>
            </div>
            <input type="hidden" name="latitude" value="${escapeHtml(saved.latitude ?? '')}">
            <input type="hidden" name="longitude" value="${escapeHtml(saved.longitude ?? '')}">
            <p class="jx-hint" data-location-status role="status"></p>
            <div class="jx-map" data-map-preview></div>
            <div class="field"><label for="jasaNoteLoc">Patokan / catatan lokasi (opsional)</label><textarea id="jasaNoteLoc" name="note" maxlength="300">${escapeHtml(saved.note || '')}</textarea></div>
          </section>

          <div><button class="btn btn-primary" type="submit">Simpan profil akun</button></div>
        </form>`;
      setStatus('');

      const form = content.querySelector('[data-jasa-account-form]');
      const readiness = content.querySelector('[data-jasa-readiness]');
      const photoInput = form.elements.profilePhoto;
      const photoPreview = form.querySelector('[data-jasa-account-photo-preview]');
      const mapPreview = form.querySelector('[data-map-preview]');
      const locationStatus = form.querySelector('[data-location-status]');
      let photoUrl = getUserPhotoUrl(profile);
      let photoThumbUrl = profile.photoThumbUrl || '';

      const renderReadiness = () => {
        const state = jasaProfileStatus(profile);
        readiness.innerHTML = `<section class="jx-status-card ${state.ready ? 'is-ready' : 'is-missing'}">
          <h3>${state.ready ? 'Profil sudah lengkap' : 'Profil belum lengkap'}</h3>
          <p>${state.ready ? 'Kamu bisa memesan atau klaim layanan dengan satu klik.' : `Yang belum diisi: ${escapeHtml(state.missing.join(', '))}.`}</p>
        </section>`;
        return state;
      };
      renderReadiness();

      const updatePhotoPreview = (source) => {
        photoPreview.onerror = () => { photoPreview.hidden = true; };
        if (!source) { photoPreview.removeAttribute('src'); photoPreview.hidden = true; return; }
        photoPreview.src = source;
        photoPreview.hidden = false;
      };
      updatePhotoPreview(photoUrl);
      photoInput.addEventListener('change', () => {
        const file = photoInput.files?.[0];
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
          photoInput.value = '';
          setStatus('Pilih foto JPG, PNG, atau WebP maksimal 2 MB.', true);
          return;
        }
        setStatus('');
        const reader = new FileReader();
        reader.onload = (event) => updatePhotoPreview(String(event.target?.result || ''));
        reader.readAsDataURL(file);
      });

      const getCoordinates = () => {
        const latText = String(form.elements.latitude.value || '').trim();
        const lngText = String(form.elements.longitude.value || '').trim();
        if (!latText || !lngText) return null;
        const latitude = Number(latText);
        const longitude = Number(lngText);
        return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
          ? { latitude, longitude } : null;
      };
      const updateMap = () => {
        const point = getCoordinates();
        if (!point) {
          mapPreview.innerHTML = '<div class="map-placeholder"><span class="material-symbols-outlined map-placeholder-icon">location_on</span></div>';
          return;
        }
        mapPreview.innerHTML = `<iframe title="Titik alamat" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${point.latitude},${point.longitude}&z=16&output=embed"></iframe>`;
      };
      const setPoint = (latitude, longitude, message) => {
        form.elements.latitude.value = String(Number(latitude.toFixed(6)));
        form.elements.longitude.value = String(Number(longitude.toFixed(6)));
        form.elements.mapsUrl.value = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
        locationStatus.textContent = message;
        updateMap();
      };
      const picker = bindKalselAddressSelects(form, saved.city ? saved : { city: profile.city || '' });
      updateMap();
      if (getCoordinates()) locationStatus.textContent = 'Titik lokasi tersimpan.';

      form.querySelector('[data-parse-map]').addEventListener('click', () => {
        const point = jasaParseMapsUrl(form.elements.mapsUrl.value);
        if (!point) { showPopup('Link Google Maps (https) tidak berisi koordinat yang valid. Coba tombol “Gunakan lokasi saya”.', 'Link tidak valid', 'error'); return; }
        setPoint(point.latitude, point.longitude, 'Koordinat diambil dari link Google Maps.');
      });
      const locateButton = form.querySelector('[data-use-location]');
      locateButton.addEventListener('click', () => {
        if (!navigator.geolocation) { showPopup('Browser Anda tidak mendukung pembacaan lokasi.', 'Lokasi tidak tersedia', 'error'); return; }
        locateButton.disabled = true;
        locationStatus.textContent = 'Mencari lokasi…';
        navigator.geolocation.getCurrentPosition((position) => {
          setPoint(position.coords.latitude, position.coords.longitude, 'Lokasi berhasil dipakai.');
          locateButton.disabled = false;
        }, (error) => {
          console.error('[jasa] gagal membaca lokasi:', error);
          locationStatus.textContent = 'Gagal mengambil lokasi.';
          showPopup('Izinkan akses lokasi di browser atau tempel link Google Maps.', 'Lokasi gagal', 'error');
          locateButton.disabled = false;
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
      });

      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitButton = form.querySelector('button[type="submit"]');
        const name = form.elements.name.value.trim();
        const phone = form.elements.phone.value.trim();
        const address = form.elements.address.value.trim();
        const region = picker ? picker.getValues() : { city: '', district: '', village: '' };
        const point = getCoordinates();
        const fail = (message) => { setStatus(message, true); showPopup(message, 'Data belum lengkap', 'error'); };
        if (!name) return fail('Nama lengkap wajib diisi.');
        if (!/^\+?[0-9][0-9\s().-]{6,23}$/.test(phone) || phone.replace(/\D/g, '').length < 8) return fail('Nomor HP belum valid.');
        if (!address) return fail('Alamat lengkap wajib diisi.');
        if (!region.city || !region.district || !region.village) return fail('Pilih kota/kabupaten, kecamatan, dan kelurahan/desa.');
        if (!point) return fail('Tentukan titik lokasi lewat link Google Maps atau lokasi saya.');
        if (point.latitude < -4.3 || point.latitude > -1.2 || point.longitude < 114.3 || point.longitude > 116.8) return fail('Titik peta harus berada di wilayah Kalimantan Selatan.');
        submitButton.disabled = true;
        setStatus('Menyimpan profil akun…');
        try {
          const file = photoInput.files?.[0];
          if (file) {
            photoUrl = await uploadProfilePhoto(file);
            photoThumbUrl = await createAvatarThumbDataUrl(photoUrl);
          } else if (photoUrl && !photoThumbUrl) {
            photoThumbUrl = await createAvatarThumbDataUrl(photoUrl);
          }
          const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${point.latitude},${point.longitude}`;
          const previous = profile.shipping || {};
          const updatedProfile = {
            name, phone,
            email: user.email || profile.email || '',
            photoUrl, photoThumbUrl,
            city: region.city,
            address,
            location: [address, `Kel./Desa ${region.village}`, `Kec. ${region.district}`, region.city, KALSEL_PROVINCE].join(', '),
            latitude: point.latitude,
            longitude: point.longitude,
            shipping: {
              ...previous,
              recipientName: previous.recipientName || name,
              phone, address,
              province: KALSEL_PROVINCE,
              city: region.city, district: region.district, village: region.village,
              postalCode: form.elements.postalCode.value.trim(),
              note: form.elements.note.value.trim(),
              latitude: point.latitude, longitude: point.longitude, mapsUrl,
              updatedAt: Date.now()
            },
            updatedAt: Date.now()
          };
          await setDoc(doc(db, 'marketplace_users', user.uid), updatedProfile, { merge: true });
          profile = { ...profile, ...updatedProfile, id: user.uid, uid: user.uid };
          setCurrentUser(profile, localStorage.getItem('gamon_marketplace_remember_me') === '1');
          writeStorage(STORAGE_KEYS.USERS, mergeUserIntoStorage(readStorage(STORAGE_KEYS.USERS, []), profile));
          renderNav(auth.currentUser, profile);
          photoInput.value = '';
          updatePhotoPreview(photoUrl);
          const state = renderReadiness();
          setStatus('Profil akun berhasil disimpan.', false, true);
          const returnTo = getSafeJasaReturnTo();
          if (state.ready && returnTo) {
            localStorage.removeItem('gamon_return_to');
            setStatus('Profil tersimpan. Mengembalikan Anda ke halaman sebelumnya…', false, true);
            setTimeout(() => { window.location.href = returnTo; }, 800);
          }
        } catch (error) {
          setStatus(error.message || 'Profil akun gagal disimpan.', true);
          jasaShowActionError('Profil akun belum tersimpan', error, null);
        } finally {
          submitButton.disabled = false;
        }
      });
    } catch (error) {
      setStatus(error.message || 'Profil akun gagal dimuat.', true);
      jasaShowActionError('Profil akun belum dapat dimuat', error, () => window.location.reload());
    }
    return;
  }

  /* ===================== PESANAN SAYA ===================== */
  if (page === 'jasa-orders') {
    const user = await jasaWaitForUser();
    if (!user || !user.emailVerified) { loginPrompt('Masuk dengan akun Gamon Space yang emailnya terverifikasi untuk melihat pesanan.'); return; }

    let orderListPage = 1;
    let orderData = [];
    let locateSelectedOrder = true;
    const ORDER_PAGE_SIZE = 8;
    const renderOrders = (orders) => {
      if (!content) return;
      const selectedId = new URLSearchParams(window.location.search).get('orderId') || '';
      const selected = orders.find((order) => order.id === selectedId);
      if (!orders.length) {
        content.innerHTML = '<div class="panel"><h2>Belum ada pesanan jasa</h2><p class="muted">Pesanan dan laporan pengerjaan akan tampil di sini setelah kamu memesan.</p><a class="btn btn-primary" href="index.html">Jelajahi jasa</a></div>';
        return;
      }
      const row = (label, value) => `<div><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`;
      let detail = '<article class="panel"><p class="muted">Pilih pesanan di daftar untuk melihat detail.</p></article>';
      if (selected) {
        const plan = selected.paymentPlan || 'full';
        const isFree = plan === 'free';
        const payments = Array.isArray(selected.payments) ? selected.payments : [];
        const paidAmount = Number.isSafeInteger(selected.paidAmount) ? selected.paidAmount : (selected.paymentStatus === 'PAID' ? Number(selected.totalAmount || 0) : 0);
        const remainingAmount = Number.isSafeInteger(selected.remainingAmount) ? selected.remainingAmount : Math.max(0, Number(selected.totalAmount || 0) - paidAmount);
        const planLabel = ({ full: 'Bayar online (DOKU)', dp: 'DP (DOKU)', cash: 'Tunai di tempat', free: 'Layanan gratis' })[plan] || '-';
        const amount = isFree ? 'GRATIS' : Number(selected.totalAmount || 0) ? jasaFormatRupiah(selected.totalAmount) : (selected.status === 'awaiting_quote' ? 'Menunggu penawaran' : '-');
        const mode = ['none', 'date', 'datetime', 'recurring'].includes(selected.scheduleMode) ? selected.scheduleMode : 'none';
        const addr = selected.address || selected.parent;
        const notes = Object.entries(selected.formData || {}).filter(([key, value]) => key !== 'mapsUrl' && String(value || '').trim());
        const visits = [...(Array.isArray(selected.visits) ? selected.visits : [])].sort((a, b) => Number(b.at || 0) - Number(a.at || 0));
        const hasBalance = plan === 'dp' && payments.some((payment) => payment.kind === 'balance' && payment.status === 'UNPAID' && Number(payment.expiresAt || 0) > Date.now() && /^https:\/\//i.test(payment.paymentUrl || ''));
        const rows = [
          row('Total', escapeHtml(amount)),
          row('Metode', escapeHtml(planLabel)),
          plan === 'dp' ? row('Dibayar / sisa', `${escapeHtml(jasaFormatRupiah(paidAmount))} / ${escapeHtml(jasaFormatRupiah(remainingAmount))}`) : '',
          plan === 'dp' ? row('Status bayar', escapeHtml(jasaPaymentStatusLabel(selected.paymentStatus || 'UNPAID'))) : '',
          mode === 'none' ? '' : row(selected.scheduleLabel || 'Jadwal', `${escapeHtml(selected.schedule?.date || '-')}${selected.schedule?.time ? ` · ${escapeHtml(selected.schedule.time)}` : ''}`),
          addr ? row('Alamat', `${escapeHtml(jasaFormatAddress(addr))}${addr.mapsUrl ? ` · <a href="${escapeHtml(addr.mapsUrl)}" target="_blank" rel="noopener noreferrer">Lihat peta</a>` : ''}`) : '',
          ...notes.map(([key, value]) => row(selected.formFieldLabels?.[key] || key, escapeHtml(value)))
        ].join('');
        const paymentHistory = plan !== 'dp' ? '' : `<div class="jx-block"><h3>Riwayat pembayaran</h3>${payments.length ? `<ul>${payments.map((payment) => `<li><strong>${escapeHtml(({ full: 'Pembayaran penuh', dp: 'DP', balance: 'Pelunasan', cash: 'Tunai' })[payment.kind] || 'Pembayaran')}:</strong> ${jasaFormatRupiah(payment.amount)} · ${escapeHtml(payment.method === 'CASH' ? 'Tunai' : 'DOKU')} · ${escapeHtml(jasaPaymentStatusLabel(payment.status || 'UNPAID'))}${payment.paidAt ? ` · ${escapeHtml(jasaFormatDate(payment.paidAt))}` : ''}</li>`).join('')}</ul>` : '<p class="muted">Belum ada pembayaran.</p>'}</div>`;
        const visitBlock = visits.length ? `<div class="jx-block"><h3>Laporan pengerjaan</h3>${visits.map((visit) => `<article class="jx-visit"><strong>${escapeHtml(visit.note || 'Laporan')}</strong><br><small>${escapeHtml(jasaFormatDate(visit.at))} · ${escapeHtml(visit.staffName || '-')}</small><p>${escapeHtml(visit.reportText || '')}</p></article>`).join('')}</div>` : '';
        const actions = [
          selected.status === 'awaiting_quote' ? '<p class="jx-note">Admin sedang menyiapkan penawaran harga.</p>' : '',
          selected.status === 'awaiting_confirmation' ? `<p class="jx-note">${isFree ? 'Klaim gratis menunggu konfirmasi admin (maksimal 24 jam).' : 'Pesanan tunai menunggu konfirmasi admin (maksimal 24 jam).'}</p>` : '',
          '<div class="jx-actions">',
          selected.status === 'awaiting_payment' ? '<button class="btn btn-primary" type="button" data-jasa-pay>Bayar / buka pembayaran</button><button class="btn btn-secondary" type="button" data-jasa-check>Periksa status pembayaran</button>' : '',
          hasBalance ? '<button class="btn btn-primary" type="button" data-jasa-pay-balance>Bayar sisa</button>' : '',
          (hasBalance && selected.status !== 'paid') ? '<button class="btn btn-secondary" type="button" data-jasa-check>Periksa status pembayaran</button>' : '',
          selected.status === 'paid' ? '<button class="btn btn-secondary" type="button" data-jasa-check>Perbarui status</button>' : '',
          ['awaiting_quote', 'awaiting_payment', 'awaiting_confirmation'].includes(selected.status) ? '<button class="btn btn-secondary" type="button" data-jasa-cancel>Batalkan pesanan</button>' : '',
          `<a class="btn btn-secondary" href="chat.html?orderId=${encodeURIComponent(selected.id)}">Tanya admin</a>`,
          '</div>'
        ].join('');
        detail = `<article class="panel jx-detail">
          <div class="jx-detail-head">
            <div><p class="eyebrow">${escapeHtml(selected.id)}</p><h2>${escapeHtml(selected.serviceName || 'Layanan jasa')}</h2></div>
            <span class="jx-pill is-${escapeHtml(selected.status)}">${escapeHtml(jasaStatusLabel(selected.status, selected))}</span>
          </div>
          ${selected.serviceImage ? `<img src="${escapeHtml(selected.serviceImage)}" alt="" loading="lazy" onerror="this.hidden=true" style="width:100%;max-height:280px;aspect-ratio:16/9;object-fit:cover;border-radius:16px">` : ''}
          <dl class="jx-meta">${rows}</dl>
          ${paymentHistory}${visitBlock}${actions}
        </article>`;
      }
      const selectedIndex = orders.findIndex((order) => order.id === selectedId);
      if (selectedIndex >= 0 && locateSelectedOrder) {
        orderListPage = Math.floor(selectedIndex / ORDER_PAGE_SIZE) + 1;
        locateSelectedOrder = false;
      }
      content.innerHTML = `<div class="jx-orders">
        <section class="panel"><h2>Pesanan saya</h2><div class="jx-order-list"></div></section>
        ${detail}
      </div>`;
      const orderList = content.querySelector('.jx-order-list');
      const page = paginateUserItems(orderList, orders, orderListPage, ORDER_PAGE_SIZE, goToOrderPage, 'pesanan');
      orderListPage = page.page;
      orderList.innerHTML = page.items.map((order) => `
        <a class="jx-order-link ${order.id === selectedId ? 'active' : ''}" href="pesanan.html?orderId=${encodeURIComponent(order.id)}">
          <strong>${escapeHtml(order.serviceName || 'Layanan jasa')}</strong>
          <span>${escapeHtml(order.id)} · ${escapeHtml(jasaStatusLabel(order.status, order))}</span>
          <b>${order.paymentPlan === 'free' ? 'GRATIS' : order.totalAmount ? jasaFormatRupiah(order.totalAmount) : (order.status === 'awaiting_quote' ? 'Menunggu penawaran' : '-')}</b>
        </a>`).join('');
      if (!selected) return;

      content.querySelector('[data-jasa-pay]')?.addEventListener('click', async (event) => {
        await jasaRun(event.currentTarget, { loadingText: 'Menyiapkan pembayaran…', errorTitle: 'Pembayaran belum dapat dibuka' }, async () => {
          const result = await jasaRequest('jasa-pay-again', { orderId: selected.id }, user);
          window.location.href = result.paymentUrl;
          return result;
        });
      });
      content.querySelector('[data-jasa-pay-balance]')?.addEventListener('click', async (event) => {
        await jasaRun(event.currentTarget, { loadingText: 'Menyiapkan pelunasan…', errorTitle: 'Pelunasan belum dapat dibuka' }, async () => {
          const result = await jasaRequest('jasa-pay-again', { orderId: selected.id, paymentKind: 'balance' }, user);
          window.location.href = result.paymentUrl;
          return result;
        });
      });
      content.querySelectorAll('[data-jasa-check]').forEach((checkButton) => checkButton.addEventListener('click', async (event) => {
        await jasaRun(event.currentTarget, { loadingText: 'Memeriksa status…', successMessage: 'Status pembayaran diperbarui', errorTitle: 'Status pembayaran belum diperiksa' }, async () => {
          const currentEntry = (selected.payments || []).find((payment) => payment.status === 'UNPAID' && payment.method === 'DOKU');
          await jasaRequest('jasa-check-payment', { orderId: selected.id, invoiceNumber: currentEntry?.invoiceNumber }, user);
          window.location.reload();
        });
      }));
      content.querySelector('[data-jasa-cancel]')?.addEventListener('click', (event) => {
        const button = event.currentTarget;
        showConfirm({
          title: 'Batalkan pesanan',
          message: selected.paymentPlan === 'free'
            ? 'Batalkan klaim ini? Layanan gratis hanya bisa diklaim satu kali, jadi klaim yang dibatalkan tidak bisa diajukan lagi.'
            : 'Apakah Anda yakin ingin membatalkan pesanan jasa ini?',
          confirmText: 'Ya, batalkan',
          tone: 'warning',
          onConfirm: () => jasaRun(button, { loadingText: 'Membatalkan…', successMessage: 'Pesanan berhasil dibatalkan', errorTitle: 'Pesanan belum dibatalkan' }, async () => {
            await jasaRequest('jasa-cancel-order', { orderId: selected.id }, user);
            window.location.reload();
          })
        });
      });
    };

    try {
      setStatus('Memuat pesanan jasa…');
      if (content) content.innerHTML = '<section class="panel" aria-busy="true"><p>Memuat pesanan jasa…</p></section>';
      const result = await jasaRequest('jasa-my-orders', {}, user);
      setStatus('');
      orderData = result.orders || [];
      renderOrders(orderData);
      const selectedId = new URLSearchParams(window.location.search).get('orderId');
      const selected = orderData.find((order) => order.id === selectedId);
      if (selected && (selected.status === 'awaiting_payment' || selected.payments?.some((payment) => payment.kind === 'balance' && payment.status === 'UNPAID'))) {
        jasaRequest('jasa-check-payment', { orderId: selected.id }, user)
          .then((checked) => {
            const index = orderData.findIndex((order) => order.id === selected.id);
            if (index >= 0 && checked.order) orderData[index] = checked.order;
            renderOrders(orderData);
          })
          .catch((error) => setStatus(error.message || 'Status pembayaran belum dapat diperiksa. Coba lagi.', true));
      }
    } catch (error) {
      setStatus(error.message || 'Pesanan jasa gagal dimuat.', true);
      jasaShowActionError('Pesanan belum dapat dimuat', error, () => window.location.reload());
      if (content) content.innerHTML = '<div class="panel" role="status">Pesanan belum dapat ditampilkan. Muat ulang halaman untuk mencoba lagi.</div>';
    }
  }
}
// === JASA END ===
 // === RENTAL START ===
// TEMPEL blok ini di marketplace/assets/app.js, tepat SETELAH baris "// === JASA END ==="
// (dan sebelum komentar "PRODUCT TOUR"). Memakai ulang: jasaRequest, jasaWaitForUser, jasaLoadAccount,
// callMarketplaceApi, loadPointsInfo, renderChatMessages, syncCurrentUserFromFirebase, dll.

const RENTAL_CATEGORIES = [
  { value: 'elektronik', label: 'Elektronik' },
  { value: 'kamera', label: 'Kamera & Gadget' },
  { value: 'outdoor', label: 'Outdoor' },
  { value: 'kendaraan', label: 'Kendaraan' },
  { value: 'pesta', label: 'Pesta & Acara' },
  { value: 'lainnya', label: 'Lainnya' }
];
const RENTAL_COLLATERALS = {
  ktp: 'KTP',
  sim: 'SIM',
  kartu_pelajar: 'Kartu Pelajar',
  kartu_mahasiswa: 'Kartu Mahasiswa (KTM)',
  kartu_pegawai: 'Kartu Pegawai/ID Karyawan',
  paspor: 'Paspor',
  lainnya: 'Identitas lain'
};
const RENTAL_DEFAULT_COLLATERALS = ['ktp', 'sim', 'kartu_pelajar', 'kartu_mahasiswa'];
const rentalCollateralKeys = (item) => {
  const list = Array.isArray(item?.collateralOptions) ? item.collateralOptions.filter((k) => RENTAL_COLLATERALS[k]) : [];
  return list.length ? list : RENTAL_DEFAULT_COLLATERALS;
};
const RENTAL_STATUS = {
  awaiting_confirmation: ['Menunggu konfirmasi', 'status-awaiting_confirmation'],
  confirmed: ['Dikonfirmasi', 'status-paid'],
  ongoing: ['Sedang disewa', 'status-shipped'],
  completed: ['Selesai', 'status-completed'],
  cancelled: ['Dibatalkan', 'status-cancelled'],
  expired: ['Kedaluwarsa', 'status-expired']
};
const RENTAL_HINT = {
  awaiting_confirmation: 'Menunggu admin mengonfirmasi (maksimal 24 jam). Stok sudah dicadangkan untukmu.',
  confirmed: 'Sewa dikonfirmasi. Datang atau terima barang sesuai tanggal sewa, siapkan uang tunai sebesar total sewa dan bawa identitas asli sebagai jaminan.',
  ongoing: 'Barang sedang kamu sewa. Kembalikan paling lambat pada tanggal kembali.',
  completed: 'Sewa selesai. Terima kasih! Poin sudah masuk ke akunmu dan kamu bisa memberi ulasan.',
  cancelled: 'Sewa ini dibatalkan.',
  expired: 'Admin tidak mengonfirmasi dalam 24 jam, sewa kedaluwarsa. Silakan ajukan ulang.'
};
const RENTAL_SIDEBAR_LINKS = [
  { href: 'dashboard.html', icon: 'dashboard', label: 'Dashboard' },
  { href: 'index.html', icon: 'inventory_2', label: 'Katalog' },
  { href: 'pesanan.html', icon: 'event_available', label: 'Sewa Saya' },
  { href: 'barang-saya.html', icon: 'inventory', label: 'Barang saya' },
  { href: 'sewa-masuk.html', icon: 'inbox', label: 'Sewa masuk' },
  { href: 'chat.html', icon: 'chat', label: 'Chat' },
  { href: 'profil.html', icon: 'person', label: 'Profil' }
];

const rentalCategoryLabel = (v) => (RENTAL_CATEGORIES.find((c) => c.value === v) || {}).label || 'Lainnya';
const rentalTodayWita = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
function rentalFormatDate(str) {
  const d = new Date(`${str}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
const rentalStars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const RENTAL_UNITS = { hour: { label: 'jam', max: 72 }, day: { label: 'hari', max: 30 }, week: { label: 'minggu', max: 8 } };
const rentalUnitOf = (o) => (RENTAL_UNITS[o?.priceUnit] ? o.priceUnit : 'day');
const rentalUnitLabel = (o) => RENTAL_UNITS[rentalUnitOf(o)].label;
const rentalPeriodText = (o) => (o.priceUnit === 'hour'
  ? `${rentalFormatDate(o.startDate)} ${o.startTime || ''} → ${rentalFormatDate(o.returnDate)} ${o.returnTime || ''}`
  : `${rentalFormatDate(o.startDate)} → ${rentalFormatDate(o.returnDate)}`);
const rentalDurationText = (o) => o.durationLabel || `${Number(o.days) || 0} hari`;
function renderRentalSidebar() {
  const nav = document.querySelector('.sidebar nav');
  if (!nav) return;
  const file = window.location.pathname.split('/').pop() || 'index.html';
  const active = file === 'item.html' ? 'index.html' : file;
  nav.innerHTML = RENTAL_SIDEBAR_LINKS.map((l) =>
    `<a class="${l.href === active ? 'active' : ''}" href="${l.href}"><span class="material-symbols-outlined" style="font-size:17px;vertical-align:middle;">${l.icon}</span> ${l.label}</a>`).join('');
}

function rentalRenderNav(user) {
  const nav = document.querySelector('[data-rental-nav]');
  if (!nav) return;
  nav.innerHTML = user
    ? '<a class="btn btn-secondary" href="../../index.html">Gamon Space</a><a class="btn btn-secondary" href="index.html">Katalog</a><a class="btn btn-secondary" href="pesanan.html">Sewa saya</a><a class="btn btn-secondary" href="dashboard.html">Dashboard</a><a class="btn btn-primary" href="../../index.html" data-rental-logout>Keluar</a>'
    : '<a class="btn btn-secondary" href="../../index.html">Gamon Space</a><a class="btn btn-secondary" href="index.html">Katalog</a><a class="btn btn-secondary" href="masuk.html">Masuk</a><a class="btn btn-primary" href="daftar.html">Daftar</a>';
  nav.querySelector('[data-rental-logout]')?.addEventListener('click', (event) => {
    event.preventDefault();
    showConfirm({ title: 'Keluar dari akun?', message: 'Anda akan keluar dari akun dan kembali ke halaman utama.', confirmText: 'Keluar', cancelText: 'Batal', tone: 'warning', onConfirm: () => handleLogout() });
  });
}

async function rentalBoot(needLogin) {
  const user = await jasaWaitForUser();
  const ok = Boolean(user && user.emailVerified && String(user.email || '').toLowerCase() !== ADMIN_ACCOUNT_EMAIL);
  if (needLogin && !ok) { window.location.replace('masuk.html'); return null; }
  if (ok) {
    try { await syncCurrentUserFromFirebase(user, localStorage.getItem('gamon_marketplace_remember_me') === '1'); }
    catch (error) { console.error('[rental] gagal sinkron sesi:', error); }
  }
  rentalRenderNav(ok ? user : null);
  return ok ? user : null;
}

// Foto rental dibingkai 3:4 (potret). Foto yang rasionya melenceng jauh tampil utuh (contain), bukan terpotong.
function rentalBindImageFit() {
  if (window.__rentalImageFitBound) return;
  window.__rentalImageFitBound = true;
  const TARGET = 3 / 4;
  document.addEventListener('load', (event) => {
    const img = event.target;
    if (!img || img.tagName !== 'IMG' || !img.matches('.rt-card > img, .rt-main')) return;
    if (!img.naturalWidth || !img.naturalHeight) return;
    const diff = Math.abs(img.naturalWidth / img.naturalHeight - TARGET) / TARGET;
    img.classList.toggle('is-fit', diff > 0.08);
  }, true); // event load tidak bubbling, jadi pakai capture
}
// Skeleton loading rental. Pesan "koneksi lambat" muncul sendiri lewat CSS setelah 6 detik.
function rentalSkeleton(kind, n = 4) {
  const hint = '<p class="rt-sk-hint" role="status">Koneksi lambat, masih memuat data…</p>';
  const rep = (html, count) => Array.from({ length: count }, () => html).join('');
  if (kind === 'cards') {
    return rep('<div class="rt-sk-card" aria-hidden="true"><span class="sk rt-sk-img"></span><div class="rt-sk-body"><span class="sk rt-sk-pill"></span><span class="sk rt-sk-line"></span><span class="sk rt-sk-line rt-sk-w60"></span></div></div>', n) + hint;
  }
  if (kind === 'rows') {
    return `<div class="rt-sk-rows" aria-hidden="true">${rep('<div class="rt-sk-row"><span class="sk rt-sk-thumb"></span><div><span class="sk rt-sk-line"></span><span class="sk rt-sk-line rt-sk-w60"></span></div></div>', n)}</div>`;
  }
  if (kind === 'orders') {
    return `<div class="rt-order-list" aria-hidden="true">${rep('<div class="rt-sk-order"><span class="sk rt-sk-line"></span><span class="sk rt-sk-line rt-sk-w60"></span><span class="sk rt-sk-line rt-sk-w40"></span></div>', n)}</div>${hint}`;
  }
  if (kind === 'order-detail') {
    const card = '<div class="rt-sk-panel"><span class="sk rt-sk-line rt-sk-w40"></span><span class="sk rt-sk-line"></span><span class="sk rt-sk-line rt-sk-w60"></span></div>';
    return `<div aria-hidden="true" style="display:grid;gap:14px"><span class="sk rt-sk-back"></span><span class="sk rt-sk-banner"></span><div class="order-detail-grid"><div>${card}</div><div>${card}</div></div></div>${hint}`;
  }
  if (kind === 'detail') {
    return `<section class="panel rt-detail" aria-busy="true"><div><span class="sk rt-sk-hero"></span></div><div class="rt-sk-stack" aria-hidden="true"><span class="sk rt-sk-pill"></span><span class="sk rt-sk-title"></span><span class="sk rt-sk-line rt-sk-w40"></span><span class="sk rt-sk-line"></span><span class="sk rt-sk-line rt-sk-w60"></span><span class="sk rt-sk-block"></span></div></section>${hint}`;
  }
  return '';
}
async function initRentalPage(page) {
  const protectedPages = ['rental-dashboard', 'rental-orders', 'rental-chat', 'rental-profile', 'rental-my-items', 'rental-incoming'];
  rentalBindImageFit();
  renderRentalSidebar();
  bindLogoutButtons();
  bindMobileSidebar();  // Katalog tidak butuh login: muat langsung, paralel dengan pengecekan sesi.
  if (page === 'rental-home') {
    const homeJob = renderRentalHome().catch((error) => {
      console.error('[rental] halaman gagal dimuat:', error);
      showPopup(error.message || 'Halaman gagal dimuat. Muat ulang.', 'Gagal', 'error');
    });
    await rentalBoot(false);
    hydrateUserProfileUI();
    return homeJob;
  }
  const user = await rentalBoot(protectedPages.includes(page));
  if (protectedPages.includes(page) && !user) return;
  hydrateUserProfileUI();
  try {
    if (page === 'rental-home') return await renderRentalHome();
    if (page === 'rental-item') return await renderRentalItem(user);
    if (page === 'rental-dashboard') return await renderRentalDashboard(user);
    if (page === 'rental-orders') return await renderRentalOrders(user);
    if (page === 'rental-chat') return await renderRentalChat(user);
    if (page === 'rental-my-items') return await renderRentalMyItems(user);
    if (page === 'rental-incoming') return await renderRentalIncoming(user);
    if (page === 'rental-profile') return renderProfile();
  } catch (error) {
    console.error('[rental] halaman gagal dimuat:', error);
    showPopup(error.message || 'Halaman gagal dimuat. Muat ulang.', 'Gagal', 'error');
  }
}

/* ===================== KATALOG (index.html) ===================== */
async function renderRentalHome() {
  const grid = document.querySelector('[data-rental-grid]');
  const filterBox = document.querySelector('[data-rental-filters]');
  const searchInput = document.querySelector('[data-rental-search]');
  if (!grid) return;
  const PAGE_SIZE = 12;
  let items = [];
  let category = 'all';
  let ownerFilter = 'all';
  let currentPage = 1;

  const draw = () => {
    const q = String(searchInput?.value || '').trim().toLocaleLowerCase('id');
    const list = items.filter((i) => (category === 'all' || i.category === category) &&
      (ownerFilter === 'all' || (i.ownerType === 'user' ? 'user' : 'official') === ownerFilter) &&
      (!q || i.name.toLocaleLowerCase('id').includes(q)));
    const page = paginateUserItems(grid, list, currentPage, PAGE_SIZE, goToPage, 'barang');
    currentPage = page.page;
    if (!list.length) { grid.innerHTML = '<p class="muted">Belum ada barang yang cocok.</p>'; return; }
    grid.innerHTML = page.items.map((i) => {
      const img = safeMarketplaceImageUrl(i.imageUrl);
      const rating = i.ratingCount ? `★ ${(i.ratingSum / i.ratingCount).toFixed(1)} (${i.ratingCount})` : 'Belum ada ulasan';
      const ownerBadge = i.ownerType === 'user'
        ? `<span class="rt-owner-badge user">${i.ownerPhotoThumb ? `<img src="${escapeHtml(safeMarketplaceImageUrl(i.ownerPhotoThumb))}" alt="">` : ''}Milik pengguna: ${escapeHtml(i.ownerName || 'Pemilik')}</span>`
        : '<span class="rt-owner-badge official">✔ Resmi Rental Mantan</span>';
      return `<a class="rt-card" href="item.html?id=${encodeURIComponent(i.id)}">
        ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(i.name)}" loading="lazy">` : '<div class="rt-noimg">Tanpa foto</div>'}
        <div class="rt-card-body">
          <span class="rt-tag ${i.stock <= 0 ? 'out' : ''}">${i.stock <= 0 ? 'Tidak tersedia' : escapeHtml(rentalCategoryLabel(i.category))}</span>
          ${ownerBadge}
          <h3>${escapeHtml(i.name)}</h3>
          <div class="rt-price">${formatCurrency(i.pricePerDay)} <span class="rt-meta">/ ${rentalUnitLabel(i)}</span></div>
          <div class="rt-meta">${rating}${i.rentedCount ? ` · disewa ${i.rentedCount}x` : ''}</div>
        </div></a>`;
    }).join('');
  };

  function goToPage(page) {
    currentPage = page;
    draw();
  }

  if (filterBox) {
    filterBox.innerHTML = `<div class="rt-filter-row">${[{ value: 'all', label: 'Semua' }, ...RENTAL_CATEGORIES]
      .map((c) => `<button type="button" class="rt-chip ${c.value === 'all' ? 'is-active' : ''}" data-cat="${c.value}">${c.label}</button>`).join('')}</div>
      <div class="rt-filter-row" aria-label="Jenis pemilik">${[['all', 'Semua pemilik'], ['official', 'Resmi'], ['user', 'Pengguna']]
        .map(([value, label]) => `<button type="button" class="rt-chip ${value === 'all' ? 'is-active' : ''}" data-owner="${value}">${label}</button>`).join('')}</div>`;
    filterBox.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-cat]');
      const ownerBtn = event.target.closest('[data-owner]');
      if (!btn && !ownerBtn) return;
      if (btn) category = btn.dataset.cat;
      if (ownerBtn) ownerFilter = ownerBtn.dataset.owner;
      currentPage = 1;
      const group = ownerBtn ? '[data-owner]' : '[data-cat]';
      filterBox.querySelectorAll(group).forEach((b) => b.classList.toggle('is-active', b === (ownerBtn || btn)));
      draw();
    });
  }
  searchInput?.addEventListener('input', () => { currentPage = 1; draw(); });

  const CACHE_KEY = 'rental_items_cache_v1';
  const load = async () => {
    // Tampilkan data tersimpan (maks 10 menit) langsung, lalu perbarui di belakang layar.
    let hadCache = false;
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Array.isArray(cached.items) && Date.now() - cached.at < 10 * 60 * 1000) {
        items = cached.items;
        draw();
        hadCache = true;
      }
    } catch (e) { /* abaikan */ }
    if (!hadCache) {
      const savedCount = parseInt(localStorage.getItem('rental_items_count') || '', 10);
      grid.innerHTML = rentalSkeleton('cards', savedCount >= 1 ? Math.min(savedCount, 8) : 4);
    }

    try {
      const response = await withTimeout(fetch('/api/marketplace?action=rental-public-items'), 15000, 'Memuat katalog');
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Katalog gagal dimuat.');
      items = data.items || [];
      draw();
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), items })); } catch (e) { /* abaikan */ }
      try { localStorage.setItem('rental_items_count', String(items.length)); } catch (e) { /* abaikan */ }
    } catch (error) {
      console.error('[rental] katalog gagal:', error);
      if (hadCache) return; // data lama tetap tampil
      grid.innerHTML = '<p class="commerce-error">Katalog belum bisa dimuat. <button class="btn btn-secondary" type="button" data-retry>Coba lagi</button></p>';
      grid.querySelector('[data-retry]')?.addEventListener('click', load);
    }
  };
  await load();
}

/* ===================== DETAIL + FORM SEWA (item.html) ===================== */
async function renderRentalItem(user) {
  const root = document.querySelector('[data-rental-item]');
  if (!root) return;
  const id = (new URLSearchParams(window.location.search).get('id') || '').trim();
  const notFound = '<section class="panel"><h2>Barang tidak ditemukan</h2><p class="muted">Barang mungkin sudah tidak disewakan.</p><a class="btn btn-primary" href="index.html">Kembali ke katalog</a></section>';
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(id)) { root.innerHTML = notFound; return; }
    root.innerHTML = rentalSkeleton('detail');

  let snap;
  try { snap = await withTimeout(getDoc(doc(db, 'rental_items', id)), 15000, 'Memuat barang'); }
  catch (error) { console.error(error); root.innerHTML = '<section class="panel"><p class="commerce-error">Barang gagal dimuat. Muat ulang halaman.</p></section>'; return; }
  if (!snap.exists() || snap.data().active === false) { root.innerHTML = notFound; return; }

  const item = { id: snap.id, ...snap.data() };
  item.ownerType = item.ownerType === 'user' ? 'user' : 'official';
  const ownItem = item.ownerType === 'user' && item.ownerId === user?.uid;
  const images = (Array.isArray(item.images) ? item.images : []).map(safeMarketplaceImageUrl).filter(Boolean);
  const price = Number(item.pricePerDay) || 0;
  const stock = Number.isInteger(Number(item.stock)) && Number(item.stock) >= 0 ? Number(item.stock) : 1;
  const unit = rentalUnitOf(item);
  const unitLabel = RENTAL_UNITS[unit].label;
  const maxDur = RENTAL_UNITS[unit].max;
  const minDur = Math.max(1, Number(item.minDuration) || 1);
  const collateralKeys = rentalCollateralKeys(item);
  const collateralLabels = collateralKeys.map((k) => RENTAL_COLLATERALS[k]);
  const profile = user ? await jasaLoadAccount(user) : null;
  const phoneValid = profile && /^\+?[0-9\s().-]{8,24}$/.test(String(profile.phone || profile.shipping?.phone || ''));
  const profileOk = Boolean(profile && String(profile.name || '').trim() && phoneValid);
  const addressOk = profile ? getShippingAddressFromUser(profile).complete : false;
  const profileLink = `profil.html?returnTo=${encodeURIComponent(`item.html?id=${id}`)}`;
  const rating = item.ratingCount ? `${(item.ratingSum / item.ratingCount).toFixed(1)} dari 5 (${item.ratingCount} ulasan)` : 'Belum ada ulasan';
  const today = rentalTodayWita();

  const dateFields = unit === 'day'
    ? `<div class="form-row">
        <div class="field"><label for="rtStart">Tanggal mulai sewa</label><input id="rtStart" name="startDate" type="date" min="${today}" required></div>
        <div class="field"><label for="rtEnd">Tanggal kembali</label><input id="rtEnd" name="endDate" type="date" min="${today}" required></div>
      </div>
      <p class="rt-hint">Hitungan per 24 jam: ambil tanggal 10, kembali tanggal 12 = 2 hari.${minDur > 1 ? ` Minimal sewa ${minDur} hari.` : ''}</p>`
    : unit === 'hour'
      ? `<div class="form-row">
        <div class="field"><label for="rtStart">Tanggal mulai</label><input id="rtStart" name="startDate" type="date" min="${today}" required></div>
        <div class="field"><label for="rtTime">Jam mulai</label><input id="rtTime" name="startTime" type="time" step="900" value="09:00" required></div>
      </div>
      <div class="field"><label for="rtDur">Lama sewa (jam)</label><input id="rtDur" name="duration" type="number" min="${minDur}" max="${maxDur}" value="${minDur}" required></div>`
      : `<div class="form-row">
        <div class="field"><label for="rtStart">Tanggal mulai</label><input id="rtStart" name="startDate" type="date" min="${today}" required></div>
        <div class="field"><label for="rtDur">Lama sewa (minggu)</label><input id="rtDur" name="duration" type="number" min="${minDur}" max="${maxDur}" value="${minDur}" required></div>
      </div>`;

  let formBlock;
  if (ownItem) formBlock = '<p class="rt-tag out">Ini barang milikmu</p>';
  else if (stock <= 0) formBlock = '<p class="rt-tag out">Barang sedang tidak tersedia</p>';
  else if (!user) formBlock = '<p class="muted">Masuk dulu untuk mengajukan sewa.</p><a class="btn btn-primary" href="masuk.html">Masuk</a> <a class="btn btn-secondary" href="daftar.html">Daftar</a>';
  else if (!profileOk) formBlock = `<p class="commerce-error">Lengkapi nama dan nomor HP di Profil dulu.</p><a class="btn btn-primary" href="${profileLink}">Lengkapi profil</a>`;
  else formBlock = `<form class="rt-form" data-rt-form novalidate>
      ${dateFields}
      <div class="field"><label for="rtQty">Jumlah unit</label><input id="rtQty" name="qty" type="number" min="1" max="${stock}" value="1" required></div>
      <div class="field"><label>Serah terima</label>
        <div class="rt-radio">
          <label><input type="radio" name="handover" value="pickup" checked> ${item.ownerType === 'user' ? 'Sepakati lokasi dengan pemilik lewat chat' : 'Ambil di lokasi'}</label>
          ${item.ownerType !== 'user' || item.deliveryEnabled === true ? `<label><input type="radio" name="handover" value="delivery"> Diantar ke alamat profil${item.ownerType === 'user' ? ` (${formatCurrency(item.deliveryFee || 0)})` : ' (gratis ongkir)'}</label>` : ''}
        </div>
        <small class="muted" data-rt-addr-hint hidden>${addressOk ? 'Barang diantar ke alamat di Profil.' : `Alamat Profil belum lengkap. <a href="${profileLink}">Lengkapi alamat</a>.`}</small>
      </div>
      <div class="field"><label for="rtCollateral">Jaminan identitas (asli)</label>
        <select id="rtCollateral" name="collateral" required>
          <option value="">Pilih jenis jaminan</option>
          ${collateralKeys.map((k) => `<option value="${escapeHtml(k)}">${escapeHtml(RENTAL_COLLATERALS[k])}</option>`).join('')}
        </select>
        <input name="collateralNote" type="text" maxlength="80" placeholder="Sebutkan jenis identitas" style="margin-top:8px" hidden>
        <small class="muted">Identitas asli diserahkan saat serah terima dan dikembalikan saat barang kembali. Kami tidak meminta foto atau nomor identitas lewat website.</small>
      </div>
      <div class="field"><label for="rtNote">Catatan (opsional)</label><textarea id="rtNote" name="note" maxlength="300" rows="2"></textarea></div>
      <p class="rt-avail" data-rt-avail role="status"></p>
      <div class="rt-summary" data-rt-summary></div>
      <p class="rt-error" data-rt-error role="alert"></p>
      <button class="btn btn-primary" type="submit" data-rt-submit>Ajukan sewa (bayar tunai)</button>
      <small class="muted">Pembayaran COD: tunai langsung ${item.ownerType === 'user' ? 'antara penyewa dan pemilik' : 'saat serah terima'}. ${item.ownerType === 'user' ? 'Pemilik akan mengonfirmasi sewa.' : 'Pesanan perlu dikonfirmasi admin (maksimal 24 jam).'}</small>
    </form>`;

  root.innerHTML = `
    <section class="panel rt-detail">
      <div>
        ${images.length ? `<img class="rt-main" data-rt-main src="${escapeHtml(images[0])}" alt="${escapeHtml(item.name)}">` : '<div class="rt-noimg rt-noimg-main">Tanpa foto</div>'}
        ${images.length > 1 ? `<div class="rt-thumbs">${images.map((s, i) => `<button type="button" data-rt-thumb="${i}" aria-label="Foto ${i + 1}"><img src="${escapeHtml(s)}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div>
        <span class="eyebrow">${escapeHtml(rentalCategoryLabel(item.category))}</span>
        ${item.ownerType === 'user'
          ? `<div class="rt-owner-card"><span class="rt-owner-badge user">${item.ownerPhotoThumb ? `<img src="${escapeHtml(safeMarketplaceImageUrl(item.ownerPhotoThumb))}" alt="">` : ''}Milik pengguna: ${escapeHtml(item.ownerName || 'Pemilik')}</span><p><strong>${escapeHtml(item.ownerName || 'Pemilik')}</strong>${item.areaText ? ` · ${escapeHtml(item.areaText)}` : ''}</p><small>${Number(item.ratingCount) || 0} ulasan · disewa ${Number(item.rentedCount) || 0}x</small><p class="rt-disclaimer">Transaksi langsung antara kamu dan pemilik. Rental Mantan hanya perantara.</p></div>`
          : '<span class="rt-owner-badge official">✔ Resmi Rental Mantan</span>'}
        <h1 style="margin:10px 0;font-size:1.8rem">${escapeHtml(item.name || 'Barang')}</h1>
        <p class="rt-price" style="font-size:1.4rem">${formatCurrency(price)} <span class="rt-meta">/ ${unitLabel}</span></p>
        <p class="rt-meta">${minDur > 1 ? `Minimal sewa ${minDur} ${unitLabel} · ` : ''}Jaminan: identitas asli (${escapeHtml(collateralLabels.join(', '))}), dikembalikan saat barang kembali · Stok ${stock} unit · ${rating}</p>
        <p style="white-space:pre-line;margin-top:12px">${escapeHtml(item.description || '')}</p>
        ${formBlock}
        <p style="margin-top:12px"><a class="btn btn-secondary" href="chat.html?itemId=${encodeURIComponent(id)}&itemName=${encodeURIComponent(item.name || '')}">${item.ownerType === 'user' ? 'Tanya pemilik' : 'Tanya admin'}</a></p>
      </div>
    </section>
    <section class="panel"><h2>Ulasan penyewa</h2><div data-rt-reviews>${rentalSkeleton('rows', 2)}</div></section>`;

  root.querySelectorAll('[data-rt-thumb]').forEach((btn) => btn.addEventListener('click', () => {
    const main = root.querySelector('[data-rt-main]');
    if (main) main.src = images[Number(btn.dataset.rtThumb)];
  }));

  getDocs(query(collection(db, 'rental_reviews'), where('itemId', '==', id))).then((rs) => {
    const list = rs.docs.map((d) => d.data()).sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt)).slice(0, 10);
    root.querySelector('[data-rt-reviews]').innerHTML = list.length ? list.map((r) =>
      `<div class="rt-review"><div class="rt-stars">${rentalStars(Math.max(1, Math.min(5, Number(r.rating) || 1)))}</div><p>${r.comment ? escapeHtml(r.comment) : '<em>Tanpa komentar.</em>'}</p><small class="muted">${escapeHtml(r.buyerName || 'Penyewa')}</small></div>`).join('')
      : '<p class="muted">Belum ada ulasan.</p>';
  }).catch(() => { root.querySelector('[data-rt-reviews]').innerHTML = '<p class="muted">Ulasan belum bisa dimuat.</p>'; });

  const form = root.querySelector('[data-rt-form]');
  if (!form) return;
  const f = form.elements;
  const availEl = form.querySelector('[data-rt-avail]');
  const summaryEl = form.querySelector('[data-rt-summary]');
  const errorEl = form.querySelector('[data-rt-error]');
  const submitBtn = form.querySelector('[data-rt-submit]');
  const addrHint = form.querySelector('[data-rt-addr-hint]');
  let fee = 0;
  let available = null;
  let timer = null;

  const addDays = (dateStr, n) => new Date(Date.parse(`${dateStr}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

  const values = () => {
    const startDate = f.startDate.value;
    let duration = 0;
    if (unit === 'day') {
      const a = Date.parse(`${startDate}T00:00:00Z`);
      const b = Date.parse(`${f.endDate.value}T00:00:00Z`);
      duration = Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86400000) : 0;
    } else {
      duration = Math.trunc(Number(f.duration.value));
    }
    return {
      startDate, startTime: unit === 'hour' ? f.startTime.value : '', duration,
      qty: Math.trunc(Number(f.qty.value)),
      handover: form.querySelector('[name="handover"]:checked').value,
      collateral: f.collateral.value, collateralNote: f.collateralNote.value.trim()
    };
  };
  const validRange = (v) => v.startDate && v.duration >= minDur && v.duration <= maxDur && (unit !== 'hour' || v.startTime);
  const collateralText = (v) => v.collateral === 'lainnya' ? (v.collateralNote || 'Identitas lain') : (RENTAL_COLLATERALS[v.collateral] || '');
  const endText = (v) => {
    if (!v.startDate || !(v.duration > 0)) return '';
    const startMs = Date.parse(`${v.startDate}T${unit === 'hour' ? (v.startTime || '00:00') : '00:00'}:00Z`);
    if (!Number.isFinite(startMs)) return '';
    const addMs = v.duration * (unit === 'hour' ? 3600000 : unit === 'week' ? 7 * 86400000 : 86400000);
    const d = new Date(startMs + addMs);
    const date = rentalFormatDate(d.toISOString().slice(0, 10));
    return unit === 'hour' ? `${date} ${d.toISOString().slice(11, 16)}` : date;
  };

  // Tanggal kembali otomatis mengikuti tanggal mulai + minimal durasi.
  const syncEndDate = (force) => {
    if (unit !== 'day' || !f.startDate.value) return;
    const minEnd = addDays(f.startDate.value, minDur);
    f.endDate.min = minEnd;
    if (force || !f.endDate.value || f.endDate.value < minEnd) f.endDate.value = minEnd;
  };

  const recalc = () => {
    const v = values();
    if (addrHint) addrHint.hidden = v.handover !== 'delivery';
    f.collateralNote.hidden = v.collateral !== 'lainnya';
    const dur = v.duration >= 1 ? v.duration : 0;
    const qty = v.qty >= 1 ? v.qty : 0;
    const rent = price * qty * dur;
    const delivery = v.handover === 'delivery' ? fee : 0;
    const row = (a, b, strong) => `<div class="order-sum-row ${strong ? 'is-total' : ''}"><span>${a}</span><span>${b}</span></div>`;
    const cText = collateralText(v);
    const until = endText(v);
    summaryEl.innerHTML = row(`${formatCurrency(price)} × ${qty} unit × ${dur} ${unitLabel}`, formatCurrency(rent))
      + (v.handover === 'delivery' ? row('Ongkos antar', formatCurrency(fee)) : '')
      + row('Total tunai saat serah terima', formatCurrency(rent + delivery), true)
      + (cText ? row('Jaminan identitas (dipegang admin)', escapeHtml(cText)) : '')
      + (until ? `<small class="muted">Kembali paling lambat: ${escapeHtml(until)}</small>` : '');
  };

  const checkAvail = () => {
    clearTimeout(timer);
    const v = values();
    available = null;
    if (!validRange(v)) { availEl.className = 'rt-avail'; availEl.textContent = ''; return; }
    availEl.className = 'rt-avail';
    availEl.textContent = 'Memeriksa ketersediaan…';
    timer = setTimeout(async () => {
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
        const r = await fetch('/api/marketplace?action=rental-check', { method: 'POST', headers, body: JSON.stringify({ itemId: id, startDate: v.startDate, startTime: v.startTime, duration: v.duration }) });
        const data = await r.json();
        if (!r.ok || !data.success) throw new Error(data.message || 'Gagal memeriksa.');
        available = data.available; fee = Number(data.deliveryFee) || 0;
        availEl.className = `rt-avail ${available > 0 ? 'ok' : 'no'}`;
        availEl.textContent = available > 0 ? `Tersedia ${available} unit pada waktu itu.` : 'Tidak tersedia pada waktu itu. Coba waktu lain.';
        recalc();
      } catch (error) { availEl.className = 'rt-avail no'; availEl.textContent = error.message; }
    }, 350);
  };

  f.startDate.addEventListener('change', () => { syncEndDate(true); recalc(); checkAvail(); });
  form.addEventListener('input', () => { recalc(); checkAvail(); });
  form.addEventListener('change', () => { syncEndDate(false); recalc(); checkAvail(); });
  recalc();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.textContent = '';
    const v = values();
    if (!v.startDate) { errorEl.textContent = 'Pilih tanggal mulai sewa.'; return; }
    if (unit === 'hour' && !v.startTime) { errorEl.textContent = 'Pilih jam mulai.'; return; }
    if (unit === 'day' && !f.endDate.value) { errorEl.textContent = 'Pilih tanggal kembali.'; return; }
    if (!(v.duration >= minDur && v.duration <= maxDur)) { errorEl.textContent = `Lama sewa harus ${minDur} sampai ${maxDur} ${unitLabel}.`; return; }
    if (!(v.qty >= 1 && v.qty <= stock)) { errorEl.textContent = `Jumlah unit harus 1 sampai ${stock}.`; return; }
    if (!v.collateral || !collateralKeys.includes(v.collateral)) { errorEl.textContent = 'Pilih jenis jaminan identitas.'; return; }
    if (v.collateral === 'lainnya' && v.collateralNote.length < 3) { errorEl.textContent = 'Sebutkan jenis identitas yang dijadikan jaminan.'; return; }
    if (v.handover === 'delivery' && !addressOk) { errorEl.textContent = 'Lengkapi alamat dan titik peta di Profil untuk layanan antar.'; return; }
    if (available !== null && v.qty > available) { errorEl.textContent = 'Jumlah melebihi unit yang tersedia pada waktu itu.'; return; }
    setButtonLoading(submitBtn, true, 'Mengirim…');
    try {
      const result = await jasaRequest('rental-create-order', { itemId: id, ...v, note: f.note.value }, user);
      showToast(item.ownerType === 'user' ? 'Sewa diajukan. Menunggu konfirmasi pemilik.' : 'Sewa diajukan. Menunggu konfirmasi admin.', 'success');
      window.location.href = `pesanan.html?orderId=${encodeURIComponent(result.orderId)}`;
    } catch (error) {
      errorEl.textContent = error.message || 'Pengajuan gagal. Coba lagi.';
      setButtonLoading(submitBtn, false);
      submitBtn.textContent = 'Ajukan sewa (bayar tunai)';
    }
  });
}

/* ===================== DASHBOARD ===================== */
async function renderRentalDashboard(user) {
  const uid = user.uid;
    document.querySelectorAll('[data-rt-stat]').forEach((el) => { el.textContent = '…'; });
  const recentBox = document.querySelector('[data-rt-recent]');
  if (recentBox) recentBox.innerHTML = rentalSkeleton('rows', 3);
  const [ordersRes, chatsRes, pointsRes, incomingRes, ownedItemsRes] = await Promise.allSettled([
    getDocs(query(collection(db, 'rental_orders'), where('userId', '==', uid))),
    getDocs(query(collection(db, 'rental_chats'), where('buyerId', '==', uid))),
    loadPointsInfo(),
    jasaRequest('rental-owner-orders', {}, user),
    jasaRequest('rental-owner-my-items', {}, user)
  ]);
  const orders = ordersRes.status === 'fulfilled' ? ordersRes.value.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  const unread = chatsRes.status === 'fulfilled' ? chatsRes.value.docs.reduce((n, d) => n + Math.max(0, Number(d.data().unreadForUser || 0)), 0) : 0;
  const points = pointsRes.status === 'fulfilled' ? pointsRes.value : null;
  const set = (key, val) => { const el = document.querySelector(`[data-rt-stat="${key}"]`); if (el) el.textContent = String(val); };
  set('awaiting', orders.filter((o) => o.status === 'awaiting_confirmation').length);
  set('active', orders.filter((o) => ['confirmed', 'ongoing'].includes(o.status)).length);
  set('done', orders.filter((o) => o.status === 'completed').length);
  set('chat', unread);
  if (incomingRes.status === 'fulfilled') set('incoming', incomingRes.value.orders.filter((o) => ['awaiting_confirmation', 'confirmed', 'ongoing'].includes(o.status)).length);
  else { console.error('[rental] jumlah sewa masuk gagal dimuat:', incomingRes.reason); set('incoming', '—'); }
  if (ownedItemsRes.status === 'fulfilled') set('my-items', ownedItemsRes.value.items.length);
  else { console.error('[rental] jumlah barang gagal dimuat:', ownedItemsRes.reason); set('my-items', '—'); }
  showPointsPromo(points);
  const balanceEl = document.querySelector('[data-points-balance]');
  const streakEl = document.querySelector('[data-points-streak]');
  if (balanceEl) balanceEl.textContent = String(points?.balance || 0);
  if (streakEl) streakEl.textContent = String(points?.streak || 0);
  const btn = document.querySelector('[data-points-checkin]');
  if (btn) {
    btn.disabled = !points || Boolean(points.checkedInToday);
    btn.textContent = points?.checkedInToday ? 'Sudah check-in hari ini' : 'Check-in harian';
    btn.onclick = async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const r = await callMarketplaceApi('points-checkin');
        if (balanceEl) balanceEl.textContent = String(r.balance);
        if (streakEl) streakEl.textContent = String(r.streak);
        btn.textContent = 'Sudah check-in hari ini';
        showToast(`+${r.amount} poin`, 'success');
      } catch (error) {
        showToast(error.code === 'already-checked-in' ? 'Anda sudah check-in hari ini.' : 'Check-in gagal. Coba lagi.', 'error');
        btn.disabled = error.code === 'already-checked-in';
      }
    };
  }

  const recent = document.querySelector('[data-rt-recent]');
  if (recent) {
    const list = [...orders].sort((a, b) => getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt)).slice(0, 5);
    recent.innerHTML = list.length ? list.map((o) => {
      const [label, cls] = RENTAL_STATUS[o.status] || [o.status, ''];
      return `<a class="commerce-panel" style="display:block;margin-bottom:10px;text-decoration:none;color:inherit" href="pesanan.html?orderId=${encodeURIComponent(o.id)}"><strong>${escapeHtml(o.itemName || 'Barang')}</strong> × ${Number(o.qty) || 1} <span class="commerce-status ${cls}">${label}</span><p class="muted">${escapeHtml(rentalPeriodText(o))}</p></a>`;
    }).join('') : '<p class="muted">Belum ada sewa. <a href="index.html">Lihat katalog</a>.</p>';
  }
}

/* ===================== SEWA SAYA (pesanan.html) ===================== */
async function renderRentalOrders(user) {
  const box = document.querySelector('[data-rental-orders]');
  const statusEl = document.querySelector('[data-rental-status]');
  if (!box) return;
  const say = (m) => { if (statusEl) statusEl.textContent = m || ''; };
  const wantedId = (new URLSearchParams(window.location.search).get('orderId') || '').trim();
  let orders = [];
  let draftRating = 0;
  let orderListPage = 1;
  const ORDER_PAGE_SIZE = 8;

  const period = (o) => `${rentalPeriodText(o)} (${rentalDurationText(o)})`;
  const badge = (o) => { const [label, cls] = RENTAL_STATUS[o.status] || [o.status || '-', '']; return `<span class="commerce-status ${cls}">${escapeHtml(label)}</span>`; };
  const ownerBadge = (o) => o.ownerType === 'user'
    ? `<span class="rt-owner-badge user">${o.ownerPhotoThumb ? `<img src="${escapeHtml(safeMarketplaceImageUrl(o.ownerPhotoThumb))}" alt="">` : ''}Milik pengguna: ${escapeHtml(o.ownerName || 'Pemilik')}</span>`
    : '<span class="rt-owner-badge official">✔ Resmi Rental Mantan</span>';

  const renderList = () => {
    if (!orders.length) { box.innerHTML = '<div class="commerce-empty">Belum ada sewa. <a href="index.html">Pilih barang dari katalog</a>.</div>'; return; }
    box.innerHTML = '<div class="rt-order-list"></div>';
    const list = box.querySelector('.rt-order-list');
    const page = paginateUserItems(list, orders, orderListPage, ORDER_PAGE_SIZE, goToOrderPage, 'pesanan');
    orderListPage = page.page;
    list.innerHTML = page.items.map((o) => `<a class="rt-order" href="pesanan.html?orderId=${encodeURIComponent(o.id)}">
      <div class="rt-order-top"><strong class="rt-order-code">${escapeHtml(o.orderCode || o.id)}</strong>${badge(o)}</div>
      <div class="rt-order-item">${escapeHtml(o.itemName || 'Barang')} × ${Number(o.qty) || 1} ${ownerBadge(o)}</div>
      <div class="rt-order-meta">${escapeHtml(period(o))}</div>
      <div class="rt-order-foot"><div><small>Total sewa</small><strong>${formatCurrency(o.totalAmount || 0)}</strong></div><span class="rt-order-go">Lihat detail →</span></div>
    </a>`).join('');
  };

  function goToOrderPage(page) {
    orderListPage = page;
    renderList();
  }

  const renderDetail = async (o) => {
    let review = null;
    if (o.status === 'completed') {
      try { const s = await getDoc(doc(db, 'rental_reviews', o.id)); review = s.exists() ? s.data() : null; } catch (e) { console.warn(e); }
    }
    const history = [...(Array.isArray(o.statusHistory) ? o.statusHistory : [])].sort((a, b) => Number(a.at || 0) - Number(b.at || 0));
    const addr = o.address ? [o.address.address, o.address.village && `Kel./Desa ${o.address.village}`, o.address.district && `Kec. ${o.address.district}`, o.address.city].filter(Boolean).map(escapeHtml).join(', ') : '';
    const canCancel = ['awaiting_confirmation', 'confirmed'].includes(o.status);
    const reviewBlock = o.status !== 'completed' ? '' : review
      ? `<section class="order-detail-card"><h3>Ulasanmu</h3><div class="rt-stars">${rentalStars(Math.max(1, Math.min(5, Number(review.rating) || 1)))}</div><p>${escapeHtml(review.comment || '(tanpa komentar)')}</p></section>`
      : `<section class="order-detail-card"><h3>Beri ulasan</h3>
          <form data-rt-review-form>
            <div class="rt-star-pick" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" aria-label="${n} bintang">★</button>`).join('')}</div>
            <textarea name="comment" maxlength="500" rows="3" placeholder="Ceritakan kondisi barang dan pengalamanmu..." style="width:100%;margin-top:8px"></textarea>
            <p class="commerce-error" data-rt-review-error></p>
            <button class="btn btn-primary" type="submit">Kirim ulasan</button>
          </form></section>`;
        box.innerHTML = `
      <a class="btn btn-secondary rt-back" href="pesanan.html"><span class="material-symbols-outlined" aria-hidden="true">arrow_back</span> Semua sewa</a>
      <div class="order-banner tone-info" role="status"><div><h3>${escapeHtml((RENTAL_STATUS[o.status] || [o.status])[0])}</h3><p>${escapeHtml(o.ownerType === 'user' ? 'Transaksi tunai langsung antara penyewa dan pemilik. Rental Mantan hanya perantara.' : RENTAL_HINT[o.status] || '')}</p></div></div>
      <div class="rt-detail-head"><div><strong>${escapeHtml(o.orderCode || o.id)}</strong><small>Diajukan ${escapeHtml(new Date(getCreatedAtMs(o.createdAt)).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}</small></div>${badge(o)}</div>
      <div class="order-detail-grid"><div>
        <section class="order-detail-card"><h3>Barang</h3>
          <p><a href="item.html?id=${encodeURIComponent(o.itemId)}"><strong>${escapeHtml(o.itemName || 'Barang')}</strong></a> × ${Number(o.qty) || 1} ${ownerBadge(o)}</p>
          <p class="muted">${escapeHtml(period(o))}</p>
          <div class="order-sum-row"><span>Sewa (${formatCurrency(o.pricePerDay)} × ${Number(o.qty) || 1} × ${escapeHtml(rentalDurationText(o))})</span><span>${formatCurrency(o.rentAmount || 0)}</span></div>
          ${Number(o.deliveryFee) ? `<div class="order-sum-row"><span>Ongkos antar</span><span>${formatCurrency(o.deliveryFee)}</span></div>` : ''}
          ${Number(o.extraFee) ? `<div class="order-sum-row"><span>Denda / biaya tambahan</span><span>${formatCurrency(o.extraFee)}</span></div>` : ''}
          ${Number(o.depositAmount) ? `<div class="order-sum-row"><span>Jaminan ${o.depositReturned ? '(sudah dikembalikan)' : '(dikembalikan saat barang kembali)'}</span><span>${formatCurrency(o.depositAmount)}</span></div>` : ''}
          <div class="order-sum-row is-total"><span>${o.status === 'completed' ? 'Total biaya' : 'Tunai saat serah terima'}</span><span>${formatCurrency(o.status === 'completed' ? (o.finalAmount || o.totalAmount) : (o.cashDue || 0))}</span></div>
          ${o.ownerType !== 'user' && Number(o.pointsEarned) ? `<p style="margin-top:8px"><strong>+${Number(o.pointsEarned)} poin</strong> didapat dari sewa ini.</p>` : ''}
        </section>
        ${reviewBlock}
      </div><div>
        <section class="order-detail-card"><h3>Serah terima</h3>
          <p>${o.handover === 'delivery' ? `Diantar ke: ${addr || '-'}` : o.ownerType === 'user' ? 'Lokasi serah terima disepakati lewat chat dengan pemilik.' : 'Ambil di lokasi Rental Mantan.'}</p>
          ${o.ownerType === 'user' && o.status !== 'awaiting_confirmation' && o.status !== 'cancelled' && o.status !== 'expired' ? `<p><b>Kontak pemilik:</b> ${escapeHtml(o.ownerPhone || '-')} ${o.ownerAddress ? `· ${escapeHtml(o.ownerAddress)}` : ''}</p>` : ''}
          ${o.note ? `<p class="muted">Catatan: ${escapeHtml(o.note)}</p>` : ''}
          ${o.collateralLabel ? `<p><b>Jaminan identitas:</b> ${escapeHtml(o.collateralLabel)} asli ${o.collateralReturned ? '(sudah dikembalikan)' : o.ownerType === 'user' ? '(diserahkan langsung kepada pemilik saat serah terima)' : '(dipegang admin, dikembalikan saat barang kembali)'}</p>` : ''}
          <p class="muted">Pembayaran: COD (tunai)</p>
        </section>
        <section class="order-detail-card"><h3>Riwayat</h3>${history.length ? `<ol class="order-timeline">${history.map((h) => `<li><strong>${escapeHtml((RENTAL_STATUS[h.status] || [h.status])[0])}</strong><small>${escapeHtml(new Date(Number(h.at || 0)).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }))}</small></li>`).join('')}</ol>` : '<p class="muted">Belum ada riwayat.</p>'}</section>
      </div></div>
      <div class="order-detail-actions">
        ${canCancel ? '<button class="btn btn-secondary" type="button" data-rt-cancel>Batalkan sewa</button>' : ''}
        <a class="btn btn-secondary" href="chat.html?orderId=${encodeURIComponent(o.id)}">${o.ownerType === 'user' ? 'Tanya pemilik' : 'Tanya admin'}</a>
        <a class="btn btn-soft" href="index.html">Lanjut menyewa</a>
      </div>`;
  };

  const show = async () => {
    const found = wantedId ? orders.find((o) => o.id === wantedId) : null;
    if (wantedId && !found) { box.innerHTML = '<div class="commerce-empty">Sewa tidak ditemukan. <a href="pesanan.html">Lihat semua sewa</a></div>'; return; }
    if (found) await renderDetail(found); else renderList();
  };

  box.addEventListener('click', (event) => {
    const star = event.target.closest('[data-star]');
    if (star) {
      draftRating = Number(star.dataset.star);
      box.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.star) <= draftRating));
      return;
    }
    if (event.target.closest('[data-rt-cancel]')) {
      showConfirm({
        title: 'Batalkan sewa?', message: 'Sewa ini akan dibatalkan dan stok dilepas.', confirmText: 'Ya, batalkan', cancelText: 'Kembali', tone: 'warning',
        onConfirm: async () => {
          try { await jasaRequest('rental-cancel-order', { orderId: wantedId }, user); showToast('Sewa dibatalkan.', 'success'); await load(); }
          catch (error) { say(error.message); }
        }
      });
    }
  });
  box.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-rt-review-form]');
    if (!form) return;
    event.preventDefault();
    const errEl = form.querySelector('[data-rt-review-error]');
    if (draftRating < 1) { errEl.textContent = 'Pilih rating bintang 1-5 dulu.'; return; }
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await jasaRequest('rental-submit-review', { orderId: wantedId, rating: draftRating, comment: form.elements.comment.value.trim() }, user);
      showToast('Ulasan terkirim. Terima kasih!', 'success');
      await show();
    } catch (error) { errEl.textContent = error.message || 'Ulasan gagal dikirim.'; btn.disabled = false; }
  });

  async function load() {
    try {
      const r = await jasaRequest('rental-my-orders', {}, user);
      orders = r.orders || [];
      say('');
      await show();
    } catch (error) {
      console.error('[rental] sewa gagal dimuat:', error);
      say(error.message || 'Sewa gagal dimuat.');
      box.innerHTML = '<p class="commerce-error">Gagal memuat. Muat ulang halaman.</p>';
    }
  }
  box.innerHTML = rentalSkeleton(wantedId ? 'order-detail' : 'orders', 4);
  await load();
}

/* ===================== BARANG SAYA ===================== */
async function renderRentalMyItems(user) {
  const form = document.querySelector('[data-owner-item-form]');
  const list = document.querySelector('[data-owner-items]');
  const statusEl = document.querySelector('[data-owner-status]');
  if (!form || !list) return;
  const imageInput = form.querySelector('[data-owner-images]');
  const previews = form.querySelector('[data-owner-previews]');
  const photoStatus = form.querySelector('[data-owner-photo-status]');
  const errorEl = form.querySelector('[data-owner-form-error]');
  const deliveryEnabled = form.elements.deliveryEnabled;
  const deliveryFeeRow = document.querySelector('[data-owner-delivery-fee]');
  let items = [], images = [], editingId = '', saving = false;
  let itemsPage = 1;
  const ITEMS_PAGE_SIZE = 8;
  const say = (text, error) => {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.className = error ? 'commerce-error' : 'rt-owner-success';
  };
  const resizeImage = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 480; canvas.height = 640;
        const ctx = canvas.getContext('2d');
        const scale = Math.max(480 / image.width, 640 / image.height);
        const width = image.width * scale, height = image.height * scale;
        ctx.drawImage(image, (480 - width) / 2, (640 - height) / 2, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch (error) { reject(error); }
      finally { URL.revokeObjectURL(url); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Foto gagal dibaca.')); };
    image.src = url;
  });
  const renderPreviews = () => {
    previews.innerHTML = images.map((src, index) => `<div class="rt-owner-preview"><img src="${escapeHtml(src)}" alt="Foto ${index + 1}"><button type="button" data-remove-photo="${index}" aria-label="Hapus foto">×</button></div>`).join('');
    photoStatus.textContent = `${images.length}/3 foto`;
  };
  previews.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove-photo]');
    if (!remove) return;
    images.splice(Number(remove.dataset.removePhoto), 1);
    renderPreviews();
  });
  imageInput.addEventListener('change', async () => {
    const files = Array.from(imageInput.files || []);
    imageInput.value = '';
    if (!files.length) return;
    try {
      for (const file of files.slice(0, Math.max(0, 3 - images.length))) {
        const image = await resizeImage(file);
        if (image.length > 150000) throw new Error(`Foto "${file.name}" terlalu besar setelah dikompres.`);
        if (images.reduce((sum, current) => sum + current.length, 0) + image.length > 600000) throw new Error('Ukuran total foto melewati 600.000 karakter.');
        images.push(image);
      }
      if (files.length > 3) photoStatus.textContent = 'Maksimal 3 foto.';
      renderPreviews();
    } catch (error) { say(error.message, true); }
  });
  const reset = () => {
    form.reset(); editingId = ''; images = []; errorEl.textContent = '';
    document.querySelector('[data-owner-form-title]').textContent = 'Tambah barang';
    deliveryFeeRow.hidden = true;
    renderPreviews();
  };
  form.querySelector('[data-owner-reset]').addEventListener('click', reset);
  deliveryEnabled.addEventListener('change', () => { deliveryFeeRow.hidden = !deliveryEnabled.checked; });
  const drawItems = () => {
    const page = paginateUserItems(list, items, itemsPage, ITEMS_PAGE_SIZE, goToItemsPage, 'barang');
    itemsPage = page.page;
    list.innerHTML = items.length ? page.items.map((item) => {
      const approval = item.approvalStatus || 'approved';
      const label = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak' }[approval] || 'Menunggu';
      const tone = { pending: 'pending', approved: 'approved', rejected: 'rejected' }[approval] || 'pending';
      const photo = safeMarketplaceImageUrl(item.imageUrl || item.images?.[0] || '');
      return `<article class="rt-owner-item">
        ${photo ? `<img class="rt-owner-item-image" src="${escapeHtml(photo)}" alt="">` : '<div class="rt-owner-item-image rt-noimg">Tanpa foto</div>'}
        <div class="rt-owner-item-body"><div class="rt-owner-item-title"><h3>${escapeHtml(item.name || 'Barang')}</h3><span class="rt-approval ${tone}">${label}</span></div>
          <p>${formatCurrency(item.pricePerDay || 0)} / ${escapeHtml(rentalUnitLabel(item))} · stok ${Number(item.stock) || 0} · ${item.active === false ? 'Nonaktif' : 'Aktif'}</p>
          ${item.approvalNote ? `<p class="rt-owner-note">Catatan admin: ${escapeHtml(item.approvalNote)}</p>` : ''}
          <div class="rt-owner-actions"><button type="button" class="btn btn-secondary" data-owner-edit="${escapeHtml(item.id)}">Edit</button><button type="button" class="btn btn-secondary" data-owner-toggle="${escapeHtml(item.id)}">${item.active === false ? 'Aktifkan' : 'Nonaktifkan'}</button><button type="button" class="btn btn-soft" data-owner-delete="${escapeHtml(item.id)}">Hapus</button></div>
        </div></article>`;
    }).join('') : '<p class="muted">Belum ada barang. Isi formulir di atas untuk mulai menyewakan.</p>';
  };
  function goToItemsPage(page) {
    itemsPage = page;
    drawItems();
  }
  const load = async () => {
    const result = await jasaRequest('rental-owner-my-items', {}, user);
    items = result.items || [];
    drawItems();
  };
  list.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-owner-edit]');
    const toggle = event.target.closest('[data-owner-toggle]');
    const remove = event.target.closest('[data-owner-delete]');
    try {
      if (edit) {
        const item = items.find((entry) => entry.id === edit.dataset.ownerEdit);
        if (!item) return;
        editingId = item.id; images = Array.isArray(item.images) ? item.images.slice(0, 3) : [];
        form.elements.name.value = item.name || '';
        form.elements.category.value = item.category || 'lainnya';
        form.elements.priceUnit.value = rentalUnitOf(item);
        form.elements.pricePerDay.value = Number(item.pricePerDay) || '';
        form.elements.minDuration.value = Number(item.minDuration) || 1;
        form.elements.stock.value = Number(item.stock) || 1;
        form.elements.description.value = item.description || '';
        form.querySelectorAll('[name="collateral"]').forEach((input) => { input.checked = rentalCollateralKeys(item).includes(input.value); });
        deliveryEnabled.checked = item.deliveryEnabled === true;
        form.elements.deliveryFee.value = Number(item.deliveryFee) || 0;
        deliveryFeeRow.hidden = !deliveryEnabled.checked;
        document.querySelector('[data-owner-form-title]').textContent = 'Edit barang';
        renderPreviews(); form.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (toggle) {
        const item = items.find((entry) => entry.id === toggle.dataset.ownerToggle);
        await jasaRequest('rental-owner-toggle-item', { itemId: item.id, active: item.active === false }, user);
        await load();
      }
      if (remove && window.confirm('Hapus barang ini? Barang dengan sewa aktif tidak dapat dihapus.')) {
        await jasaRequest('rental-owner-delete-item', { itemId: remove.dataset.ownerDelete }, user);
        await load();
      }
    } catch (error) { say(error.message || 'Perubahan barang gagal.', true); }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    errorEl.textContent = '';
    const collateralOptions = [...form.querySelectorAll('[name="collateral"]:checked')].map((input) => input.value);
    const payload = {
      ...(editingId ? { itemId: editingId } : {}),
      name: form.elements.name.value.trim(), category: form.elements.category.value,
      priceUnit: form.elements.priceUnit.value, pricePerDay: Number(form.elements.pricePerDay.value),
      minDuration: Number(form.elements.minDuration.value), stock: Number(form.elements.stock.value),
      collateralOptions, description: form.elements.description.value.trim(), images,
      deliveryEnabled: deliveryEnabled.checked, deliveryFee: Number(form.elements.deliveryFee.value || 0)
    };
    if (!collateralOptions.length) { errorEl.textContent = 'Pilih minimal satu jenis jaminan.'; return; }
    if (images.length > 3 || images.reduce((sum, image) => sum + image.length, 0) > 600000) { errorEl.textContent = 'Maksimal 3 foto dan total 600.000 karakter.'; return; }
    saving = true;
    try {
      await jasaRequest('rental-owner-save-item', payload, user);
      reset(); say('Barang tersimpan dan menunggu persetujuan admin.');
      await load();
    } catch (error) { errorEl.textContent = error.message || 'Barang gagal disimpan.'; }
    finally { saving = false; }
  });
  try { await load(); }
  catch (error) { list.innerHTML = `<p class="commerce-error">${escapeHtml(error.message || 'Barang gagal dimuat.')}</p>`; }
}

/* ===================== SEWA MASUK ===================== */
async function renderRentalIncoming(user) {
  const list = document.querySelector('[data-owner-orders]');
  const statusEl = document.querySelector('[data-owner-status]');
  if (!list) return;
  let currentPage = 1;
  let latestOrders = [];
  const PAGE_SIZE = 10;
  const say = (text, error) => {
    if (!statusEl) return;
    statusEl.textContent = text || '';
    statusEl.className = error ? 'commerce-error' : 'rt-owner-success';
  };
  const waLink = (phone) => {
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    return digits ? `https://wa.me/${digits}` : '';
  };
  const render = (orders) => {
    const sorted = [...orders].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    const page = paginateUserItems(list, sorted, currentPage, PAGE_SIZE, goToPage, 'pesanan');
    currentPage = page.page;
    list.innerHTML = sorted.length ? page.items.map((order) => {
      const [label, className] = RENTAL_STATUS[order.status] || [order.status, ''];
      const wa = waLink(order.buyerPhone);
      let actions = '';
      if (order.status === 'awaiting_confirmation') actions = `<button class="btn btn-primary" data-owner-status-action="confirmed" data-order="${escapeHtml(order.id)}">Konfirmasi</button><button class="btn btn-secondary" data-owner-status-action="cancelled" data-order="${escapeHtml(order.id)}">Tolak</button>`;
      if (order.status === 'confirmed') actions = `<button class="btn btn-primary" data-owner-status-action="ongoing" data-order="${escapeHtml(order.id)}">Serah terima (uang + ID diterima)</button><button class="btn btn-secondary" data-owner-status-action="cancelled" data-order="${escapeHtml(order.id)}">Batalkan</button>`;
      if (order.status === 'ongoing') actions = `<button class="btn btn-primary" data-owner-status-action="completed" data-order="${escapeHtml(order.id)}">Barang kembali</button>`;
      return `<article class="rt-owner-item rt-incoming-item">
        <div class="rt-owner-item-body"><div class="rt-owner-item-title"><h3>${escapeHtml(order.itemName || 'Barang')} × ${Number(order.qty) || 1}</h3><span class="commerce-status ${className}">${escapeHtml(label)}</span></div>
          <p><strong>Penyewa:</strong> ${escapeHtml(order.buyerName || 'Penyewa')} · ${wa ? `<a href="${wa}" target="_blank" rel="noopener">${escapeHtml(order.buyerPhone || 'WhatsApp')}</a>` : escapeHtml(order.buyerPhone || '-')}</p>
          <p>${escapeHtml(rentalPeriodText(order))} (${escapeHtml(rentalDurationText(order))}) · ${order.handover === 'delivery' ? 'Diantar' : 'Lokasi disepakati lewat chat'}</p>
          <p><strong>Jaminan:</strong> ${escapeHtml(order.collateralLabel || '-')} · <strong>Tunai diterima saat serah terima:</strong> ${formatCurrency(order.cashDue || 0)}${Number(order.extraFee) ? ` · Denda ${formatCurrency(order.extraFee)}` : ''}</p>
          <div class="rt-owner-actions">${actions}<a class="btn btn-secondary" href="chat.html?orderId=${encodeURIComponent(order.id)}">Chat penyewa</a></div>
        </div></article>`;
    }).join('') : '<p class="muted">Belum ada sewa masuk.</p>';
  };
  function goToPage(page) {
    currentPage = page;
    render(latestOrders);
  }
  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-owner-status-action]');
    if (!button) return;
    const status = button.dataset.ownerStatusAction;
    const body = { orderId: button.dataset.order, status };
    if (status === 'completed') {
      const fee = window.prompt('Denda/biaya tambahan (Rp, isi 0 bila tidak ada):', '0');
      if (fee === null) return;
      body.extraFee = Number(String(fee).replace(/\D/g, '')) || 0;
      body.note = window.prompt('Catatan kondisi barang (opsional):') || '';
    } else if (status === 'cancelled') {
      body.note = window.prompt('Alasan penolakan/pembatalan (opsional):') || '';
    } else if (!window.confirm(status === 'ongoing' ? 'Pastikan uang tunai dan identitas asli sudah diterima.' : 'Konfirmasi sewa ini?')) return;
    button.disabled = true;
    try {
      await jasaRequest('rental-owner-update-order', body, user);
      say('Status sewa diperbarui.');
      await load();
    } catch (error) { say(error.message || 'Status sewa gagal diperbarui.', true); button.disabled = false; }
  });
  const load = async () => {
    const result = await jasaRequest('rental-owner-orders', {}, user);
    latestOrders = result.orders || [];
    render(latestOrders);
  };
  try { await load(); }
  catch (error) { list.innerHTML = `<p class="commerce-error">${escapeHtml(error.message || 'Sewa masuk gagal dimuat.')}</p>`; }
}

/* ===================== CHAT (chat.html) ===================== */
async function renderRentalChat(user) {
  const params = new URLSearchParams(window.location.search);
  const orderId = (params.get('orderId') || '').trim();
  const itemId = (params.get('itemId') || '').trim();
  const itemName = (params.get('itemName') || '').trim();
  const threadParam = (params.get('thread') || '').trim();
  const uid = user.uid;
  const profile = currentUser() || {};
  const myName = getSafeUserName(profile.name || user.displayName || 'Penyewa');
  const myEmail = String(user.email || profile.email || '');
  const $ = (s) => document.querySelector(s);
  const layout = $('[data-chat-layout]'), listEl = $('[data-chat-list]'), newBtn = $('[data-chat-new-general]'), backBtn = $('[data-chat-back]');
  const titleEl = $('[data-chat-title]'), ctxEl = $('[data-chat-product-context]'), threadEl = $('[data-chat-thread]'), composer = $('[data-chat-form]'), statusEl = $('[data-chat-status]');
  const input = composer?.querySelector('textarea'), submit = composer?.querySelector('button[type="submit"]');
  if (!layout || !listEl || !threadEl || !composer || !input || !submit) return;
  listEl.innerHTML = rentalSkeleton('rows', 4);
  let threads = [], buyerThreads = [], ownerThreads = [], draft = null, activeId = '', listening = '', msgUnsub = () => {}, reading = false, first = true;
  const say = (m) => { if (statusEl) statusEl.textContent = m || ''; };
  const clean = (v) => String(v || '').replace(/[^A-Za-z0-9_-]/g, '_');
  const idOf = (c) => c.orderId ? `${uid}__o_${clean(c.orderId)}` : c.itemId ? `${uid}__i_${clean(c.itemId)}` : `${uid}__general`;
  const find = (id) => threads.find((t) => t.id === id) || (draft && draft.id === id ? { ...draft, isDraft: true } : null);
  const isOwner = (t) => t?.ownerType === 'user' && t.ownerId === uid && t.buyerId !== uid;
  const label = (t) => isOwner(t)
    ? `${t.buyerName || 'Penyewa'} · ${t.itemName || (t.orderId ? `Sewa ${t.orderId}` : 'Barang')}`
    : t.itemId ? `${t.itemName || 'Barang'}${t.ownerType === 'user' && t.ownerName ? ` · ${t.ownerName}` : ''}` : t.orderId ? `Sewa ${t.orderId}` : 'Pertanyaan umum';
  const rel = (v) => { const t = getCreatedAtMs(v); if (!t) return ''; const e = Math.max(0, Date.now() - t); return e < 60000 ? 'Baru saja' : e < 3600000 ? `${Math.floor(e / 60000)} mnt` : e < 86400000 ? `${Math.floor(e / 3600000)} jam` : new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }); };

  function mergeThreads() {
    const merged = new Map();
    [...buyerThreads, ...ownerThreads].forEach((thread) => merged.set(thread.id, { ...merged.get(thread.id), ...thread }));
    threads = [...merged.values()].sort((a, b) => getCreatedAtMs(b.lastMessageAt || b.updatedAt) - getCreatedAtMs(a.lastMessageAt || a.updatedAt));
    if (draft && threads.some((t) => t.id === draft.id)) draft = null;
    if (activeId && listening !== activeId && threads.some((t) => t.id === activeId)) attach(activeId);
    renderList(); renderHeader(); markRead();
    if (threadParam && activeId !== threadParam && threads.some((thread) => thread.id === threadParam)) {
      first = false;
      select(threadParam);
    } else if (first) {
      first = false;
      if (orderId) startContext({ orderId }).catch((error) => say(error.message || 'Chat gagal dibuka.'));
      else if (itemId) startContext({ itemId, itemName }).catch((error) => say(error.message || 'Chat gagal dibuka.'));
      else if (threads.length && window.innerWidth >= 900) select(threads[0].id);
    }
  }

  function renderList() {
    const items = [...threads];
    if (draft && !items.some((t) => t.id === draft.id)) items.unshift({ ...draft, isDraft: true });
    if (!items.length) { listEl.innerHTML = '<p class="chat-list-empty">Belum ada percakapan. Gunakan "+ Pertanyaan umum" atau tombol tanya di barang/sewa.</p>'; return; }
    listEl.innerHTML = items.map((t) => {
      const ownerView = isOwner(t);
      const unread = Math.max(0, Number(ownerView ? t.unreadForOwner || 0 : t.unreadForUser || 0));
      const ownRole = ownerView ? 'owner' : 'user';
      const last = t.isDraft ? 'Percakapan baru, belum ada pesan' : `${t.lastSenderRole === ownRole ? 'Anda: ' : ''}${t.lastMessage || ''}`;
      return `<button type="button" class="chat-list-item ${t.id === activeId ? 'is-active' : ''}" data-thread-id="${escapeHtml(t.id)}">
        <span class="chat-list-thumb"><span class="material-symbols-outlined" aria-hidden="true">${t.orderId ? 'event_available' : t.itemId ? 'inventory_2' : 'help'}</span></span>
        <span class="chat-list-body">
          <span class="chat-list-row"><span class="chat-list-title">${escapeHtml(label(t))}</span><span class="chat-list-time">${t.isDraft ? '' : escapeHtml(rel(t.lastMessageAt || t.updatedAt))}</span></span>
          <span class="chat-list-row"><span class="chat-list-last">${escapeHtml(last)}</span>${t.isDraft ? '<span class="chat-list-new">Baru</span>' : unread ? `<span class="chat-list-badge">${unread > 99 ? '99+' : unread}</span>` : ''}</span>
        </span></button>`;
    }).join('');
    listEl.querySelectorAll('[data-thread-id]').forEach((b) => b.addEventListener('click', () => select(b.dataset.threadId)));
  }
  function renderHeader() {
    const t = activeId ? find(activeId) : null;
    if (titleEl) titleEl.textContent = t ? (isOwner(t) ? `Penyewa: ${t.buyerName || 'Penyewa'}` : label(t)) : 'Pilih percakapan';
    const contact = $('[data-chat-contact]');
    if (contact) contact.textContent = t?.ownerType === 'user' ? 'Transaksi langsung · Rental Mantan hanya perantara' : 'Rental Mantan · Toko Resmi';
    if (!ctxEl) return;
    if (t?.itemId) { ctxEl.hidden = false; ctxEl.innerHTML = `<span class="chat-product-context-label">Barang</span><a class="chat-product-context-link" href="item.html?id=${encodeURIComponent(t.itemId)}"><span>${escapeHtml(t.itemName || 'Lihat barang')}</span></a>`; }
    else if (t?.orderId) { ctxEl.hidden = false; ctxEl.innerHTML = `<span class="chat-product-context-label">Sewa</span><a class="chat-product-context-link" href="pesanan.html?orderId=${encodeURIComponent(t.orderId)}"><span>${escapeHtml(t.orderId)}</span></a>`; }
    else { ctxEl.hidden = true; ctxEl.innerHTML = ''; }
  }
  function attach(id) {
    msgUnsub(); listening = id;
    msgUnsub = onSnapshot(query(collection(db, 'rental_chats', id, 'messages'), orderBy('createdAt', 'asc')), (snap) => {
      if (activeId !== id) return;
      say('');
      const msgs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderChatMessages(threadEl, msgs, uid);
      if (msgs.length) threadEl.scrollTop = threadEl.scrollHeight;
    }, (error) => { console.error('[rental chat] pesan gagal:', error); listening = ''; say(`Pesan gagal dimuat (${error?.code || 'unknown'}). Muat ulang halaman.`); });
  }
  function markRead() {
    const t = threads.find((x) => x.id === activeId);
    const field = isOwner(t) ? 'unreadForOwner' : 'unreadForUser';
    if (!t || reading || Number(t[field] || 0) <= 0) return;
    reading = true;
    updateDoc(doc(db, 'rental_chats', t.id), { [field]: 0 }).catch((e) => console.error(e)).finally(() => { reading = false; });
  }
  function select(id) {
    const t = find(id);
    if (!t) return;
    msgUnsub(); msgUnsub = () => {}; listening = ''; activeId = id;
    layout.dataset.view = 'conversation'; say('');
    input.disabled = false; submit.disabled = false; input.placeholder = 'Ketik pesan...';
    if (t.isDraft) threadEl.innerHTML = '<div class="empty-state">Belum ada pesan. Tulis pertanyaanmu di bawah.</div>';
    else { threadEl.innerHTML = '<div class="empty-state">Memuat pesan...</div>'; attach(id); }
    renderHeader(); renderList(); markRead();
  }
  async function startContext(ctx) {
    const found = threads.find((thread) => (ctx.orderId && thread.orderId === ctx.orderId) || (ctx.itemId && thread.itemId === ctx.itemId));
    if (found) { draft = null; select(found.id); return; }
    const id = idOf(ctx);
    let ownerId = 'admin', ownerName = 'Rental Mantan', ownerType = 'official', buyerId = uid, buyerName = myName, buyerEmail = myEmail;
    let resolvedItemId = ctx.itemId || '', resolvedItemName = ctx.itemName || '';
    if (ctx.itemId) {
      const itemSnap = await getDoc(doc(db, 'rental_items', ctx.itemId));
      if (!itemSnap.exists()) { say('Barang tidak ditemukan.'); return; }
      const item = itemSnap.data() || {};
      ownerType = item.ownerType === 'user' ? 'user' : 'official';
      ownerId = ownerType === 'user' ? String(item.ownerId || '') : 'admin';
      ownerName = ownerType === 'user' ? String(item.ownerName || 'Pemilik') : 'Rental Mantan';
      resolvedItemName = item.name || resolvedItemName;
      if (ownerId === uid) { say('Ini barang milikmu.'); return; }
    } else if (ctx.orderId) {
      const fromThreads = threads.find((thread) => thread.orderId === ctx.orderId);
      if (fromThreads) { select(fromThreads.id); return; }
      const [buyerResult, ownerResult] = await Promise.all([
        jasaRequest('rental-my-orders', {}, user).catch(() => ({ orders: [] })),
        jasaRequest('rental-owner-orders', {}, user).catch(() => ({ orders: [] }))
      ]);
      const currentThread = threads.find((thread) => thread.orderId === ctx.orderId);
      if (currentThread) { select(currentThread.id); return; }
      const order = [...(buyerResult.orders || []), ...(ownerResult.orders || [])].find((entry) => entry.id === ctx.orderId);
      if (!order) { say('Sewa tidak ditemukan.'); return; }
      buyerId = String(order.userId || uid);
      buyerName = String(order.buyerName || myName);
      buyerEmail = String(order.buyerEmail || myEmail);
      ownerType = order.ownerType === 'user' ? 'user' : 'official';
      ownerId = ownerType === 'user' ? String(order.ownerId || '') : 'admin';
      ownerName = String(order.ownerName || 'Rental Mantan');
      resolvedItemId = String(order.itemId || '');
      resolvedItemName = String(order.itemName || '');
    }
    const participantIds = [buyerId, ownerId || 'admin'];
    draft = {
      id, buyerId, buyerName, buyerEmail, ownerId, ownerName, ownerType, participantIds,
      ...(ctx.orderId ? { type: 'order', orderId: String(ctx.orderId) } : ctx.itemId ? { type: 'item', itemId: resolvedItemId, itemName: resolvedItemName } : { type: 'general' })
    };
    select(id);
  }

  onSnapshot(query(collection(db, 'rental_chats'), where('buyerId', '==', uid)), (snap) => {
    buyerThreads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    mergeThreads();
  }, (error) => { console.error('[rental chat] daftar penyewa gagal:', error); say(`Daftar chat gagal dimuat (${error?.code || 'unknown'}).`); });
  onSnapshot(query(collection(db, 'rental_chats'), where('ownerId', '==', uid)), (snap) => {
    ownerThreads = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    mergeThreads();
  }, (error) => { console.error('[rental chat] daftar pemilik gagal:', error); });

  newBtn?.addEventListener('click', () => startContext({}).catch((error) => say(error.message || 'Chat gagal dibuka.')));
  backBtn?.addEventListener('click', () => { layout.dataset.view = 'list'; });
  input.maxLength = 2000;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); composer.requestSubmit(); } });
  composer.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    const t = activeId ? find(activeId) : null;
    if (!t || !text || submit.disabled) return;
    const createdAt = Date.now();
    const threadRef = doc(db, 'rental_chats', t.id);
    const msgRef = doc(collection(threadRef, 'messages'));
    const ownerView = isOwner(t);
    const senderRole = ownerView ? 'owner' : 'user';
    const ctx = { ...(t.orderId ? { orderId: String(t.orderId) } : {}), ...(t.itemId ? { itemId: String(t.itemId), itemName: t.itemName || '' } : {}) };
    submit.disabled = true; say('Mengirim pesan...');
    try {
      const batch = writeBatch(db);
      batch.set(msgRef, { senderId: uid, senderRole, text, createdAt, ...ctx });
      const threadUpdate = ownerView
        ? { lastMessage: text, lastMessageAt: createdAt, lastSenderRole: senderRole, updatedAt: createdAt, unreadForUser: increment(1), unreadForOwner: 0 }
        : {
          buyerId: t.buyerId || uid, buyerName: t.buyerName || myName, buyerEmail: t.buyerEmail || myEmail,
          ownerId: t.ownerId || 'admin', ownerName: t.ownerName || 'Rental Mantan', ownerType: t.ownerType || 'official',
          participantIds: t.participantIds || [uid, 'admin'],
          type: t.type || (t.orderId ? 'order' : t.itemId ? 'item' : 'general'), ...ctx,
          lastMessage: text, lastMessageAt: createdAt, lastSenderRole: senderRole, updatedAt: createdAt,
          ...(t.ownerType === 'user' ? { unreadForOwner: increment(1) } : { unreadForAdmin: increment(1) }),
          ...(t.isDraft ? { unreadForUser: 0, createdAt } : {})
        };
      batch.set(threadRef, threadUpdate, { merge: true });
      await batch.commit();
      input.value = ''; say('');
      jasaRequest('rental-notify-chat', { threadId: t.id, messageId: msgRef.id }, user).catch((e) => console.warn('[rental chat] email dilewati:', e?.message));
    } catch (error) {
      console.error('[rental chat] gagal kirim:', error);
      say(`Pesan gagal terkirim (${error?.code || 'unknown'}). Coba lagi.`);
    } finally { submit.disabled = false; input.focus(); }
  });
}
// === RENTAL END ===

// === ADOPSI START ===
const ADOPSI_SPECIES = [
  ['all', 'Semua'], ['kucing', 'Kucing'], ['anjing', 'Anjing'], ['kelinci', 'Kelinci'],
  ['burung', 'Burung'], ['hamster', 'Hamster'], ['ikan', 'Ikan'], ['reptil', 'Reptil'], ['lainnya', 'Lainnya']
];
const ADOPSI_STATUS = {
  submitted: ['Diajukan', 'status-awaiting_confirmation'],
  interview: ['Tanya jawab', 'status-shipped'],
  approved: ['Disetujui', 'status-paid'],
  completed: ['Selesai', 'status-completed'],
  rejected: ['Ditolak', 'status-cancelled'],
  cancelled: ['Dibatalkan', 'status-cancelled'],
  expired: ['Kedaluwarsa', 'status-cancelled']
};
const ADOPSI_SEX = { jantan: 'Jantan', betina: 'Betina', tidak_diketahui: 'Tidak diketahui' };
const ADOPSI_HOUSING = { rumah_sendiri: 'Rumah sendiri', kontrakan: 'Kontrakan', kos: 'Kos' };

const adopsiSexLabel = (v) => ADOPSI_SEX[v] || 'Tidak diketahui';
const adopsiSpeciesLabel = (v) => (ADOPSI_SPECIES.find(([key]) => key === v) || ['', v || ''])[1];
function adopsiAgeText(months) {
  const m = Math.max(0, Number(months) || 0);
  if (m < 12) return `${m} bulan`;
  const y = Math.floor(m / 12);
  const r = m % 12;
  return r ? `${y} tahun ${r} bulan` : `${y} tahun`;
}
function adopsiDateText(ms) {
  const t = Number(ms);
  return t ? new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
}
function adopsiWaLink(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits ? `https://wa.me/${digits}` : '';
}
function adopsiSkeleton(kind, n = 4) {
  if (kind === 'cards') {
    return Array.from({ length: n }, () => '<div class="ad-card ad-skel" aria-hidden="true"><span class="sk ad-sk-img"></span><div class="ad-card-body"><span class="sk ad-sk-line"></span><span class="sk ad-sk-line ad-sk-short"></span></div></div>').join('');
  }
  return `<div class="ad-skel-rows" aria-hidden="true">${Array.from({ length: n }, () => '<div class="ad-owner-item"><div><span class="sk ad-sk-line"></span><span class="sk ad-sk-line ad-sk-short"></span><span class="sk ad-sk-line"></span></div></div>').join('')}</div>`;
}
function adopsiEmptyHtml(text, href, label) {
  return `<div class="ad-empty"><span class="material-symbols-outlined" aria-hidden="true">pets</span><p>${escapeHtml(text)}</p>${href ? `<a class="btn btn-primary" href="${href}">${escapeHtml(label)}</a>` : ''}</div>`;
}
function adopsiErrorHtml(message) {
  return `<div class="ad-empty is-error"><p class="commerce-error">${escapeHtml(message)}</p><button class="btn btn-secondary" type="button" data-adopsi-retry>Coba lagi</button></div>`;
}
async function adopsiRunButton(button, loadingText, task) {
  if (!button || button.disabled) return undefined;
  setButtonLoading(button, true, loadingText);
  try {
    return await task();
  } finally {
    if (button.isConnected) setButtonLoading(button, false);
  }
}

function adopsiResizeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 640;
        const ctx = canvas.getContext('2d');
        const scale = Math.max(480 / image.width, 640 / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        ctx.drawImage(image, (480 - width) / 2, (640 - height) / 2, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto gagal dibaca.'));
    };
    image.src = url;
  });
}

function adopsiRenderNav(user) {
  const nav = document.querySelector('[data-adopsi-nav]');
  if (!nav) return;
  nav.innerHTML = user
    ? '<a class="btn btn-secondary" href="../../index.html">Gamon Space</a><a class="btn btn-secondary" href="index.html">Katalog</a><a class="btn btn-secondary" href="pengajuan.html">Adopsi Saya</a><a class="btn btn-primary" href="dashboard.html">Dashboard</a>'
    : '<a class="btn btn-secondary" href="../../index.html">Gamon Space</a><a class="btn btn-secondary" href="index.html">Katalog</a><a class="btn btn-secondary" href="masuk.html">Masuk</a><a class="btn btn-primary" href="daftar.html">Daftar</a>';
}

async function adopsiBoot(needLogin) {
  const user = await jasaWaitForUser();
  const ok = Boolean(user && user.emailVerified && String(user.email || '').toLowerCase() !== ADMIN_ACCOUNT_EMAIL);
  if (needLogin && !ok) {
    window.location.replace('masuk.html');
    return null;
  }
  if (ok) {
    try {
      await syncCurrentUserFromFirebase(user, localStorage.getItem('gamon_marketplace_remember_me') === '1');
    } catch (error) {
      console.error('[adopsi] gagal sinkron sesi:', error);
    }
  }
  adopsiRenderNav(ok ? user : null);
  return ok ? user : null;
}

function adopsiSidebar() {
  const nav = document.querySelector('.sidebar nav');
  if (!nav) return;
  const file = window.location.pathname.split('/').pop() || 'index.html';
  const links = [
    ['dashboard.html', 'dashboard', 'Dashboard'],
    ['index.html', 'pets', 'Katalog'],
    ['hewan-saya.html', 'cruelty_free', 'Hewan Saya'],
    ['pengajuan-masuk.html', 'move_to_inbox', 'Pengajuan Masuk'],
    ['pengajuan.html', 'favorite', 'Adopsi Saya'],
    ['chat.html', 'chat', 'Chat'],
    ['profil.html', 'person', 'Profil']
  ];
  nav.innerHTML = links.map(([href, icon, label]) =>
    `<a class="${href === file ? 'active' : ''}" href="${href}"${href === file ? ' aria-current="page"' : ''}><span class="material-symbols-outlined" style="font-size:17px;vertical-align:middle;">${icon}</span> ${label}</a>`
  ).join('');
}

/* ===================== KATALOG ===================== */
async function renderAdopsiHome() {
  const grid = document.querySelector('[data-adopsi-grid]');
  if (!grid) return;
  const pagination = document.querySelector('[data-adopsi-pagination]');
  const PAGE_SIZE = 12;
  let pets = [];
  let species = 'all';
  let sex = 'all';
  let currentPage = 1;
  const search = document.querySelector('[data-adopsi-search]');

  const draw = () => {
    const q = String(search?.value || '').trim().toLowerCase();
    const list = pets.filter((pet) =>
      (species === 'all' || pet.species === species) &&
      (sex === 'all' || pet.sex === sex) &&
      (!q || `${pet.name} ${pet.breed || ''} ${pet.city || ''}`.toLowerCase().includes(q))
    );
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    currentPage = Math.min(currentPage, pages);
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    const visible = list.slice(startIndex, startIndex + PAGE_SIZE);
    if (!list.length) {
      grid.innerHTML = adopsiEmptyHtml(pets.length ? 'Tidak ada hewan yang cocok dengan pencarian dan filter.' : 'Belum ada hewan yang tersedia untuk diadopsi.');
    } else {
      grid.innerHTML = visible.map((pet) => {
        const image = safeMarketplaceImageUrl(pet.imageUrl || pet.images?.[0]);
        const fee = Number(pet.rehomingFee) > 0 ? `Biaya ${formatCurrency(pet.rehomingFee)}` : 'Gratis';
        return `<a class="ad-card" href="hewan.html?id=${encodeURIComponent(pet.id)}">
          ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(pet.name)}" loading="lazy">` : '<div class="ad-noimg">Tanpa foto</div>'}
          <div class="ad-card-body"><span class="ad-tag">${escapeHtml(adopsiSpeciesLabel(pet.species))}</span><h3>${escapeHtml(pet.name)}</h3>
          <div class="ad-meta">${escapeHtml(pet.breed || 'Ras tidak diketahui')} · ${escapeHtml(adopsiSexLabel(pet.sex))}</div>
          <div class="ad-meta">${escapeHtml(adopsiAgeText(pet.ageMonths))} · ${escapeHtml(pet.city || '')}</div>
          <div class="ad-meta"><b>${escapeHtml(fee)}</b></div></div></a>`;
      }).join('');
    }
    if (pagination) {
      pagination.innerHTML = `<span>Menampilkan ${visible.length ? startIndex + 1 : 0}–${startIndex + visible.length} dari ${list.length} hewan</span>
        <div class="ad-pagination-controls">
          <button type="button" data-adopsi-page="${currentPage - 1}" ${currentPage === 1 ? 'disabled' : ''}>Sebelumnya</button>
          <span>Halaman ${currentPage} dari ${pages}</span>
          <button type="button" data-adopsi-page="${currentPage + 1}" ${currentPage === pages ? 'disabled' : ''}>Berikutnya</button>
        </div>`;
    }
  };

  function goToOrderPage(page) {
    orderListPage = page;
    renderOrders(orderData);
  }

  const filter = document.querySelector('[data-adopsi-filters]');
  if (filter) {
    filter.innerHTML = ADOPSI_SPECIES.map(([value, label]) =>
      `<button type="button" class="ad-chip ${value === 'all' ? 'is-active' : ''}" data-species="${value}" aria-pressed="${value === 'all'}">${label}</button>`
    ).join('') +
      '<select class="ad-select" data-adopsi-sex aria-label="Jenis kelamin"><option value="all">Semua jenis kelamin</option><option value="jantan">Jantan</option><option value="betina">Betina</option><option value="tidak_diketahui">Tidak diketahui</option></select>';
    filter.addEventListener('click', (event) => {
      const button = event.target.closest('[data-species]');
      if (!button) return;
      species = button.dataset.species;
      currentPage = 1;
      filter.querySelectorAll('[data-species]').forEach((item) => {
        item.classList.toggle('is-active', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
      draw();
    });
    filter.querySelector('[data-adopsi-sex]').addEventListener('change', (event) => {
      sex = event.target.value;
      currentPage = 1;
      draw();
    });
  }
  search?.addEventListener('input', () => {
    currentPage = 1;
    draw();
  });
  pagination?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-adopsi-page]');
    if (!button || button.disabled) return;
    currentPage = Number(button.dataset.adopsiPage);
    draw();
    grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const load = async () => {
    grid.innerHTML = adopsiSkeleton('cards', 6);
    if (pagination) pagination.innerHTML = '';
    try {
      const response = await withTimeout(fetch('/api/marketplace?action=adopsi-public-pets'), 15000, 'Memuat katalog hewan');
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Katalog gagal dimuat.');
      pets = data.data || [];
      draw();
    } catch (error) {
      console.error('[adopsi] katalog gagal:', error);
      grid.innerHTML = adopsiErrorHtml('Katalog belum bisa dimuat. Periksa koneksi lalu coba lagi.');
      grid.querySelector('[data-adopsi-retry]')?.addEventListener('click', load);
    }
  };
  await load();
}

/* ---------- Galeri foto geser (detail hewan) ---------- */
function adopsiGalleryHtml(images, name) {
  if (!images.length) return '<div class="ad-noimg ad-main">Tanpa foto</div>';
  const single = images.length === 1 ? ' is-single' : '';
  return `<div class="ad-gallery${single}" data-ad-gallery>
    <div class="ad-gallery-stage">
      <div class="ad-gallery-track" data-ad-track tabindex="0" aria-label="Foto ${escapeHtml(name)}">
        ${images.map((src, i) => `<img class="ad-gallery-slide" src="${escapeHtml(src)}" alt="${escapeHtml(name)} foto ${i + 1}"${i ? ' loading="lazy"' : ''}>`).join('')}
      </div>
      <button type="button" class="ad-gallery-nav ad-gallery-prev" data-ad-prev aria-label="Foto sebelumnya"><span class="material-symbols-outlined" aria-hidden="true">chevron_left</span></button>
      <button type="button" class="ad-gallery-nav ad-gallery-next" data-ad-next aria-label="Foto berikutnya"><span class="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
      <span class="ad-gallery-count" data-ad-count>1 / ${images.length}</span>
    </div>
    <div class="ad-thumbs">
      ${images.map((src, i) => `<button type="button" data-ad-thumb="${i}" class="${i === 0 ? 'is-active' : ''}" aria-label="Lihat foto ${i + 1}"><img src="${escapeHtml(src)}" alt=""></button>`).join('')}
    </div>
  </div>`;
}

function adopsiInitGallery(root) {
  const gallery = root.querySelector('[data-ad-gallery]');
  const track = gallery?.querySelector('[data-ad-track]');
  if (!track) return;
  const total = track.children.length;
  const prev = gallery.querySelector('[data-ad-prev]');
  const next = gallery.querySelector('[data-ad-next]');
  const count = gallery.querySelector('[data-ad-count]');
  const thumbs = [...gallery.querySelectorAll('[data-ad-thumb]')];
  const current = () => Math.round(track.scrollLeft / (track.clientWidth || 1)) || 0;
  const goTo = (i) => track.scrollTo({ left: Math.max(0, Math.min(total - 1, i)) * track.clientWidth });
  let ticking = false;
  const sync = () => {
    ticking = false;
    const i = Math.max(0, Math.min(total - 1, current()));
    if (count) count.textContent = `${i + 1} / ${total}`;
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= total - 1;
    thumbs.forEach((t, n) => t.classList.toggle('is-active', n === i));
  };
  prev?.addEventListener('click', () => goTo(current() - 1));
  next?.addEventListener('click', () => goTo(current() + 1));
  thumbs.forEach((t) => t.addEventListener('click', () => goTo(Number(t.dataset.adThumb))));
  track.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(sync); }
  }, { passive: true });
  track.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(current() - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(current() + 1); }
  });
  window.addEventListener('resize', () => goTo(current()));
  sync();
}

/* ===================== DETAIL HEWAN ===================== */
async function renderAdopsiPet(user) {
  const root = document.querySelector('[data-adopsi-pet]');
  if (!root) return;
  const petId = (new URLSearchParams(window.location.search).get('id') || '').trim();
  const notFound = '<section class="panel">' + adopsiEmptyHtml('Hewan tidak ditemukan atau sudah diadopsi.', 'index.html', 'Kembali ke katalog') + '</section>';
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(petId)) { root.innerHTML = notFound; return; }

  root.innerHTML = `<section class="panel" aria-busy="true">${adopsiSkeleton('rows', 1)}</section>`;
  let pet;
  try {
    const response = await withTimeout(fetch(`/api/marketplace?action=adopsi-public-pet&id=${encodeURIComponent(petId)}`), 15000, 'Memuat hewan');
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || 'Hewan gagal dimuat.');
    pet = data.pet;
  } catch (error) {
    console.error('[adopsi] detail hewan gagal dimuat:', error);
    root.innerHTML = `<section class="panel">${adopsiErrorHtml('Hewan gagal dimuat. Periksa koneksi lalu coba lagi.')}</section>`;
    root.querySelector('[data-adopsi-retry]')?.addEventListener('click', () => renderAdopsiPet(user));
    return;
  }
  if (!pet) { root.innerHTML = notFound; return; }

  const images = (Array.isArray(pet.images) && pet.images.length ? pet.images : [pet.imageUrl])
    .map(safeMarketplaceImageUrl).filter(Boolean);
  const fee = Number(pet.rehomingFee) > 0 ? formatCurrency(pet.rehomingFee) : 'Gratis';
  const isOwn = Boolean(user && pet.ownerId && pet.ownerId === user.uid);
  const temperament = Array.isArray(pet.temperament) ? pet.temperament.filter(Boolean) : [];

  let applyBlock;
  if (pet.ownerType !== 'user') {
    applyBlock = '<div class="ad-login-cta"><h3>Adopsi resmi Gamon Space</h3><p>Pengajuan hewan ini dilanjutkan melalui admin.</p></div>';
  } else if (isOwn) {
    applyBlock = '<div class="ad-login-cta"><h3>Ini hewan yang kamu daftarkan</h3><p>Kelola data dan pantau pelamar dari halaman Hewan Saya.</p><div class="ad-actions"><a class="btn btn-secondary" href="hewan-saya.html">Kelola hewan saya</a><a class="btn btn-secondary" href="pengajuan-masuk.html">Pengajuan masuk</a></div></div>';
  } else if (!user) {
    applyBlock = '<div class="ad-login-cta"><h3>Tertarik mengadopsi?</h3><p>Masuk atau daftar dulu untuk mengajukan adopsi.</p><div class="ad-actions"><a class="btn btn-primary" href="masuk.html" data-adopsi-return>Masuk</a><a class="btn btn-secondary" href="daftar.html" data-adopsi-return>Daftar</a></div></div>';
  } else {
    applyBlock = `<form class="ad-form" data-adopsi-apply-form novalidate>
      <div class="ad-fieldset"><h3>Ajukan adopsi ${escapeHtml(pet.name)}</h3>
        <div class="field"><label for="adHousing">Status tempat tinggal</label><select id="adHousing" name="housing" required><option value="rumah_sendiri">Rumah sendiri</option><option value="kontrakan">Kontrakan</option><option value="kos">Kos</option></select></div>
        <div class="ad-checks"><label class="ad-check"><input type="checkbox" name="housingAllowsPets"> Tempat tinggal mengizinkan hewan peliharaan</label><label class="ad-check"><input type="checkbox" name="householdAgree"> Semua penghuni rumah setuju</label></div>
        <div class="field"><label for="adExp">Pengalaman memelihara</label><textarea id="adExp" name="experience" rows="3" maxlength="500"></textarea></div>
        <div class="field"><label for="adOther">Hewan lain di rumah</label><textarea id="adOther" name="otherPets" rows="2" maxlength="300"></textarea></div>
        <div class="field"><label for="adHours">Waktu bersama hewan per hari (jam)</label><input id="adHours" name="dailyHours" type="number" min="0" max="24" value="8" required></div>
        <div class="field"><label for="adWhy">Alasan mengadopsi (minimal 30 karakter)</label><textarea id="adWhy" name="whyAdopt" maxlength="600" rows="4" required></textarea></div>
      </div>
      <div class="ad-fieldset"><h3>Komitmen wajib</h3>
        ${[['food', 'Menyediakan makanan'], ['vet', 'Siap merawat ke dokter hewan'], ['noAbandon', 'Tidak membuang atau meninggalkan'], ['noSell', 'Tidak menjual hewan'], ['allowHomeVisit', 'Menerima kunjungan rumah'], ['allowFollowUp', 'Menerima tindak lanjut d7/d30']].map(([key, label]) => `<label class="ad-check"><input type="checkbox" name="commitment_${key}"> ${label}</label>`).join('')}
      </div>
      <div class="ad-submit-bar"><p class="commerce-error" data-adopsi-apply-error role="alert"></p><button class="btn btn-primary" type="submit">Kirim pengajuan adopsi</button></div>
    </form>`;
  }

  root.innerHTML = `<section class="panel ad-detail">
    <div>${adopsiGalleryHtml(images, pet.name)}</div>
    <div>
      <span class="ad-tag">${escapeHtml(adopsiSpeciesLabel(pet.species))}</span>
      <h1 class="ad-title">${escapeHtml(pet.name)}</h1>
      <p class="ad-meta">${escapeHtml(pet.breed || 'Ras tidak diketahui')} · ${escapeHtml(pet.areaText || pet.city || '')}</p>
      <dl class="ad-facts">
        <div><dt>Jenis kelamin</dt><dd>${escapeHtml(adopsiSexLabel(pet.sex))}</dd></div>
        <div><dt>Umur</dt><dd>${escapeHtml(adopsiAgeText(pet.ageMonths))}</dd></div>
        <div><dt>Vaksin</dt><dd>${pet.vaccinated ? 'Sudah' : 'Belum'}</dd></div>
        <div><dt>Steril</dt><dd>${pet.sterilized ? 'Sudah' : 'Belum'}</dd></div>
        <div><dt>Biaya rehoming</dt><dd>${escapeHtml(fee)}</dd></div>
        ${pet.size ? `<div><dt>Ukuran</dt><dd>${escapeHtml(pet.size)}</dd></div>` : ''}
      </dl>
      ${temperament.length ? `<p>${temperament.map((t) => `<span class="ad-tag">${escapeHtml(t)}</span>`).join(' ')}</p>` : ''}
      <p style="white-space:pre-line">${escapeHtml(pet.description || '')}</p>
      <p><b>Catatan kesehatan:</b> ${escapeHtml(pet.healthNote || '-')}</p>
      ${pet.requirements ? `<p><b>Syarat adopter:</b> ${escapeHtml(pet.requirements)}</p>` : ''}
      <p class="ad-meta">Adopsi gratis. Biaya rehoming (jika ada) dibayar tunai saat serah terima.</p>
      ${applyBlock}
    </div></section>`;

  adopsiInitGallery(root);
  root.querySelectorAll('[data-adopsi-return]').forEach((link) => link.addEventListener('click', () => {
    localStorage.setItem('gamon_return_to', `hewan.html?id=${petId}`);
  }));

  const form = root.querySelector('[data-adopsi-apply-form]');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorEl = form.querySelector('[data-adopsi-apply-error]');
    const button = form.querySelector('button[type="submit"]');
    errorEl.textContent = '';
    const fd = new FormData(form);
    const whyAdopt = String(fd.get('whyAdopt') || '').trim();
    const hours = Number(fd.get('dailyHours'));
    if (!fd.get('housingAllowsPets')) { errorEl.textContent = 'Centang bahwa tempat tinggalmu mengizinkan hewan peliharaan.'; return; }
    if (!fd.get('householdAgree')) { errorEl.textContent = 'Semua penghuni rumah harus setuju.'; return; }
    if (!(hours >= 0 && hours <= 24)) { errorEl.textContent = 'Waktu bersama hewan harus 0 sampai 24 jam.'; return; }
    if (whyAdopt.length < 30) { errorEl.textContent = 'Alasan mengadopsi minimal 30 karakter.'; return; }
    const commitments = {};
    for (const key of ['food', 'vet', 'noAbandon', 'noSell', 'allowHomeVisit', 'allowFollowUp']) {
      commitments[key] = fd.get(`commitment_${key}`) === 'on';
      if (!commitments[key]) { errorEl.textContent = 'Semua komitmen wajib dicentang.'; return; }
    }
    const ok = await uiConfirm({
      title: 'Kirim pengajuan adopsi?',
      message: `Pengajuan untuk ${pet.name} akan dikirim ke pemilik. Pastikan semua jawaban sudah benar.`,
      confirmText: 'Ya, kirim', cancelText: 'Periksa lagi', icon: 'favorite'
    });
    if (!ok) return;
    await adopsiRunButton(button, 'Mengirim…', async () => {
      try {
        const result = await jasaRequest('adopsi-apply', {
          petId,
          form: {
            housing: fd.get('housing'),
            housingAllowsPets: true,
            householdAgree: true,
            experience: fd.get('experience'),
            otherPets: fd.get('otherPets'),
            dailyHours: hours,
            whyAdopt,
            commitments
          }
        }, user);
        showToast(`Pengajuan ${result.applicationCode} berhasil dikirim.`, 'success');
        setTimeout(() => { window.location.href = 'pengajuan.html'; }, 900);
      } catch (error) {
        errorEl.textContent = error.message || 'Pengajuan gagal dikirim.';
      }
    });
  });
}

/* ===================== HEWAN SAYA ===================== */
async function renderAdopsiMyPets(user) {
  const form = document.querySelector('[data-adopsi-pet-form]');
  const list = document.querySelector('[data-adopsi-my-pets]');
  if (!form || !list) return;
  const input = form.querySelector('[data-adopsi-images]');
  const previews = form.querySelector('[data-adopsi-previews]');
  const status = form.querySelector('[data-adopsi-form-error]');
  const titleEl = document.querySelector('[data-adopsi-form-title]');
  const cancelEdit = form.querySelector('[data-adopsi-cancel-edit]');
  const submitBtn = form.querySelector('button[type="submit"]');
  const submitLabel = submitBtn.textContent;
  const locationButton = form.querySelector('[data-adopsi-use-location]');
  const locationStatus = form.querySelector('[data-adopsi-location-status]');
  const locationDefault = locationStatus ? locationStatus.textContent : '';
  let images = [];
  let editingId = '';
  let pets = [];
  let petsPage = 1;
  const PETS_PAGE_SIZE = 8;
  const say = (text) => { if (status) status.textContent = text || ''; };
  const inKalsel = (lat, lng) => lat >= -4.3 && lat <= -1.2 && lng >= 114.3 && lng <= 116.8;

  locationButton?.addEventListener('click', () => {
    if (!navigator.geolocation) {
      if (locationStatus) locationStatus.textContent = 'Browser tidak mendukung lokasi otomatis.';
      return;
    }
    locationButton.disabled = true;
    if (locationStatus) locationStatus.textContent = 'Mencari lokasi saat ini…';
    navigator.geolocation.getCurrentPosition((position) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      if (!inKalsel(lat, lng)) {
        if (locationStatus) locationStatus.textContent = 'Lokasi saat ini berada di luar Kalimantan Selatan.';
      } else {
        form.elements.lat.value = lat.toFixed(6);
        form.elements.lng.value = lng.toFixed(6);
        if (locationStatus) locationStatus.textContent = `Lokasi dipakai: ${lat.toFixed(6)}, ${lng.toFixed(6)}.`;
      }
      locationButton.disabled = false;
    }, (error) => {
      const messages = {
        1: 'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser.',
        2: 'Lokasi tidak dapat ditentukan. Pastikan GPS aktif.',
        3: 'Permintaan lokasi melewati batas waktu. Coba lagi.'
      };
      if (locationStatus) locationStatus.textContent = messages[error.code] || 'Lokasi gagal dibaca.';
      locationButton.disabled = false;
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  });

  const renderPreviews = () => {
    previews.innerHTML = images.map((src, index) =>
      `<div class="ad-preview"><img src="${escapeHtml(src)}" alt="Foto ${index + 1}"><button type="button" data-remove-adopsi-photo="${index}" aria-label="Hapus foto ${index + 1}">×</button></div>`
    ).join('');
  };

  input.addEventListener('change', async () => {
    const room = 3 - images.length;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;
    if (room <= 0) { say('Maksimal 3 foto. Hapus salah satu dulu.'); return; }
    if (files.length > room) showToast(`Maksimal 3 foto. ${files.length - room} foto diabaikan.`, 'info');
    try {
      for (const file of files.slice(0, room)) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { showToast(`"${file.name}" bukan JPG, PNG, atau WebP.`, 'error'); continue; }
        if (file.size > 8 * 1024 * 1024) { showToast(`"${file.name}" lebih dari 8 MB.`, 'error'); continue; }
        const image = await adopsiResizeImage(file);
        if (image.length > 150000) throw new Error('Foto terlalu besar setelah dikompres. Pilih foto lain.');
        if (images.reduce((sum, current) => sum + current.length, 0) + image.length > 600000) throw new Error('Total ukuran foto melewati batas.');
        images.push(image);
      }
      say('');
    } catch (error) {
      say(error.message || 'Foto gagal diproses.');
    }
    renderPreviews();
  });
  previews.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-adopsi-photo]');
    if (!button) return;
    images.splice(Number(button.dataset.removeAdopsiPhoto), 1);
    renderPreviews();
  });

  const resetForm = () => {
    form.reset();
    editingId = '';
    images = [];
    renderPreviews();
    say('');
    if (titleEl) titleEl.textContent = 'Tambah hewan';
    if (cancelEdit) cancelEdit.hidden = true;
    submitBtn.textContent = submitLabel;
    if (locationStatus) locationStatus.textContent = locationDefault;
  };
  cancelEdit?.addEventListener('click', resetForm);

  const drawPets = () => {
    const page = paginateUserItems(list, pets, petsPage, PETS_PAGE_SIZE, goToPetsPage, 'hewan');
    petsPage = page.page;
    list.innerHTML = pets.length ? page.items.map((pet) => {
      const image = safeMarketplaceImageUrl(pet.imageUrl || pet.images?.[0]);
      const [label, cls] = pet.approvalStatus === 'approved' ? ['Disetujui', 'approved']
        : pet.approvalStatus === 'rejected' ? ['Ditolak', 'rejected'] : ['Menunggu persetujuan', 'pending'];
      return `<article class="ad-owner-item has-img">${image ? `<img src="${escapeHtml(image)}" alt="">` : '<div class="ad-noimg">Tanpa foto</div>'}
        <div><div class="ad-owner-item-title"><h3>${escapeHtml(pet.name)}</h3><span class="ad-approval ${cls}">${label}</span></div>
        ${pet.active === false ? '<span class="ad-approval">Nonaktif</span>' : ''}
        <p class="ad-meta">${escapeHtml(adopsiSpeciesLabel(pet.species))} · ${escapeHtml(pet.city || '')}</p>
        ${pet.approvalNote ? `<p class="ad-note">Catatan admin: ${escapeHtml(pet.approvalNote)}</p>` : ''}
        <div class="ad-actions"><button class="btn btn-secondary" type="button" data-adopsi-edit="${escapeHtml(pet.id)}">Edit</button><button class="btn btn-secondary" type="button" data-adopsi-toggle="${escapeHtml(pet.id)}">${pet.active === false ? 'Aktifkan' : 'Nonaktifkan'}</button><button class="btn btn-soft" type="button" data-adopsi-delete="${escapeHtml(pet.id)}">Hapus</button></div></div></article>`;
    }).join('') : adopsiEmptyHtml('Belum ada hewan. Isi formulir di atas untuk mulai merehoming.');
  };
  function goToPetsPage(page) {
    petsPage = page;
    drawPets();
  }
  const load = async () => {
    list.innerHTML = adopsiSkeleton('rows', 2);
    try {
      const result = await jasaRequest('adopsi-my-pets', {}, user);
      pets = result.data || [];
      drawPets();
    } catch (error) {
      console.error('[adopsi] hewan saya gagal dimuat:', error);
      list.innerHTML = adopsiErrorHtml('Daftar hewan belum bisa dimuat.');
      list.querySelector('[data-adopsi-retry]')?.addEventListener('click', load);
    }
  };

  list.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-adopsi-edit]');
    const toggle = event.target.closest('[data-adopsi-toggle]');
    const remove = event.target.closest('[data-adopsi-delete]');
    const button = edit || toggle || remove;
    if (!button) return;
    try {
      if (edit) {
        const pet = pets.find((item) => item.id === edit.dataset.adopsiEdit);
        if (!pet) return;
        editingId = pet.id;
        ['name', 'species', 'breed', 'sex', 'ageMonths', 'size', 'color', 'description', 'healthNote', 'requirements', 'reasonRehoming', 'rehomingFee', 'areaText', 'city', 'district', 'lat', 'lng']
          .forEach((name) => { if (form.elements[name]) form.elements[name].value = pet[name] ?? ''; });
        form.elements.temperament.value = Array.isArray(pet.temperament) ? pet.temperament.join(', ') : (pet.temperament || '');
        form.elements.confirmNonProtected.checked = true;
        form.elements.vaccinated.checked = pet.vaccinated === true;
        form.elements.sterilized.checked = pet.sterilized === true;
        images = Array.isArray(pet.images) ? pet.images.slice(0, 3) : [];
        renderPreviews();
        say('');
        if (titleEl) titleEl.textContent = `Edit hewan: ${pet.name}`;
        if (cancelEdit) cancelEdit.hidden = false;
        submitBtn.textContent = 'Simpan perubahan';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (toggle) {
        const pet = pets.find((item) => item.id === toggle.dataset.adopsiToggle);
        if (!pet) return;
        const activating = pet.active === false;
        if (!activating) {
          const ok = await uiConfirm({ title: `Nonaktifkan ${pet.name}?`, message: 'Hewan tidak akan tampil di katalog sampai kamu mengaktifkannya lagi.', confirmText: 'Nonaktifkan', tone: 'warning' });
          if (!ok) return;
        }
        button.disabled = true;
        await jasaRequest('adopsi-pet-toggle', { petId: pet.id, active: activating }, user);
        showToast(activating ? 'Hewan diaktifkan.' : 'Hewan dinonaktifkan.', 'success');
        await load();
      } else if (remove) {
        const pet = pets.find((item) => item.id === remove.dataset.adopsiDelete);
        const ok = await uiConfirm({
          title: `Hapus ${pet?.name || 'hewan'}?`,
          message: 'Data dan foto dihapus permanen. Hewan yang masih punya pengajuan aktif tidak dapat dihapus.',
          confirmText: 'Ya, hapus', tone: 'danger'
        });
        if (!ok) return;
        button.disabled = true;
        await jasaRequest('adopsi-pet-delete', { petId: remove.dataset.adopsiDelete }, user);
        if (editingId === remove.dataset.adopsiDelete) resetForm();
        showToast('Hewan dihapus.', 'success');
        await load();
      }
    } catch (error) {
      showToast(error.message || 'Perubahan gagal.', 'error');
      button.disabled = false;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    say('');
    const fd = new FormData(form);
    const lat = Number(fd.get('lat'));
    const lng = Number(fd.get('lng'));
    const fee = Number(fd.get('rehomingFee') || 0);
    if (!images.length) { say('Minimal satu foto hewan wajib ditambahkan.'); return; }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !fd.get('lat') || !fd.get('lng')) { say('Isi titik lokasi, atau tekan "Gunakan lokasi saya saat ini".'); return; }
    if (!inKalsel(lat, lng)) { say('Titik lokasi harus berada di Kalimantan Selatan.'); return; }
    if (!(fee >= 0 && fee <= 150000)) { say('Biaya rehoming maksimal Rp150.000.'); return; }
    if (fd.get('confirmNonProtected') !== 'on') { say('Centang pernyataan bahwa hewan bukan satwa dilindungi.'); return; }
    await adopsiRunButton(submitBtn, 'Menyimpan…', async () => {
      try {
        await jasaRequest('adopsi-pet-save', {
          ...(editingId ? { petId: editingId } : {}),
          name: fd.get('name'), species: fd.get('species'), breed: fd.get('breed'), sex: fd.get('sex'),
          ageMonths: Number(fd.get('ageMonths')), size: fd.get('size'), color: fd.get('color'),
          description: fd.get('description'), healthNote: fd.get('healthNote'), requirements: fd.get('requirements'),
          temperament: String(fd.get('temperament') || '').split(',').map((v) => v.trim()).filter(Boolean),
          vaccinated: fd.get('vaccinated') === 'on', sterilized: fd.get('sterilized') === 'on',
          reasonRehoming: fd.get('reasonRehoming'), rehomingFee: fee,
          areaText: fd.get('areaText'), city: fd.get('city'), district: fd.get('district'),
          lat, lng, confirmNonProtected: true, images
        }, user);
        resetForm();
        showToast('Tersimpan. Menunggu persetujuan admin.', 'success');
        await load();
        list.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        say(error.message || 'Hewan gagal disimpan.');
      }
    });
    submitBtn.textContent = editingId ? 'Simpan perubahan' : submitLabel;
  });
  await load();
}

/* ===================== PENGAJUAN MASUK (pemilik) ===================== */
async function renderAdopsiIncoming(user) {
  const list = document.querySelector('[data-adopsi-incoming]');
  if (!list) return;
  let apps = [];
  let appsPage = 1;
  const APPS_PAGE_SIZE = 8;

  const draw = () => {
    const page = paginateUserItems(list, apps, appsPage, APPS_PAGE_SIZE, goToAppsPage, 'pengajuan');
    appsPage = page.page;
    list.innerHTML = apps.length ? page.items.map((app) => {
      const [label, cls] = ADOPSI_STATUS[app.status] || [app.status, ''];
      const id = escapeHtml(app.id);
      let actions = '';
      if (app.status === 'submitted') actions = `<button class="btn btn-primary" data-adopsi-owner-action="interview" data-code="${id}">Lanjut ke tanya jawab</button><button class="btn btn-secondary" data-adopsi-owner-action="rejected" data-code="${id}">Tolak</button>`;
      if (app.status === 'interview') actions = `<button class="btn btn-primary" data-adopsi-owner-action="approved" data-code="${id}">Pilih pelamar</button><button class="btn btn-secondary" data-adopsi-owner-action="rejected" data-code="${id}">Tolak</button>`;
      if (app.status === 'approved') actions = `<button class="btn btn-primary" data-adopsi-owner-action="confirm-handover" data-code="${id}">Verifikasi kode serah terima</button>`;
      if (['interview', 'approved'].includes(app.status)) actions += `<a class="btn btn-secondary" href="chat.html?applicationCode=${encodeURIComponent(app.id)}">Chat pelamar</a>`;
      const f = app.form || {};
      const wa = adopsiWaLink(app.applicantPhone);
      return `<article class="ad-owner-item"><div>
        <div class="ad-owner-item-title"><h3>${escapeHtml(app.petName)}</h3><span class="commerce-status ${cls}">${escapeHtml(label)}</span></div>
        <p class="ad-meta">${id}</p>
        <p><b>Pelamar:</b> ${escapeHtml(app.applicantName)} · ${wa ? `<a href="${wa}" target="_blank" rel="noopener noreferrer">${escapeHtml(app.applicantPhone || 'WhatsApp')}</a>` : escapeHtml(app.applicantPhone || '-')}</p>
        ${app.meetup ? `<p><b>Serah terima:</b> ${escapeHtml(app.meetup.place || '-')} · ${escapeHtml(adopsiDateText(app.meetup.at))}</p>` : ''}
        <details class="ad-details"><summary>Lihat jawaban pelamar</summary><dl class="ad-qa">
          <div><dt>Tempat tinggal</dt><dd>${escapeHtml(ADOPSI_HOUSING[f.housing] || f.housing || '-')}${f.housingAllowsPets ? ' · mengizinkan hewan' : ''}</dd></div>
          <div><dt>Waktu bersama hewan</dt><dd>${Number(f.dailyHours) || 0} jam per hari</dd></div>
          <div><dt>Pengalaman</dt><dd>${escapeHtml(f.experience || '-')}</dd></div>
          <div><dt>Hewan lain di rumah</dt><dd>${escapeHtml(f.otherPets || '-')}</dd></div>
          <div><dt>Alasan mengadopsi</dt><dd>${escapeHtml(f.whyAdopt || '-')}</dd></div>
        </dl></details>
        <div class="ad-actions">${actions}</div></div></article>`;
    }).join('') : adopsiEmptyHtml('Belum ada pengajuan masuk.');
  };
  function goToAppsPage(page) {
    appsPage = page;
    draw();
  }

  const load = async () => {
    list.innerHTML = adopsiSkeleton('rows', 2);
    try {
      const result = await jasaRequest('adopsi-owner-applications', {}, user);
      apps = result.data || [];
      draw();
    } catch (error) {
      console.error('[adopsi] pengajuan masuk gagal dimuat:', error);
      list.innerHTML = adopsiErrorHtml('Pengajuan masuk belum bisa dimuat.');
      list.querySelector('[data-adopsi-retry]')?.addEventListener('click', load);
    }
  };

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-adopsi-owner-action]');
    if (!button) return;
    const action = button.dataset.adopsiOwnerAction;
    const app = apps.find((item) => item.id === button.dataset.code);
    const body = { applicationCode: button.dataset.code, status: action };
    let successMessage = 'Pengajuan diperbarui.';

    if (action === 'interview') {
      const ok = await uiConfirm({ title: 'Lanjut ke tanya jawab?', message: `Chat dengan ${app?.applicantName || 'pelamar'} akan dibuka supaya kamu bisa mengenal calon adopter.`, confirmText: 'Ya, buka chat', icon: 'chat' });
      if (!ok) return;
      successMessage = 'Tahap tanya jawab dimulai. Chat sudah terbuka.';
    } else if (action === 'rejected') {
      const reason = await uiPrompt({
        title: 'Tolak pengajuan?', message: 'Pelamar akan diberi tahu bahwa pengajuannya ditolak.',
        label: 'Alasan penolakan (opsional)', multiline: true, required: false, maxLength: 300,
        confirmText: 'Tolak pengajuan', tone: 'danger'
      });
      if (reason === null) return;
      body.note = reason;
      successMessage = 'Pengajuan ditolak.';
    } else if (action === 'approved') {
      const values = await uiForm({
        title: 'Pilih pelamar ini?', icon: 'check_circle', tone: 'success', confirmText: 'Pilih pelamar',
        message: 'Tentukan tempat dan waktu serah terima. Kode 6 digit dikirim ke pelamar lewat email.',
        fields: [
          { name: 'place', label: 'Lokasi serah terima', placeholder: 'Contoh: Depan Duta Mall, Banjarmasin', required: true, maxLength: 150 },
          { name: 'at', label: 'Waktu serah terima', type: 'datetime-local', required: true, min: uiLocalDateTimeValue(), validate: (v) => (Date.parse(v) > Date.now() ? '' : 'Pilih waktu di masa depan.') },
          { name: 'note', label: 'Catatan (opsional)', multiline: true, maxLength: 300 }
        ]
      });
      if (!values) return;
      body.place = values.place;
      body.at = Date.parse(values.at);
      body.note = values.note || '';
      successMessage = 'Pelamar dipilih. Kode serah terima dikirim kepadanya.';
    } else if (action === 'confirm-handover') {
      const code = await uiPrompt({
        title: 'Verifikasi serah terima', icon: 'verified', message: 'Minta kode 6 digit dari calon adopter saat bertemu langsung.',
        label: 'Kode serah terima', placeholder: '123456', inputMode: 'numeric', maxLength: 6, confirmText: 'Verifikasi',
        validate: (v) => (/^\d{6}$/.test(v) ? '' : 'Kode harus 6 digit angka.')
      });
      if (code === null) return;
      body.handoverCode = code;
      successMessage = 'Serah terima terverifikasi. Adopsi selesai!';
    }

    button.disabled = true;
    try {
      await jasaRequest('adopsi-owner-update', body, user);
      showToast(successMessage, 'success');
      await load();
    } catch (error) {
      uiAlert({ title: 'Pembaruan gagal', message: error.message || 'Coba lagi beberapa saat lagi.', tone: 'danger' });
      button.disabled = false;
    }
  });
  await load();
}

/* ===================== CHAT ===================== */
async function renderAdopsiChat(user) {
  const uid = user.uid;
  const layout = document.querySelector('.ad-chat-layout');
  const list = document.querySelector('[data-adopsi-chat-list]');
  const threadEl = document.querySelector('[data-adopsi-chat-thread]');
  const form = document.querySelector('[data-adopsi-chat-form]');
  const title = document.querySelector('[data-adopsi-chat-title]');
  const status = document.querySelector('[data-adopsi-chat-status]');
  const back = document.querySelector('[data-adopsi-chat-back]');
  if (!list || !threadEl || !form) return;
  const input = form.querySelector('textarea');
  const submit = form.querySelector('button[type="submit"]');
  const params = new URLSearchParams(window.location.search);
  const wanted = (params.get('applicationCode') || params.get('threadId') || '').trim();
  let threads = [];
  let activeId = '';
  let refreshing = false;
  let lastSig = '';
  let didInitialSelect = false;
  const say = (text) => { if (status) status.textContent = text || ''; };

  const drawList = () => {
    list.innerHTML = threads.length ? threads.map((thread) =>
      `<button type="button" class="ad-chat-item ${thread.id === activeId ? 'is-active' : ''}" data-ad-thread="${escapeHtml(thread.id)}">
        <strong>${escapeHtml(thread.petName || 'Adopsi')}</strong>
        <span>${escapeHtml(thread.lastMessage || 'Belum ada pesan')}</span>
      </button>`
    ).join('') : '<p class="muted">Chat tersedia setelah pemilik memulai tahap tanya jawab.</p>';
  };

  const loadMessages = async (threadId, force = false) => {
    try {
      const result = await jasaRequest('adopsi-chat-messages', { threadId }, user);
      if (activeId !== threadId) return;
      const messages = result.data || [];
      const sig = `${threadId}:${messages.length}:${messages[messages.length - 1]?.id || ''}`;
      if (!force && sig === lastSig) return;
      const wasNear = !lastSig || threadEl.scrollHeight - threadEl.scrollTop - threadEl.clientHeight < 80;
      lastSig = sig;
      threadEl.innerHTML = messages.length ? messages.map((message) => {
        const mine = message.senderId === uid;
        const ms = getCreatedAtMs(message.createdAt);
        const time = ms ? new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
        return `<div class="ad-chat-message ${mine ? 'is-mine' : ''}">
          <strong>${mine ? 'Anda' : escapeHtml(message.senderName || (message.senderRole === 'owner' ? 'Pemilik' : 'Pelamar'))}</strong>
          <p>${escapeHtml(message.text || '')}</p>${time ? `<small>${escapeHtml(time)}</small>` : ''}
        </div>`;
      }).join('') : '<p class="muted">Belum ada pesan. Mulai percakapan dengan menyapa.</p>';
      if (wasNear) threadEl.scrollTop = threadEl.scrollHeight;
      say('');
    } catch (error) {
      if (activeId === threadId) say(`Pesan gagal dimuat (${error.code || error.message || 'unknown'}).`);
    }
  };

  const loadThreads = async () => {
    try {
      const result = await jasaRequest('adopsi-chat-list', {}, user);
      threads = result.data || [];
      drawList();
      const thread = threads.find((item) => item.id === activeId);
      if (thread && title) title.textContent = thread.petName || 'Percakapan adopsi';
    } catch (error) {
      say(`Chat gagal dimuat (${error.code || error.message || 'unknown'}).`);
    }
  };

  const selectThread = async (threadId) => {
    activeId = threadId;
    lastSig = '';
    if (layout) layout.dataset.view = 'conversation';
    drawList();
    const thread = threads.find((item) => item.id === threadId);
    if (title) title.textContent = thread?.petName || 'Percakapan adopsi';
    if (input) input.disabled = false;
    if (submit) submit.disabled = false;
    threadEl.innerHTML = '<p class="muted">Memuat pesan…</p>';
    await loadMessages(threadId, true);
  };

  const refresh = async () => {
    if (refreshing) return;
    refreshing = true;
    try {
      await loadThreads();
      if (!didInitialSelect) {
        didInitialSelect = true;
        const match = wanted && threads.find((t) => t.id === wanted || t.applicationCode === wanted || t.applicationId === wanted);
        if (match) await selectThread(match.id);
        else if (threads.length && window.innerWidth >= 900) await selectThread(threads[0].id);
      } else if (activeId) {
        await loadMessages(activeId);
      }
    } finally {
      refreshing = false;
    }
  };

  list.innerHTML = '<p class="muted">Memuat…</p>';
  await refresh();
  const refreshTimer = window.setInterval(() => { if (!document.hidden) refresh(); }, 5000);
  window.addEventListener('beforeunload', () => window.clearInterval(refreshTimer), { once: true });

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-ad-thread]');
    if (button) selectThread(button.dataset.adThread);
  });
  back?.addEventListener('click', () => { if (layout) layout.dataset.view = 'list'; });
  input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = String(input?.value || '').trim();
    if (!activeId || !message || submit?.disabled) return;
    if (submit) submit.disabled = true;
    try {
      await jasaRequest('adopsi-notify-chat', { threadId: activeId, message }, user);
      if (input) input.value = '';
      say('');
      lastSig = '';
      await refresh();
    } catch (error) {
      say(error.message || 'Pesan gagal dikirim.');
    } finally {
      if (submit) submit.disabled = false;
      input?.focus();
    }
  });
}

/* ===================== ADOPSI SAYA (pelamar) ===================== */
async function renderAdopsiApplications(user) {
  const list = document.querySelector('[data-adopsi-applications]');
  if (!list) return;
  let apps = [];
  let appsPage = 1;
  const APPS_PAGE_SIZE = 8;
  const followupWindow = (app, phase) => {
    if (app.status !== 'completed' || !Number(app.completedAt)) return { open: false, label: 'Menunggu serah terima selesai' };
    const day = (Date.now() - Number(app.completedAt)) / 86400000;
    if (phase === 'd7') return day < 5 ? { open: false, label: 'Jendela d7 belum dibuka (H+5)' } : day >= 11 ? { open: false, label: 'Jendela d7 sudah berakhir' } : { open: true, label: 'Jendela d7 terbuka (H+5 s/d H+10)' };
    return day < 25 ? { open: false, label: 'Jendela d30 belum dibuka (H+25)' } : day >= 41 ? { open: false, label: 'Jendela d30 sudah berakhir' } : { open: true, label: 'Jendela d30 terbuka (H+25 s/d H+40)' };
  };
  const followupHtml = (app) => {
    if (app.status !== 'completed') return '';
    return ['d7', 'd30'].map((phase) => {
      const report = app.followUps?.[phase];
      const windowInfo = followupWindow(app, phase);
      const statusLabel = report?.status === 'verified' ? 'Diverifikasi admin' : report?.status === 'pending' ? 'Menunggu verifikasi admin' : report?.status === 'rejected' ? 'Ditolak admin' : windowInfo.label;
      const key = `${escapeHtml(app.id)}:${phase}`;
      return `<section class="ad-followup"><h4>Laporan ${phase === 'd7' ? '7 hari' : '30 hari'}</h4><p class="ad-meta">${escapeHtml(statusLabel)}</p>
        ${report?.status === 'pending' || report?.status === 'verified' ? `<p>${escapeHtml(report.note || '')}</p>${report.photo ? `<img class="ad-followup-photo" src="${escapeHtml(safeMarketplaceImageUrl(report.photo))}" alt="Foto tindak lanjut ${phase}">` : ''}` : ''}
        ${windowInfo.open && !report ? `<label>Foto laporan<input type="file" accept="image/jpeg,image/png,image/webp" data-ad-followup-photo="${key}"></label><label>Catatan<textarea rows="3" maxlength="1000" data-ad-followup-note="${key}" placeholder="Ceritakan kondisi dan perkembangan hewan"></textarea></label><button class="btn btn-primary" type="button" data-ad-followup-submit="${key}">Kirim laporan ${phase}</button>` : ''}</section>`;
    }).join('');
  };
  const reviewHtml = (app) => {
    if (app.status !== 'completed' || app.followUps?.d7?.status !== 'verified') return '';
    return `<form class="ad-review-form" data-ad-review-form="${escapeHtml(app.id)}"><h4>Beri ulasan adopsi</h4><label>Rating<select name="rating" required><option value="5">5 - Sangat baik</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1 - Kurang baik</option></select></label><label>Komentar<textarea name="comment" maxlength="600" rows="3"></textarea></label><button class="btn btn-secondary" type="submit">Kirim ulasan (+50 poin)</button></form>`;
  };

  const drawApplications = () => {
    const page = paginateUserItems(list, apps, appsPage, APPS_PAGE_SIZE, goToAppsPage, 'pengajuan');
    appsPage = page.page;
    list.innerHTML = apps.length ? page.items.map((app) => {
        const [label, cls] = ADOPSI_STATUS[app.status] || [app.status, ''];
        const id = escapeHtml(app.id);
        let actions = '';
        if (['submitted', 'interview', 'approved'].includes(app.status)) actions += `<button class="btn btn-secondary" data-adopsi-cancel="${id}">Batalkan pengajuan</button>`;
        if (['interview', 'approved'].includes(app.status)) actions += `<a class="btn btn-secondary" href="chat.html?applicationCode=${encodeURIComponent(app.id)}">Chat pemilik</a>`;
        if (app.status === 'approved') actions += `<button class="btn btn-primary" data-adopsi-received="${id}">Saya sudah menerima hewan</button>`;
        return `<article class="ad-owner-item" id="${id}"><div>
          <div class="ad-owner-item-title"><h3>${escapeHtml(app.petName)}</h3><span class="commerce-status ${cls}">${escapeHtml(label)}</span></div>
          <p class="ad-meta">${id} · Pemilik: ${escapeHtml(app.ownerName || '-')}</p>
          ${app.meetup ? `<p><b>Temu:</b> ${escapeHtml(app.meetup.place)} · ${escapeHtml(adopsiDateText(app.meetup.at))}</p>` : ''}
          ${app.status === 'approved' ? '<p class="ad-note">Kode 6 digit dikirim melalui email saat pemilik memilih Anda. Tunjukkan kode itu saat serah terima.</p>' : ''}
          ${app.rejectionNote ? `<p class="ad-note">Catatan: ${escapeHtml(app.rejectionNote)}</p>` : ''}
          ${followupHtml(app)}${reviewHtml(app)}
          <div class="ad-actions">${actions}</div></div></article>`;
    }).join('') : adopsiEmptyHtml('Belum ada pengajuan adopsi.', 'index.html', 'Lihat katalog');
  };
  const load = async () => {
    list.innerHTML = adopsiSkeleton('rows', 2);
    try {
      const result = await jasaRequest('adopsi-my-applications', {}, user);
      apps = result.data || [];
      drawApplications();
    } catch (error) {
      console.error('[adopsi] pengajuan gagal dimuat:', error);
      list.innerHTML = adopsiErrorHtml('Pengajuan belum bisa dimuat.');
      list.querySelector('[data-adopsi-retry]')?.addEventListener('click', load);
    }
  };
  function goToAppsPage(page) {
    appsPage = page;
    drawApplications();
  }

  list.addEventListener('click', async (event) => {
    const cancel = event.target.closest('[data-adopsi-cancel]');
    const received = event.target.closest('[data-adopsi-received]');
    const followupButton = event.target.closest('[data-ad-followup-submit]');
    const button = cancel || received || followupButton;
    if (!button) return;
    try {
      if (cancel) {
        const ok = await uiConfirm({ title: 'Batalkan pengajuan?', message: 'Pengajuan adopsi ini akan dibatalkan dan pemilik diberi tahu.', confirmText: 'Ya, batalkan', cancelText: 'Kembali', tone: 'danger' });
        if (!ok) return;
        button.disabled = true;
        await jasaRequest('adopsi-cancel', { applicationCode: cancel.dataset.adopsiCancel }, user);
        showToast('Pengajuan dibatalkan.', 'success');
      } else if (received) {
        const ok = await uiConfirm({ title: 'Hewan sudah kamu terima?', message: 'Konfirmasi hanya jika hewan sudah ada di tanganmu. Setelah itu jadwal laporan 7 dan 30 hari dimulai.', confirmText: 'Ya, sudah diterima', cancelText: 'Belum', tone: 'success', icon: 'pets' });
        if (!ok) return;
        button.disabled = true;
        await jasaRequest('adopsi-confirm-received', { applicationCode: received.dataset.adopsiReceived }, user);
        showToast('Selamat! Adopsi tercatat selesai.', 'success');
      } else {
        const [applicationCode, phase] = followupButton.dataset.adFollowupSubmit.split(':');
        const fileInput = list.querySelector(`[data-ad-followup-photo="${CSS.escape(`${applicationCode}:${phase}`)}"]`);
        const noteInput = list.querySelector(`[data-ad-followup-note="${CSS.escape(`${applicationCode}:${phase}`)}"]`);
        const file = fileInput?.files?.[0];
        const note = String(noteInput?.value || '').trim();
        if (!file) { showToast('Pilih foto laporan dulu.', 'error'); return; }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { showToast('Foto harus JPG, PNG, atau WebP.', 'error'); return; }
        if (note.length < 10) { showToast('Catatan tindak lanjut minimal 10 karakter.', 'error'); return; }
        followupButton.disabled = true;
        const photo = await adopsiResizeImage(file);
        if (photo.length > 150000) throw new Error('Foto terlalu besar setelah dikompres. Pilih foto lain.');
        await jasaRequest('adopsi-followup-submit', { applicationCode, phase, photo, note }, user);
        showToast(`Laporan ${phase} dikirim, menunggu verifikasi admin.`, 'success');
      }
      await load();
    } catch (error) {
      showToast(error.message || 'Pembaruan gagal.', 'error');
      button.disabled = false;
    }
  });

  list.addEventListener('submit', async (event) => {
    const form = event.target.closest('[data-ad-review-form]');
    if (!form) return;
    event.preventDefault();
    const fd = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    await adopsiRunButton(button, 'Mengirim…', async () => {
      try {
        await jasaRequest('adopsi-submit-review', { applicationCode: form.dataset.adReviewForm, rating: Number(fd.get('rating')), comment: fd.get('comment') }, user);
        showToast('Ulasan terkirim. Poin 50 masuk setelah validasi.', 'success');
        await load();
      } catch (error) {
        showToast(error.message || 'Ulasan gagal dikirim.', 'error');
      }
    });
  });
  await load();
}

/* ===================== DASHBOARD ===================== */
async function renderAdopsiDashboard(user) {
  const greet = document.querySelector('[data-greeting]');
  if (greet) greet.textContent = `Halo, ${getSafeUserName(currentUser()?.name || user?.displayName)}`;
  document.querySelectorAll('[data-ad-stat]').forEach((el) => { el.textContent = '…'; });
  const setText = (selector, value) => document.querySelectorAll(selector).forEach((el) => { el.textContent = value; });
  const checkin = document.querySelector('[data-points-checkin]');

  loadPointsInfo().then((points) => {
    setText('[data-points-balance]', Number(points?.balance || 0).toLocaleString('id-ID'));
    setText('[data-points-streak]', Number(points?.streak || 0).toLocaleString('id-ID'));
    if (checkin) {
      checkin.disabled = Boolean(points?.checkedInToday);
      checkin.textContent = points?.checkedInToday ? 'Sudah check-in hari ini' : 'Check-in harian';
    }
  }).catch((error) => console.warn('[adopsi] poin gagal dimuat:', error.message));

  checkin?.addEventListener('click', async () => {
    if (checkin.disabled) return;
    checkin.disabled = true;
    try {
      const result = await callMarketplaceApi('points-checkin');
      setText('[data-points-balance]', Number(result.balance || 0).toLocaleString('id-ID'));
      setText('[data-points-streak]', Number(result.streak || 0).toLocaleString('id-ID'));
      checkin.textContent = 'Sudah check-in hari ini';
      showToast(`+${result.amount} poin`, 'success');
    } catch (error) {
      const already = error.code === 'already-checked-in';
      showToast(already ? 'Anda sudah check-in hari ini.' : (error.message || 'Check-in gagal.'), already ? 'info' : 'error');
      checkin.disabled = already;
      if (already) checkin.textContent = 'Sudah check-in hari ini';
    }
  });

  const [mine, incoming, adopted] = await Promise.allSettled([
    jasaRequest('adopsi-my-pets', {}, user),
    jasaRequest('adopsi-owner-applications', {}, user),
    jasaRequest('adopsi-my-applications', {}, user)
  ]);
  const pick = (r) => (r.status === 'fulfilled' ? r.value.data || [] : null);
  const myPets = pick(mine);
  const incomingApps = pick(incoming);
  const adoptedApps = pick(adopted);
  setText('[data-ad-stat="pets"]', myPets ? myPets.length : '—');
  setText('[data-ad-stat="incoming"]', incomingApps ? incomingApps.filter((a) => ['submitted', 'interview'].includes(a.status)).length : '—');
  setText('[data-ad-stat="applications"]', adoptedApps ? adoptedApps.filter((a) => ['submitted', 'interview', 'approved'].includes(a.status)).length : '—');
  setText('[data-ad-stat="completed"]', adoptedApps ? adoptedApps.filter((a) => a.status === 'completed').length : '—');

  const recent = document.querySelector('[data-ad-recent]');
  if (recent) {
    recent.innerHTML = adoptedApps && adoptedApps.length
      ? adoptedApps.slice(0, 5).map((app) => {
          const [label, cls] = ADOPSI_STATUS[app.status] || [app.status, ''];
          return `<a class="ad-recent-item" href="pengajuan.html#${escapeHtml(app.id)}"><strong>${escapeHtml(app.petName)}</strong><span class="commerce-status ${cls}">${escapeHtml(label)}</span></a>`;
        }).join('')
      : adopsiEmptyHtml('Belum ada pengajuan adopsi.', 'index.html', 'Lihat katalog');
  }
}

async function initAdopsiPage(page) {
  const protectedPages = ['adopsi-dashboard', 'adopsi-my-pets', 'adopsi-incoming', 'adopsi-applications', 'adopsi-profile', 'adopsi-chat'];
  adopsiSidebar();
  bindLogoutButtons();
  bindMobileSidebar();
  if (page === 'adopsi-home' || page === 'adopsi-pet') bindJasaMobileMenu(); // halaman tanpa sidebar: menu hamburger
  if (page === 'adopsi-home') {
    const homeJob = renderAdopsiHome().catch((error) => console.error('[adopsi] katalog gagal:', error));
    await adopsiBoot(false);
    return homeJob;
  }
  const user = await adopsiBoot(protectedPages.includes(page));
  if (protectedPages.includes(page) && !user) return;
  hydrateUserProfileUI();
  try {
    if (page === 'adopsi-pet') return await renderAdopsiPet(user);
    if (page === 'adopsi-dashboard') return await renderAdopsiDashboard(user);
    if (page === 'adopsi-my-pets') return await renderAdopsiMyPets(user);
    if (page === 'adopsi-incoming') return await renderAdopsiIncoming(user);
    if (page === 'adopsi-applications') return await renderAdopsiApplications(user);
    if (page === 'adopsi-chat') return await renderAdopsiChat(user);
    if (page === 'adopsi-profile') return renderProfile();
  } catch (error) {
    console.error('[adopsi] halaman gagal dimuat:', error);
    showPopup(error.message || 'Halaman gagal dimuat.', 'Gagal', 'error');
  }
}
// === ADOPSI END ===

/* =========================================================================
 * PRODUCT TOUR
 * Tiap halaman punya daftar langkah sendiri (kunci = document.body.dataset.page).
 *  s = selector target (kosong = kartu di tengah layar)
 *  m = selector pengganti di layar <= 980px (mis. menu hamburger)
 * Naikkan TOUR_VERSION jika ingin tour tampil lagi ke semua pengguna.
 * ========================================================================= */
const TOUR_VERSION = 'v1';
const TOUR_STEPS = {
  home: [
    { t: 'Selamat datang di Marketplace Mantan 👋', d: 'Kenalan singkat dulu, hanya sekitar 30 detik. Kamu bisa melewatinya kapan saja.' },
    { s: '.filter-bar', t: 'Cari & urutkan barang', d: 'Pilih kategori (termasuk 🎁 Gratis), lalu urutkan dari yang terbaru atau berdasarkan harga.' },
    { s: '[data-product-list]', t: 'Katalog barang', d: 'Tekan "Detail" untuk melihat foto dan kondisi barang, atau "+ Keranjang" untuk langsung memasukkannya.' },
    { s: '#payment .mm-area', t: 'Bayar online atau COD', d: 'Pilih QRIS/DOKU atau COD (bila tersedia) saat checkout di Keranjang. Barang lalu diantar ke alamatmu.' },
    { s: '#sell .mm-sell-intro', t: 'Punya barang untuk dijual?', d: 'Ajukan lewat form, tunggu persetujuan admin, lalu datang ke lokasi COD untuk dicek dan dibayar tunai.' },
    { s: '.header-menu-toggle', t: 'Masuk atau daftar', d: 'Buka menu ini untuk masuk atau daftar. Daftar dengan Google paling cepat, tanpa email verifikasi. Panduan ini juga bisa dibuka lagi dari sini.' }
  ],
  'dashboard.html': [
    { t: 'Ini dashboard akunmu', d: 'Dari sini kamu bisa memantau pesanan, chat, dan poin.' },
    { s: '.sidebar', m: '.mobile-menu-toggle', t: 'Menu utama', d: 'Dashboard, Jual Barang, Chat Admin, Gamon Space, dan Keluar ada di menu. Katalog, Keranjang, Pesanan, dan Akun ada di dock pada layar kecil; pada tablet buka menu utama.' },
    { s: '.cards-3', t: 'Ringkasan aktivitas', d: 'Lihat pesanan yang menunggu bayar, pesanan aktif, pesanan selesai, dan chat yang belum dibaca.' },
    { s: '[data-points-checkin]', t: 'Poin harian', d: 'Check-in tiap hari untuk menambah poin. Poin bisa ditukar jadi potongan harga di Keranjang (maksimal 50% subtotal).' },
    { s: '.top-panel a[href="beli.html"]', t: 'Mulai belanja', d: 'Buka katalog untuk melihat semua barang yang tersedia.' }
  ],
  'beli.html': [
    { s: '.filter-bar', t: 'Filter & urutan', d: 'Pilih kategori (termasuk 🎁 Gratis), lalu urutkan dari yang terbaru atau berdasarkan harga.' },
    { s: '[data-product-list]', t: 'Daftar barang', d: 'Tekan "Detail" untuk melihat foto dan kondisi, atau "+ Keranjang" untuk menambah. Gunakan panah untuk halaman berikutnya.' },
    { s: '[data-cart-link]', m: '.mobile-menu-toggle', m640: '.marketplace-dock [data-cart-link]', t: 'Keranjang', d: 'Jumlah barang tampil di dock pada layar kecil. Pada tablet, buka menu utama untuk menemukan Keranjang.' }
  ],
  'product.html': [
    { s: '[data-detail-gallery]', t: 'Foto barang', d: 'Geser atau tekan panah untuk melihat semua foto.' },
    { s: '.stock-row', t: 'Stok & jumlah', d: 'Cek sisa stok dan atur jumlah yang ingin dibeli. Barang bekas umumnya hanya 1 unit.' },
    { s: '[data-add-to-cart]', t: 'Masukkan ke keranjang', d: 'Setelah itu buka Keranjang untuk memilih metode pembayaran.' },
    { s: '[data-detail-map]', t: 'Lokasi toko', d: 'Titik lokasi toko ditampilkan di peta ini.' }
  ],
  'keranjang.html': [
    { s: '[data-cart-content]', t: 'Barang pilihanmu', d: 'Ubah jumlah atau hapus barang di sini. Stok dicek otomatis.' },
    { s: '[data-cart-shipping]', t: 'Alamat pengiriman', d: 'Alamat harus lengkap (termasuk titik peta di Kalimantan Selatan). Kalau belum, lengkapi lewat "Ubah alamat".' },
    { s: '.commerce-payment-options', t: 'Metode pembayaran', d: 'QRIS/DOKU untuk bayar online, atau COD jika tersedia. Alasannya tampil jika COD belum bisa dipakai.' },
    { s: '.commerce-panel-points', t: 'Tukar poin', d: 'Pakai poinmu untuk potongan harga. Minimal 1.000 poin.' },
    { s: '[data-checkout]', t: 'Checkout', d: 'Tekan tombol ini untuk membuat pesanan. Jangan tutup halaman saat diproses.' }
  ],
  'profil.html': [
    { s: '[data-profile-photo-preview]', t: 'Foto profil', d: 'Unggah foto JPG, PNG, atau WebP maksimal 2 MB.' },
    { s: '[data-shipping-completeness]', t: 'Status alamat', d: 'Harus berstatus "Alamat lengkap" agar kamu bisa checkout.' },
    { s: '#shippingCity', t: 'Pilih wilayah', d: 'Urutannya: kota/kabupaten, kecamatan, lalu kelurahan/desa. Jika desa tidak ada di daftar, pilih "Lainnya".' },
    { s: '#shippingMapsUrl', t: 'Titik peta', d: 'Tempel link Google Maps lalu tekan "Ambil koordinat", atau pakai "Gunakan lokasi saya".' },
    { s: '[data-profile-form] button[type="submit"]', t: 'Simpan', d: 'Jangan lupa simpan perubahan.' }
  ],
  'jual.html': [
    { s: '.sell-steps', t: 'Alur jual barang', d: 'Isi pengajuan, admin meninjau, kamu datang ke lokasi, lalu barang dicek dan dibayar tunai.' },
    { s: '[data-cod-location]', t: 'Lokasi COD', d: 'Di sinilah kamu membawa barang setelah pengajuan disetujui.' },
    { s: '[data-sell-photo-picker]', t: 'Foto barang', d: 'Tambahkan 1 sampai 3 foto. Foto dikompres otomatis di perangkatmu.' },
    { s: '[data-sell-submit]', t: 'Kirim pengajuan', d: 'Pantau statusnya di bagian "Pengajuan saya" di bawah.' }
  ],
  'chat.html': [
    { s: '[data-chat-new-general]', t: 'Pertanyaan umum', d: 'Tekan untuk memulai percakapan baru dengan admin.' },
    { s: '[data-chat-list]', t: 'Daftar percakapan', d: 'Chat per produk atau per pesanan tersimpan di sini. Angka merah berarti ada pesan baru.' }
  ]
};

function tourSeenKey(page) { return `gamon_marketplace_tour_${TOUR_VERSION}_${page}`; }
function tourIsSeen(page) { try { return localStorage.getItem(tourSeenKey(page)) === '1'; } catch (e) { return true; } }
function tourMarkSeen(page) { try { localStorage.setItem(tourSeenKey(page), '1'); } catch (e) { /* abaikan */ } }

function startProductTour(page) {
  const all = TOUR_STEPS[page];
  if (!all || document.querySelector('.tour-root')) return;

  const isVisible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
  };
  const resolve = (step) => {
    if (!step.s) return null;
    const list = window.innerWidth <= 640 && step.m640 ? [step.m640, step.s]
      : window.innerWidth <= 980 && step.m ? [step.m, step.s] : [step.s];
    for (const sel of list) {
      const el = document.querySelector(sel);
      if (el && isVisible(el)) return el;
    }
    return null;
  };
  const isPinned = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  };

  // Langkah yang targetnya tidak ada/tersembunyi dilewati otomatis.
  const steps = all.filter((step) => !step.s || resolve(step));
  if (!steps.length) return;

  const previousFocus = document.activeElement;
  const root = document.createElement('div');
  root.className = 'tour-root';
  root.innerHTML = `
    <div class="tour-shield"></div>
    <div class="tour-spot"></div>
    <div class="tour-tip" role="dialog" aria-modal="true" aria-labelledby="tourTitle">
      <span class="tour-count"></span>
      <h3 id="tourTitle"></h3>
      <p></p>
      <div class="tour-actions">
        <button class="tour-btn" type="button" data-tour-skip>Lewati</button>
        <span>
          <button class="tour-btn" type="button" data-tour-prev>Kembali</button>
          <button class="tour-btn primary" type="button" data-tour-next>Lanjut</button>
        </span>
      </div>
    </div>`;
  document.body.appendChild(root);

  const spot = root.querySelector('.tour-spot');
  const tip = root.querySelector('.tour-tip');
  const countEl = root.querySelector('.tour-count');
  const titleEl = root.querySelector('h3');
  const textEl = root.querySelector('p');
  const prevBtn = root.querySelector('[data-tour-prev]');
  const nextBtn = root.querySelector('[data-tour-next]');
  let idx = 0;
  let target = null;
  let raf = 0;

  const place = () => {
    if (!target) {
      tip.classList.add('is-mid');
      tip.classList.remove('is-dock');
      tip.style.left = '';
      tip.style.top = '';
      return;
    }
    tip.classList.remove('is-mid');
    const r = target.getBoundingClientRect();
    const pad = 8;
    spot.style.top = `${r.top - pad}px`;
    spot.style.left = `${r.left - pad}px`;
    spot.style.width = `${r.width + pad * 2}px`;
    spot.style.height = `${r.height + pad * 2}px`;

    const dock = window.innerWidth <= 600 || r.height > window.innerHeight - 340;
    tip.classList.toggle('is-dock', dock);
    if (dock) {
      tip.style.left = '';
      tip.style.top = '';
      return;
    }
    const tipH = tip.offsetHeight;
    const tipW = tip.offsetWidth;
    let top = r.bottom + pad + 14;
    if (top + tipH > window.innerHeight - 12) top = r.top - pad - 14 - tipH;
    if (top < 12) top = Math.max(12, window.innerHeight - tipH - 12);
    const left = Math.min(Math.max(12, r.left), window.innerWidth - tipW - 12);
    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
  };

  const settle = () => {
    cancelAnimationFrame(raf);
    const end = performance.now() + 700; // ikuti animasi scroll halus
    const tick = () => {
      place();
      if (performance.now() < end) raf = requestAnimationFrame(tick);
    };
    tick();
  };

  const show = (i) => {
    idx = i;
    const step = steps[i];
    target = step.s ? resolve(step) : null;
    countEl.textContent = `Langkah ${i + 1} dari ${steps.length}`;
    titleEl.textContent = step.t;
    textEl.textContent = step.d;
    prevBtn.hidden = i === 0;
    nextBtn.textContent = i === steps.length - 1 ? 'Selesai' : 'Lanjut';
    root.classList.toggle('is-center', !target);
    if (target && !isPinned(target)) {
      const r = target.getBoundingClientRect();
      window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 120), behavior: 'smooth' });
    }
    settle();
    nextBtn.focus({ preventScroll: true });
  };

  const close = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', settle);
    window.removeEventListener('scroll', place);
    document.removeEventListener('keydown', onKey);
    root.remove();
    tourMarkSeen(page);
    if (previousFocus && previousFocus.focus) previousFocus.focus({ preventScroll: true });
  };
  const next = () => (idx >= steps.length - 1 ? close() : show(idx + 1));
  const prev = () => { if (idx > 0) show(idx - 1); };
  function onKey(event) {
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowRight') next();
    else if (event.key === 'ArrowLeft') prev();
  }

  nextBtn.addEventListener('click', next);
  prevBtn.addEventListener('click', prev);
  root.querySelector('[data-tour-skip]').addEventListener('click', close);
  window.addEventListener('resize', settle);
  window.addEventListener('scroll', place, { passive: true });
  document.addEventListener('keydown', onKey);
  show(0);
}

function initProductTour() {
  const page = String(document.body?.dataset.page || '');
  if (!TOUR_STEPS[page]) return;
  // Halaman setelah login: jangan tampil jika belum login (akan dialihkan ke halaman masuk).
  if (page !== 'home' && page !== 'product.html' && !currentUser()) return;

  if (!document.querySelector('[data-tour-help]')) {
    const help = document.createElement('button');
    help.type = 'button';
    help.className = 'tour-help';
    help.setAttribute('data-tour-help', '');
    help.setAttribute('aria-label', 'Panduan penggunaan halaman ini');
    help.title = 'Panduan';
    help.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">help</span>';
    help.addEventListener('click', () => startProductTour(page));
    const menu = document.querySelector('[data-mobile-menu-panel], [data-marketplace-nav-panel], .sidebar');
    const shouldUseMenu = page === 'home' ? window.innerWidth <= 1180 : window.innerWidth <= 640;
    if (shouldUseMenu && menu) menu.appendChild(help);
    else document.body.appendChild(help);
  }

  if (!tourIsSeen(page) && !document.querySelector('.modal-backdrop.show')) {
    startProductTour(page);
  }
}

document.addEventListener('DOMContentLoaded', init);
document.addEventListener('DOMContentLoaded', () => setTimeout(initProductTour, 1200));
 
window.addEventListener('beforeunload', () => {
  if (window.__marketplaceChatCleanup) window.__marketplaceChatCleanup();
  if (window.__marketplaceHomeProductsCleanup) window.__marketplaceHomeProductsCleanup();
  if (window.__marketplaceBuyerProductsCleanup) window.__marketplaceBuyerProductsCleanup();
  if (window.__marketplaceGlobalChatUnsubscribe) window.__marketplaceGlobalChatUnsubscribe();
  if (window.__marketplaceCartUnsubscribe) window.__marketplaceCartUnsubscribe();
  if (window.__marketplaceSellCleanup) window.__marketplaceSellCleanup();
  if (window.__marketplaceCartCleanup) window.__marketplaceCartCleanup();
});