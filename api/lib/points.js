import { getAdminDb } from './firebase-admin.js';

export const DEFAULT_POINT_RULES = {
  earnRate: 0.01,        // 1% dari nilai belanja/sewa
  checkin: 50,
  streakBonus: 200,
  streakDays: 7,
  minRedeem: 1000,
  maxRedeemPercent: 50,
  promoMultiplier: 1,    // 1 = tidak ada promo
  promoStart: 0,         // ms, 0 = langsung
  promoEnd: 0,           // ms, 0 = tanpa batas
  promoLabel: ''
};

const SETTINGS_COLLECTION = 'marketplace_settings';
const SETTINGS_DOC = 'points_rules';
let cache = { at: 0, rules: null };

function num(value, label, min, max, { int = true } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
    throw Object.assign(
      new Error(`${label} harus ${int ? 'bilangan bulat ' : ''}antara ${min} dan ${max}.`),
      { statusCode: 400, code: 'invalid-rules' }
    );
  }
  return n;
}

export function sanitizePointRules(input = {}) {
  const out = {
    earnRate: num(input.earnRate, 'Rate poin belanja', 0, 0.2, { int: false }),
    checkin: num(input.checkin, 'Poin check-in', 0, 10000),
    streakBonus: num(input.streakBonus, 'Bonus streak', 0, 100000),
    streakDays: num(input.streakDays, 'Hari streak', 2, 30),
    minRedeem: num(input.minRedeem, 'Minimal tukar poin', 1, 1000000),
    maxRedeemPercent: num(input.maxRedeemPercent, 'Maksimal tukar (%)', 1, 100),
    promoMultiplier: num(input.promoMultiplier ?? 1, 'Pengali promo', 1, 10, { int: false }),
    promoStart: num(input.promoStart ?? 0, 'Mulai promo', 0, 4102444800000),
    promoEnd: num(input.promoEnd ?? 0, 'Selesai promo', 0, 4102444800000),
    promoLabel: String(input.promoLabel ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80)
  };
  if (out.promoStart && out.promoEnd && out.promoEnd <= out.promoStart) {
    throw Object.assign(new Error('Waktu selesai promo harus setelah waktu mulai.'), { statusCode: 400, code: 'invalid-rules' });
  }
  return out;
}

export function resetPointRulesCache() {
  cache = { at: 0, rules: null };
}

export async function getPointRules({ fresh = false } = {}) {
  if (!fresh && cache.rules && Date.now() - cache.at < 60000) return cache.rules;
  let saved = {};
  try {
    const snap = await getAdminDb().collection(SETTINGS_COLLECTION).doc(SETTINGS_DOC).get();
    saved = snap.exists ? snap.data() || {} : {};
  } catch (error) {
    console.warn('[points] gagal membaca aturan poin, memakai bawaan:', error.message);
  }
  let rules;
  try {
    rules = sanitizePointRules({ ...DEFAULT_POINT_RULES, ...saved });
  } catch (error) {
    rules = { ...DEFAULT_POINT_RULES };
  }
  cache = { at: Date.now(), rules };
  return rules;
}

// Pengali promo yang sedang berlaku (1 jika tidak ada promo aktif).
export function activeMultiplier(rules, now = Date.now()) {
  const m = Number(rules?.promoMultiplier) || 1;
  if (m <= 1) return 1;
  if (rules.promoStart && now < rules.promoStart) return 1;
  if (rules.promoEnd && now > rules.promoEnd) return 1;
  return m;
}

// Poin yang didapat dari nilai belanja/sewa (sudah termasuk promo).
export function calcEarn(baseAmount, rules, now = Date.now()) {
  return Math.floor(Math.max(0, Number(baseAmount) || 0) * rules.earnRate * activeMultiplier(rules, now));
}