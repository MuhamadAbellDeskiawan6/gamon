import crypto from 'crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from './firebase-admin.js';
import { readEnv, sendEmail } from './marketplace-orders.js';

const PROFILE_COLLECTION = 'balikan_profiles';
const MATCH_COLLECTION = 'balikan_matches';
const LIMIT_COLLECTION = 'balikan_limits';
const PAGE_COLLECTION = 'balikan_pages';
const REWARD_COLLECTION = 'balikan_rewards';
const REWARD_CLAIM_COLLECTION = 'balikan_reward_claims';
const BALIKAN_DASHBOARD_URL = 'https://gamonspace.my.id/user/balikan/dashboard.html';
const PROFILE_LIFETIME_MS = 365 * 24 * 60 * 60 * 1000;
const TARGET_CHANGE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 10;
const CHAT_SUBCOLLECTION = 'messages';
const CHAT_MESSAGE_MAX = 1000;
const CHAT_PAGE_SIZE = 100;
const CHAT_SEND_LIMIT = 40;
const EX_EMAIL_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const BALIKAN_HOME_URL = 'https://gamonspace.my.id/user/balikan/index.html';

function fail(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

function targetCooldownError(lastChangeAt) {
  const until = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta'
  }).format(new Date(Number(lastChangeAt) + TARGET_CHANGE_COOLDOWN_MS));
  return fail(429, 'target-change-cooldown', `Nomor target hanya bisa diganti satu kali dalam 30 hari. Bisa diganti lagi setelah ${until} WIB.`);
}

export function createPageSlug() {
  return crypto.randomBytes(16).toString('hex');
}

function pageUrlForSlug(slug) {
  const vercelUrl = String(process.env.VERCEL_URL || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  if (process.env.VERCEL_ENV !== 'production' && vercelUrl) {
    const protocol = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(vercelUrl) ? 'http' : 'https';
    return `${protocol}://${vercelUrl}/b/${slug}`;
  }
  return `https://gamonspace.my.id/b/${slug}`;
}

function defaultPageDisplayName(name) {
  return String(name || '').trim().split(/\s+/)[0].slice(0, 30) || 'Aku';
}

export function validatePageDisplayName(value) {
  const displayName = String(value || '').trim().replace(/\s+/g, ' ');
  if (!displayName || displayName.length > 30) {
    throw fail(400, 'invalid-page-name', 'Nama panggilan wajib diisi dan maksimal 30 karakter.');
  }
  return displayName;
}

export function validatePageMessage(value) {
  const message = String(value || '').trim();
  if (message.length > 160) {
    throw fail(400, 'invalid-page-message', 'Pesan maksimal 160 karakter.');
  }
  if (/\+?\d(?:[\s()./-]*\d){7,}/.test(message)) {
    throw fail(400, 'invalid-page-message', 'Pesan tidak boleh berisi nomor telepon.');
  }
  if (/(?:[a-z][a-z0-9+.-]{1,15}:\/\/|www\.|localhost(?::\d+)?|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?|(?:\d{1,3}\.){3}\d{1,3})/i.test(message)) {
    throw fail(400, 'invalid-page-message', 'Pesan tidak boleh berisi tautan.');
  }
  return message;
}

export function publicPageResponse(
  page,
  profile,
  matchIsActive = true,
  match = null,
  partnerProfile = null,
  partnerPage = null,
  now = Date.now()
) {
  const inactive = { state: 'inactive' };
  if (
    !page ||
    !profile ||
    page.active !== true ||
    !['active', 'matched'].includes(profile.status) ||
    isExpired(profile, now) ||
    !matchIsActive ||
    (profile.uid && page.uid !== profile.uid)
  ) {
    return inactive;
  }

  const consent = match?.announcementConsents || {};
  const participants = Array.isArray(match?.participants) ? match.participants : [];
  const participantUids = [...new Set(participants
    .filter((person) => person?.uid)
    .map((person) => String(person.uid)))];
  const partner = participants.find((person) => person?.uid && person.uid !== profile.uid);
  const together = Boolean(
    match &&
    ['matched', 'awaiting_consent', 'confirmed'].includes(match.status) &&
    profile.status === 'matched' &&
    profile.matchId &&
    participants.length === 2 &&
    participantUids.length === 2 &&
    partner &&
    participants.some((person) => person?.uid === profile.uid) &&
    consent[profile.uid] === true &&
    consent[partner.uid] === true &&
    Number(match.announcedAt) > 0 &&
    partnerProfile &&
    partnerProfile.uid === partner.uid &&
    partnerProfile.matchId === profile.matchId &&
    partnerProfile.status === 'matched' &&
    !isExpired(partnerProfile, now) &&
    partnerPage?.uid === partner.uid &&
    partnerProfile.pageSlug &&
    partnerPage.active === true
  );
  if (together) {
    return {
      state: 'together',
      displayNames: [String(page.displayName || ''), String(partnerPage.displayName || '')],
      announcedAt: Number(match.announcedAt)
    };
  }
  return {
    state: 'open',
    displayName: String(page.displayName || ''),
    message: String(page.message || '')
  };
}

export function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  let normalized = digits;

  if (normalized.startsWith('0')) normalized = `62${normalized.slice(1)}`;
  else if (normalized.startsWith('8')) normalized = `62${normalized}`;

  if (!/^628\d{7,12}$/.test(normalized)) {
    throw fail(400, 'invalid-phone', 'Masukkan nomor WhatsApp Indonesia yang valid.');
  }
  return normalized;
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

function getSecret() {
  const secret = readEnv('BALIKAN_SECRET');
  if (secret.length < 32) {
    throw fail(503, 'balikan-not-configured', 'Layanan Balikan Mantan belum dikonfigurasi.');
  }
  return secret;
}

function hashValue(value) {
  return crypto.createHmac('sha256', getSecret()).update(String(value)).digest('hex');
}

function rewardClaimId(uidA, uidB) {
  return crypto.createHash('sha256')
    .update([String(uidA), String(uidB)].sort().join(':'))
    .digest('hex');
}

async function cancelPendingRewardClaims(tx, db, matchId, now) {
  const claims = await tx.get(
    db.collection(REWARD_CLAIM_COLLECTION).where('matchId', '==', String(matchId))
  );
  claims.docs.forEach((claim) => {
    if (claim.data()?.status !== 'pending') return;
    tx.update(claim.ref, {
      status: 'cancelled',
      contactName: FieldValue.delete(),
      contactPhone: FieldValue.delete(),
      updatedAt: now
    });
  });
}

function phoneHash(phone) {
  return hashValue(`phone:${phone}`);
}

export function normalizeRegistrationPhones(ownPhoneValue, targetPhoneValue) {
  const ownPhone = normalizePhone(ownPhoneValue);
  const targetPhone = normalizePhone(targetPhoneValue);
  if (ownPhone === targetPhone) {
    throw fail(400, 'same-phone', 'Nomor WhatsApp sendiri harus berbeda dari nomor target.');
  }
  return { ownPhone, targetPhone };
}

function bodyOf(req) {
  return req.body && typeof req.body === 'object' ? req.body : {};
}

async function authenticateUser(req, { requireVerified = true } = {}) {
  const authorization = String(req.headers?.authorization || '');
  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) throw fail(401, 'unauthenticated', 'Silakan masuk kembali.');

  let claims;
  try {
    claims = await getAdminAuth().verifyIdToken(match[1], true);
  } catch {
    throw fail(401, 'unauthenticated', 'Sesi tidak valid. Silakan masuk kembali.');
  }

  if (requireVerified && claims.email_verified !== true) {
    throw fail(403, 'email-not-verified', 'Verifikasi email Anda terlebih dahulu.');
  }
  if (!claims.uid || (requireVerified && !claims.email)) {
    throw fail(401, 'unauthenticated', 'Sesi tidak valid. Silakan masuk kembali.');
  }
  return claims;
}

async function applyRateLimit(db, uid, action, maxCount = RATE_LIMIT) {
  const ref = db.collection(LIMIT_COLLECTION).doc(hashValue(`rate:${uid}:${action}`));
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    const data = snapshot.exists ? snapshot.data() || {} : {};
    const windowStart = Number(data.rateWindowStart || 0);
    const count = now - windowStart >= RATE_WINDOW_MS ? 0 : Number(data.rateCount || 0);

    if (count >= maxCount) {
      throw fail(429, 'rate-limited', 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.');
    }

    tx.set(ref, {
      rateWindowStart: count === 0 ? now : windowStart,
      rateCount: count + 1,
      updatedAt: now
    }, { merge: true });
  });
}

function isExpired(profile, now = Date.now()) {
  return !Number(profile.expiresAt) || Number(profile.expiresAt) <= now;
}

function assertName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80) {
    throw fail(400, 'invalid-name', 'Nama wajib diisi dan maksimal 80 karakter.');
  }
  return name;
}

function assertProfileExists(snapshot) {
  if (!snapshot.exists) throw fail(404, 'profile-not-found', 'Profil Balikan Mantan tidak ditemukan.');
  return snapshot.data() || {};
}

function normalizeExEmail(value, ownEmail) {
  const email = String(value || '').trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw fail(400, 'invalid-ex-email', 'Format email mantan tidak valid.');
  }
  if (email === String(ownEmail || '').trim().toLowerCase()) {
    throw fail(400, 'same-email', 'Email mantan harus berbeda dari email akunmu.');
  }
  return email;
}

// Mengembalikan 'sent' | 'skipped' | 'failed'. Tidak pernah melempar error
// supaya pendaftaran tidak ikut gagal. Email tidak disimpan, hanya hash-nya.
// Mengembalikan 'sent' | 'skipped' | 'failed'. Tidak pernah melempar error
// supaya pendaftaran tidak ikut gagal. Email tidak disimpan, hanya hash-nya.
export async function sendExInvitation(db, email, pageUrl = '', { emailSender = sendEmail } = {}) {
  const ref = db.collection(LIMIT_COLLECTION).doc(hashValue(`exmail:${email}`));
  const now = Date.now();
  let claimed = false;
  try {
    claimed = await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(ref);
      const last = Number(snapshot.exists ? snapshot.data()?.lastSentAt : 0) || 0;
      if (last && now - last < EX_EMAIL_COOLDOWN_MS) return false;
      tx.set(ref, { lastSentAt: now, updatedAt: now }, { merge: true });
      return true;
    });
  } catch (error) {
    console.error('[balikan] ex invitation claim failed:', notificationFailureDetails(error));
    return 'failed';
  }
  if (!claimed) return 'skipped';

  try {
    const safePageUrl = /^https?:\/\/\S+$/.test(String(pageUrl || '')) ? String(pageUrl) : '';
    const subject = 'Seseorang membuka kesempatan balikan denganmu';
    const text = [
      'Halo,',
      '',
      'Seseorang yang mengenalmu mendaftarkan emailmu di Balikan Mantan (Gamon Space) karena ingin membuka kesempatan balikan.',
      '',
      ...(safePageUrl ? [`Lihat halaman balikannya: ${safePageUrl}`, ''] : []),
      'Kalau kamu juga ingin, daftar dan masukkan nomor WhatsApp-mu serta nomor WhatsApp orang yang kamu maksud. Nama lengkap dan nomor WhatsApp baru dibuka jika nomor kalian saling cocok.',
      '',
      `Daftar di sini: ${BALIKAN_HOME_URL}`,
      '',
      'Kalau kamu tidak tertarik, abaikan saja email ini. Alamat ini tidak akan menerima undangan lagi selama 30 hari.'
    ].join('\n');
    const html = [
      '<p>Halo,</p>',
      '<p>Seseorang yang mengenalmu mendaftarkan emailmu di <strong>Balikan Mantan</strong> (Gamon Space) karena ingin membuka kesempatan balikan.</p>',
      ...(safePageUrl
        ? [`<p>Lihat halaman balikannya: <a href="${escapeHtml(safePageUrl)}">${escapeHtml(safePageUrl)}</a></p>`]
        : []),
      '<p>Kalau kamu juga ingin, daftar dan masukkan nomor WhatsApp-mu serta nomor WhatsApp orang yang kamu maksud. Nama lengkap dan nomor WhatsApp baru dibuka jika nomor kalian saling cocok.</p>',
      `<p>Daftar di sini: <a href="${BALIKAN_HOME_URL}">${BALIKAN_HOME_URL}</a></p>`,
      '<p>Kalau kamu tidak tertarik, abaikan saja email ini. Alamat ini tidak akan menerima undangan lagi selama 30 hari.</p>'
    ].join('\n');
    await emailSender({ to: email, subject, text, html });
    return 'sent';
  } catch (error) {
    console.error('[balikan] ex invitation email failed:', notificationFailureDetails(error));
    // Batalkan klaim supaya bisa dicoba lagi nanti.
    await ref.set({ lastSentAt: 0, updatedAt: Date.now() }, { merge: true }).catch(() => {});
    return 'failed';
  }
}

export function createWaitingNotificationState(waitingUid, now = Date.now()) {
  return {
    [waitingUid]: { status: 'pending', updatedAt: now }
  };
}

async function registerProfile(uid, claims, body) {
  if (body.consent !== true || body.adultConfirmed !== true) {
    throw fail(400, 'consent-required', 'Persetujuan dan pernyataan berusia minimal 18 tahun wajib disetujui.');
  }

  const nameInput = String(body.name || '').trim();
  const { ownPhone, targetPhone } = normalizeRegistrationPhones(body.ownPhone, body.targetPhone);
  const email = String(claims.email || '').trim().toLowerCase();
  const db = getAdminDb();
  const now = Date.now();
  const ownHash = phoneHash(ownPhone);
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  const limitRef = db.collection(LIMIT_COLLECTION).doc(ownHash);

  await db.runTransaction(async (tx) => {
    const profileSnapshot = await tx.get(profileRef);
    const existingProfile = profileSnapshot.exists ? profileSnapshot.data() || {} : {};
    const oldLimitRef = existingProfile.status === 'pending_verification' &&
      existingProfile.ownHash &&
      existingProfile.ownHash !== ownHash
      ? db.collection(LIMIT_COLLECTION).doc(String(existingProfile.ownHash))
      : null;
    const [limitSnapshot, oldLimitSnapshot] = await Promise.all([
      tx.get(limitRef),
      oldLimitRef ? tx.get(oldLimitRef) : Promise.resolve(null)
    ]);

    const limit = limitSnapshot.exists ? limitSnapshot.data() || {} : {};
    const activeUid = String(limit.activeUid || '');
    if (activeUid && activeUid !== uid) {
      throw fail(409, 'phone-already-active', 'Pendaftaran tidak dapat diproses. Hubungi admin jika ini nomor kamu.');
    }

    const lastTargetHash = String(limit.lastTargetHash || '');
    const lastTargetChangeAt = Number(limit.lastTargetChangeAt || 0);
    const targetHash = phoneHash(targetPhone);
    let name;
    let createdAt = now;
    let expiresAt = now + PROFILE_LIFETIME_MS;
    let registrationWindowStart = Number(limit.registrationWindowStart || 0);
    let registrationCount = now - registrationWindowStart >= RATE_WINDOW_MS
      ? 0
      : Number(limit.registrationCount || 0);

    if (profileSnapshot.exists) {
      const current = profileSnapshot.data() || {};
      if (current.status !== 'pending_verification') {
        throw fail(409, 'profile-exists', 'Profil Balikan Mantan sudah ada di akun ini.');
      }
      if (isExpired(current, now)) {
        throw fail(410, 'profile-expired', 'Profil lama sudah kedaluwarsa. Hapus profil lalu daftar kembali.');
      }
      if (lastTargetHash && lastTargetHash !== targetHash && now - lastTargetChangeAt < TARGET_CHANGE_COOLDOWN_MS) {
        throw targetCooldownError(lastTargetChangeAt);
      }
      name = assertName(nameInput || current.name);
      if (registrationCount >= 3) {
        throw fail(429, 'rate-limited', 'Terlalu banyak percobaan pendaftaran. Coba lagi beberapa saat lagi.');
      }
      createdAt = Number(current.createdAt || now);
      expiresAt = Number(current.expiresAt || now + PROFILE_LIFETIME_MS);
      tx.update(profileRef, {
        email,
        name,
        ownPhone,
        ownHash,
        targetHash,
        status: 'active',
        matchId: null,
        verificationCode: null,
        verificationExpiresAt: null,
        adultConfirmed: true,
        consentAt: now,
        activatedAt: now,
        updatedAt: now
      });
      if (oldLimitRef && oldLimitSnapshot?.exists && oldLimitSnapshot.data()?.activeUid === uid) {
        tx.set(oldLimitRef, { activeUid: null, updatedAt: now }, { merge: true });
      }
      registrationWindowStart = registrationCount === 0 ? now : registrationWindowStart;
      registrationCount += 1;
    } else {
      name = assertName(nameInput);
      if (lastTargetHash && lastTargetHash !== targetHash && now - lastTargetChangeAt < TARGET_CHANGE_COOLDOWN_MS) {
        throw targetCooldownError(lastTargetChangeAt);
      }
      if (registrationCount >= 3) {
        throw fail(429, 'rate-limited', 'Terlalu banyak percobaan pendaftaran. Coba lagi beberapa saat lagi.');
      }

      registrationWindowStart = registrationCount === 0 ? now : registrationWindowStart;
      registrationCount += 1;
      tx.create(profileRef, {
        uid,
        email,
        name,
        ownPhone,
        ownHash,
        targetHash,
        status: 'active',
        matchId: null,
        adultConfirmed: true,
        consentAt: now,
        activatedAt: now,
        createdAt,
        updatedAt: now,
        expiresAt
      });
    }

    tx.set(limitRef, {
      activeUid: uid,
      lastTargetHash: targetHash,
      lastTargetChangeAt: lastTargetHash === targetHash && lastTargetChangeAt
        ? lastTargetChangeAt
        : now,
      registrationWindowStart,
      registrationCount,
      updatedAt: now
    }, { merge: true });
  });

  return getUserStatus(uid, db);
}

async function createMatchIfReciprocal(uid, db = getAdminDb()) {
  const ownRef = db.collection(PROFILE_COLLECTION).doc(uid);
  const ownSnapshot = await ownRef.get();
  if (!ownSnapshot.exists) return null;

  const own = ownSnapshot.data() || {};
  const now = Date.now();
  if (own.status !== 'active' || isExpired(own, now) || own.matchId) return null;

  const ownLimitRef = db.collection(LIMIT_COLLECTION).doc(String(own.ownHash));
  const targetLimitRef = db.collection(LIMIT_COLLECTION).doc(String(own.targetHash));
  const targetLimitSnapshot = await targetLimitRef.get();
  const candidateUid = String(targetLimitSnapshot.data()?.activeUid || '');
  if (!candidateUid || candidateUid === uid) return null;

  const candidateRef = db.collection(PROFILE_COLLECTION).doc(candidateUid);
  const matchRef = db.collection(MATCH_COLLECTION).doc();
  const result = await db.runTransaction(async (tx) => {
    const [currentOwnSnapshot, currentCandidateSnapshot, ownLimitSnapshot, currentTargetLimitSnapshot] = await Promise.all([
      tx.get(ownRef),
      tx.get(candidateRef),
      tx.get(ownLimitRef),
      tx.get(targetLimitRef)
    ]);
    if (!currentOwnSnapshot.exists || !currentCandidateSnapshot.exists) return null;

    const currentOwn = currentOwnSnapshot.data() || {};
    const currentCandidate = currentCandidateSnapshot.data() || {};
    if (
      currentOwn.status !== 'active' ||
      currentCandidate.status !== 'active' ||
      isExpired(currentOwn) ||
      isExpired(currentCandidate) ||
      currentOwn.matchId ||
      currentCandidate.matchId ||
      currentOwn.targetHash !== currentCandidate.ownHash ||
      currentCandidate.targetHash !== currentOwn.ownHash ||
      ownLimitSnapshot.data()?.activeUid !== uid ||
      currentTargetLimitSnapshot.data()?.activeUid !== candidateUid
    ) {
      return null;
    }

    const participants = [
      { uid, name: currentOwn.name, email: currentOwn.email },
      { uid: candidateUid, name: currentCandidate.name, email: currentCandidate.email }
    ];
    const createdAt = Date.now();
    const notificationState = createWaitingNotificationState(candidateUid, createdAt);

    tx.create(matchRef, {
      participants,
      status: 'matched',
      notificationRecipientUid: candidateUid,
      notificationState,
      announcementConsents: {},
      announcedAt: null,
      createdAt,
      expiresAt: Math.min(Number(currentOwn.expiresAt), Number(currentCandidate.expiresAt)),
      updatedAt: createdAt
    });
    tx.update(ownRef, { status: 'matched', matchId: matchRef.id, updatedAt: createdAt });
    tx.update(candidateRef, { status: 'matched', matchId: matchRef.id, updatedAt: createdAt });
    return { id: matchRef.id, created: true };
  });

  if (!result?.created) return null;
  return result.id;
}

function notificationFailureDetails(error) {
  const cause = String(error?.message || 'Email delivery failed')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
    .replace(/\+?\d[\d\s().-]{6,}\d/g, '[nomor]')
    .slice(0, 300);
  return {
    code: String(error?.code || 'unknown').slice(0, 80),
    cause
  };
}

export async function sendMatchNotifications(db, matchRef, { emailSender = sendEmail } = {}) {
  const initialSnapshot = await matchRef.get();
  if (!initialSnapshot.exists) return;

  const match = initialSnapshot.data() || {};
  const notificationState = match.notificationState || {};
  const participants = Array.isArray(match.participants) ? match.participants : [];
  const participantByUid = new Map(participants.map((person) => [person.uid, person]));
  const waitingUid = match.notificationRecipientUid || participants[1]?.uid;

  for (const uid of Object.keys(notificationState)) {
    if (uid !== waitingUid) continue;
    const person = participantByUid.get(uid);
    if (!person) continue;
    const attemptId = crypto.randomBytes(12).toString('hex');
    let claimed = false;

    try {
      claimed = await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(matchRef);
        if (!snapshot.exists) return false;
        const currentMatch = snapshot.data() || {};
        if (!['matched', 'awaiting_consent', 'confirmed'].includes(currentMatch.status)) return false;

        const state = { ...(currentMatch.notificationState || {}) };
        const current = state[uid];
        if (!current || current.status === 'sent') return false;
        if (current.status === 'sending' && Date.now() - Number(current.updatedAt || 0) < 120000) return false;
        if (!['pending', 'failed', 'sending'].includes(current.status)) return false;

        state[uid] = { status: 'sending', updatedAt: Date.now(), attemptId };
        tx.update(matchRef, { notificationState: state, updatedAt: Date.now() });
        return true;
      });
    } catch (error) {
      console.error('[balikan] match email claim failed:', notificationFailureDetails(error));
    }
    if (!claimed) continue;

    try {
      const greeting = `Halo ${person.name || 'pengguna'},`;
      const update = 'Ajuan Balikan Mantan di akun Gamon Space kamu mendapat kecocokan.';
      const dashboardLine = `Buka dashboard: ${BALIKAN_DASHBOARD_URL}`;
      const reason = 'Email ini dikirim karena kamu mendaftarkan ajuan Balikan Mantan.';
      const subject = 'Ada pembaruan di akun Gamon Space kamu';
      const text = [greeting, '', update, '', dashboardLine, '', reason].join('\n');
      const html = [
        `<p>${escapeHtml(greeting)}</p>`,
        `<p>${escapeHtml(update)}</p>`,
        `<p>Buka dashboard: <a href="${BALIKAN_DASHBOARD_URL}">${BALIKAN_DASHBOARD_URL}</a></p>`,
        `<p>${escapeHtml(reason)}</p>`
      ].join('\n');
      const delivery = await emailSender({ to: person.email, subject, text, html });
      console.info('[balikan] match email accepted by provider:', {
        provider: delivery?.provider || 'unknown'
      });
    } catch (error) {
      const failure = notificationFailureDetails(error);
      try {
        await db.runTransaction(async (tx) => {
          const snapshot = await tx.get(matchRef);
          if (!snapshot.exists) return;
          const state = { ...(snapshot.data()?.notificationState || {}) };
          if (state[uid]?.attemptId !== attemptId) return;
          state[uid] = {
            status: 'failed',
            failureCode: failure.code,
            updatedAt: Date.now()
          };
          tx.update(matchRef, { notificationState: state, updatedAt: Date.now() });
        });
      } catch (stateError) {
        console.error('[balikan] email failure status update failed:', notificationFailureDetails(stateError));
      }
      console.error('[balikan] match email failed:', failure);
      continue;
    }

    try {
      await db.runTransaction(async (tx) => {
        const snapshot = await tx.get(matchRef);
        if (!snapshot.exists) return;
        const state = { ...(snapshot.data()?.notificationState || {}) };
        if (state[uid]?.attemptId !== attemptId) return;
        state[uid] = { status: 'sent', updatedAt: Date.now() };
        tx.update(matchRef, { notificationState: state, updatedAt: Date.now() });
      });
    } catch (error) {
      console.error('[balikan] email sent but status update failed:', notificationFailureDetails(error));
    }
  }
}

function pageIsEligible(profile) {
  return ['active', 'matched'].includes(profile.status) && !isExpired(profile);
}

export async function ensurePageForProfile(uid, profile, db = getAdminDb()) {
  if (!pageIsEligible(profile)) return null;
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = createPageSlug();
    const pageRef = db.collection(PAGE_COLLECTION).doc(slug);
    const result = await db.runTransaction(async (tx) => {
      const currentSnapshot = await tx.get(profileRef);
      if (!currentSnapshot.exists) return null;
      const current = currentSnapshot.data() || {};
      if (!pageIsEligible(current)) return null;
      const currentSlug = String(current.pageSlug || '');
      if (currentSlug) {
        const currentPageRef = db.collection(PAGE_COLLECTION).doc(currentSlug);
        const currentPageSnapshot = await tx.get(currentPageRef);
        if (currentPageSnapshot.exists && currentPageSnapshot.data()?.uid === uid) {
          return { slug: currentSlug, page: currentPageSnapshot.data() || {} };
        }
        if (!currentPageSnapshot.exists) {
          const restoredPage = {
            uid,
            displayName: defaultPageDisplayName(current.name),
            message: '',
            active: true,
            createdAt: Date.now(),
            updatedAt: Date.now()
          };
          tx.create(currentPageRef, restoredPage);
          return { slug: currentSlug, page: restoredPage };
        }
      }

      const pageSnapshot = await tx.get(pageRef);
      if (pageSnapshot.exists) return false;
      const now = Date.now();
      const page = {
        uid,
        displayName: defaultPageDisplayName(current.name),
        message: '',
        active: true,
        createdAt: now,
        updatedAt: now
      };
      tx.create(pageRef, page);
      tx.update(profileRef, { pageSlug: slug, updatedAt: now });
      return { slug, page };
    });
    if (result === false) continue;
    return result;
  }
  throw fail(503, 'page-slug-unavailable', 'Link halaman belum dapat dibuat. Coba lagi.');
}

async function getOwnedPage(uid, profile, db = getAdminDb()) {
  const ensured = pageIsEligible(profile) ? await ensurePageForProfile(uid, profile, db) : null;
  const slug = String(profile.pageSlug || ensured?.slug || '');
  if (!slug) return null;
  const pageSnapshot = ensured
    ? null
    : await db.collection(PAGE_COLLECTION).doc(slug).get();
  const page = ensured?.page || (pageSnapshot?.exists ? pageSnapshot.data() || {} : null);
  if (!page || page.uid !== uid) return null;
  let matchIsActive = true;
  if (profile.matchId) {
    const matchSnapshot = await db.collection(MATCH_COLLECTION).doc(String(profile.matchId)).get();
    if (matchSnapshot.exists && matchSnapshot.data()?.status === 'closed') matchIsActive = false;
  }
  return {
    slug,
    url: pageUrlForSlug(slug),
    displayName: String(page.displayName || ''),
    message: String(page.message || ''),
    active: publicPageResponse(page, profile, matchIsActive).state !== 'inactive'
  };
}

async function getPublicPage(slugValue) {
  const slug = String(slugValue || '').trim();
  if (!/^[a-f0-9]{32}$/.test(slug)) return { state: 'inactive' };
  const db = getAdminDb();
  const pageSnapshot = await db.collection(PAGE_COLLECTION).doc(slug).get();
  if (!pageSnapshot.exists) return { state: 'inactive' };
  const page = pageSnapshot.data() || {};
  const uid = String(page.uid || '');
  if (!uid) return { state: 'inactive' };
  const profileSnapshot = await db.collection(PROFILE_COLLECTION).doc(uid).get();
  if (!profileSnapshot.exists) return { state: 'inactive' };
  const profile = { ...(profileSnapshot.data() || {}), uid };
  if (profile.pageSlug !== slug) return { state: 'inactive' };
  let matchIsActive = true;
  let match = null;
  let partnerProfile = null;
  let partnerPage = null;
  if (profile.matchId) {
    const matchSnapshot = await db.collection(MATCH_COLLECTION).doc(String(profile.matchId)).get();
    if (matchSnapshot.exists) {
      match = matchSnapshot.data() || {};
      matchIsActive = match.status !== 'closed';
      const consents = match.announcementConsents || {};
      const participants = Array.isArray(match.participants) ? match.participants : [];
      const partner = participants.find((person) => person?.uid && person.uid !== uid);
      if (
        matchIsActive &&
        Number(match.announcedAt) > 0 &&
        partner &&
        consents[uid] === true &&
        consents[partner.uid] === true
      ) {
        const partnerSnapshot = await db.collection(PROFILE_COLLECTION).doc(partner.uid).get();
        if (partnerSnapshot.exists) {
          partnerProfile = { ...(partnerSnapshot.data() || {}), uid: partner.uid };
          if (partnerProfile.pageSlug) {
            const partnerPageSnapshot = await db.collection(PAGE_COLLECTION).doc(String(partnerProfile.pageSlug)).get();
            if (partnerPageSnapshot.exists) partnerPage = partnerPageSnapshot.data() || {};
          }
        }
      }
    }
  }
  return publicPageResponse(page, profile, matchIsActive, match, partnerProfile, partnerPage);
}

export async function updateOwnedPage(uid, body, db = getAdminDb()) {
  const displayName = validatePageDisplayName(body.displayName);
  const message = validatePageMessage(body.message);
  if (typeof body.active !== 'boolean') {
    throw fail(400, 'invalid-page-active', 'Pilih apakah halaman ingin diaktifkan.');
  }
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  const profileSnapshot = await profileRef.get();
  const profile = assertProfileExists(profileSnapshot);
  if (!pageIsEligible(profile)) {
    throw fail(409, 'profile-not-active', 'Halaman hanya dapat diubah pada profil aktif.');
  }
  const owned = await ensurePageForProfile(uid, profile, db);
  if (!owned) throw fail(409, 'profile-not-active', 'Halaman hanya dapat diubah pada profil aktif.');
  const pageRef = db.collection(PAGE_COLLECTION).doc(owned.slug);
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const [currentProfileSnapshot, pageSnapshot] = await Promise.all([
      tx.get(profileRef),
      tx.get(pageRef)
    ]);
    const currentProfile = assertProfileExists(currentProfileSnapshot);
    if (!pageIsEligible(currentProfile) || currentProfile.pageSlug !== owned.slug) {
      throw fail(409, 'page-changed', 'Profil atau link halaman berubah. Muat ulang dashboard.');
    }
    if (!pageSnapshot.exists || pageSnapshot.data()?.uid !== uid) {
      throw fail(404, 'page-not-found', 'Halaman balikan tidak ditemukan. Muat ulang dashboard.');
    }
    const currentPage = pageSnapshot.data() || {};
    const announcementChanged =
      currentPage.displayName !== displayName ||
      body.active === false;
    if (announcementChanged && currentProfile.matchId) {
      const matchRef = db.collection(MATCH_COLLECTION).doc(String(currentProfile.matchId));
      const matchSnapshot = await tx.get(matchRef);
      if (matchSnapshot.exists) {
        await cancelPendingRewardClaims(tx, db, matchRef.id, now);
        tx.update(matchRef, {
          announcementConsents: {},
          announcedAt: null,
          updatedAt: now
        });
      }
    }
    tx.update(pageRef, { displayName, message, active: body.active, updatedAt: now });
  });
  return getUserStatus(uid, db);
}

export async function setAnnouncementAgreement(uid, agree, db = getAdminDb()) {
  if (typeof agree !== 'boolean') {
    throw fail(400, 'invalid-announcement-agreement', 'Persetujuan pengumuman harus dipilih.');
  }
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  return db.runTransaction(async (tx) => {
    const profileSnapshot = await tx.get(profileRef);
    const profile = assertProfileExists(profileSnapshot);
    if (profile.status !== 'matched' || !profile.matchId || isExpired(profile)) {
      throw fail(409, 'match-not-active', 'Persetujuan hanya dapat diberikan saat match aktif.');
    }

    const matchRef = db.collection(MATCH_COLLECTION).doc(String(profile.matchId));
    const matchSnapshot = await tx.get(matchRef);
    if (!matchSnapshot.exists) throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    const match = matchSnapshot.data() || {};
    if (
      !['matched', 'awaiting_consent', 'confirmed'].includes(match.status) ||
      (Number(match.expiresAt) > 0 && Number(match.expiresAt) <= Date.now())
    ) {
      throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    }

    const participants = Array.isArray(match.participants) ? match.participants : [];
    const participantUids = [...new Set(participants
      .filter((person) => person && typeof person === 'object')
      .map((person) => String(person.uid || ''))
      .filter(Boolean))];
    if (
      participants.length !== 2 ||
      participantUids.length !== 2 ||
      !participantUids.includes(uid)
    ) {
      throw fail(409, 'match-invalid', 'Data peserta match tidak valid.');
    }
    const partnerUid = participantUids.find((participantUid) => participantUid !== uid);
    const partnerRef = db.collection(PROFILE_COLLECTION).doc(partnerUid);
    const partnerSnapshot = await tx.get(partnerRef);
    if (!partnerSnapshot.exists) throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    const partnerProfile = partnerSnapshot.data() || {};
    if (
      partnerProfile.status !== 'matched' ||
      partnerProfile.matchId !== profile.matchId ||
      isExpired(partnerProfile)
    ) {
      throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    }

    if (agree) {
      const ownPageRef = profile.pageSlug
        ? db.collection(PAGE_COLLECTION).doc(String(profile.pageSlug))
        : null;
      const partnerPageRef = partnerProfile.pageSlug
        ? db.collection(PAGE_COLLECTION).doc(String(partnerProfile.pageSlug))
        : null;
      if (!ownPageRef || !partnerPageRef) {
        throw fail(409, 'pages-not-active', 'Aktifkan halaman kalian berdua sebelum mengumumkan.');
      }
      const [ownPageSnapshot, partnerPageSnapshot] = await Promise.all([
        tx.get(ownPageRef),
        tx.get(partnerPageRef)
      ]);
      if (
        !ownPageSnapshot.exists ||
        ownPageSnapshot.data()?.uid !== uid ||
        ownPageSnapshot.data()?.active !== true ||
        !partnerPageSnapshot.exists ||
        partnerPageSnapshot.data()?.uid !== partnerUid ||
        partnerPageSnapshot.data()?.active !== true
      ) {
        throw fail(409, 'pages-not-active', 'Aktifkan halaman kalian berdua sebelum mengumumkan.');
      }
    }

    const now = Date.now();
    let announcementConsents = {};
    let announcedAt = null;
    if (agree) {
      announcementConsents = {
        ...(match.announcementConsents || {}),
        [uid]: true
      };
      if (announcementConsents[partnerUid] === true) {
        announcedAt = Number(match.announcedAt) || now;
      }
    }
    if (!agree) await cancelPendingRewardClaims(tx, db, matchRef.id, now);
    tx.update(matchRef, {
      announcementConsents,
      announcedAt,
      updatedAt: now
    });
    return {
      myAgree: announcementConsents[uid] === true,
      partnerAgree: announcementConsents[partnerUid] === true,
      announced: Boolean(announcedAt)
    };
  });
}

export async function resetPageSlug(uid, db = getAdminDb(), slugFactory = createPageSlug) {
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = slugFactory();
    const newPageRef = db.collection(PAGE_COLLECTION).doc(slug);
    const result = await db.runTransaction(async (tx) => {
      const profileSnapshot = await tx.get(profileRef);
      const profile = assertProfileExists(profileSnapshot);
      if (!pageIsEligible(profile)) {
        throw fail(409, 'profile-not-active', 'Link hanya dapat diganti pada profil aktif.');
      }
      const oldSlug = String(profile.pageSlug || '');
      const oldPageRef = oldSlug ? db.collection(PAGE_COLLECTION).doc(oldSlug) : null;
      const [oldPageSnapshot, newPageSnapshot] = await Promise.all([
        oldPageRef ? tx.get(oldPageRef) : Promise.resolve(null),
        tx.get(newPageRef)
      ]);
      if (newPageSnapshot.exists) return false;
      const oldPage = oldPageSnapshot?.exists ? oldPageSnapshot.data() || {} : {};
      const ownedOldPage = oldPage.uid === uid ? oldPage : {};
      const now = Date.now();
      const page = {
        uid,
        displayName: validatePageDisplayName(ownedOldPage.displayName || defaultPageDisplayName(profile.name)),
        message: validatePageMessage(ownedOldPage.message || ''),
        active: ownedOldPage.active !== false,
        createdAt: Number(ownedOldPage.createdAt || now),
        updatedAt: now
      };
      tx.create(newPageRef, page);
      if (oldPageRef && oldPageSnapshot?.exists && oldPageSnapshot.data()?.uid === uid) {
        tx.delete(oldPageRef);
      }
      tx.update(profileRef, { pageSlug: slug, updatedAt: now });
      return { slug };
    });
    if (result === false) continue;
    return getUserStatus(uid, db);
  }
  throw fail(503, 'page-slug-unavailable', 'Link baru belum dapat dibuat. Coba lagi.');
}

async function getUserStatusBase(uid, db = getAdminDb()) {
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  let profileSnapshot = await profileRef.get();
  if (!profileSnapshot.exists) {
    return { status: 'waiting', hasProfile: false };
  }

  let profile = profileSnapshot.data() || {};
  if (isExpired(profile)) {
    await removeProfile(uid, '', db);
    return { status: 'waiting', hasProfile: false };
  }
  if (profile.status === 'pending_verification') {
    return {
      status: 'waiting',
      hasProfile: true,
      legacyPending: true,
      pendingPhone: profile.ownPhone,
      name: profile.name,
      page: await getOwnedPage(uid, profile, db)
    };
  }
  if (profile.status === 'rejected') {
    return {
      status: 'waiting',
      hasProfile: true,
      rejected: true,
      page: await getOwnedPage(uid, profile, db)
    };
  }
  if (profile.status === 'closed') {
    return { status: 'closed', hasProfile: true, page: await getOwnedPage(uid, profile, db) };
  }
  const page = await getOwnedPage(uid, profile, db);

  if (profile.status === 'active' && !profile.matchId) {
    await createMatchIfReciprocal(uid, db);
    profileSnapshot = await profileRef.get();
    profile = profileSnapshot.data() || {};
  }
  if (!profile.matchId) {
    return { status: 'waiting', hasProfile: true, page };
  }

  const matchRef = db.collection(MATCH_COLLECTION).doc(String(profile.matchId));
  const matchSnapshot = await matchRef.get();
  if (!matchSnapshot.exists) {
    return { status: 'waiting', hasProfile: true, page };
  }
  const match = matchSnapshot.data() || {};
  const participants = Array.isArray(match.participants) ? match.participants : [];
  const other = participants.find((person) => person.uid !== uid);
  if (!participants.some((person) => person.uid === uid)) {
    throw fail(403, 'match-access-denied', 'Match tidak dapat diakses.');
  }
  if (match.status === 'closed') {
    return {
      status: 'closed',
      hasProfile: true,
      page: page ? { ...page, active: false } : null,
      myAgree: false,
      partnerAgree: false,
      announced: false
    };
  }
  if (!['matched', 'awaiting_consent', 'confirmed'].includes(match.status) || !other) {
    return { status: 'waiting', hasProfile: true, page };
  }
  try {
    await sendMatchNotifications(db, matchRef);
  } catch (error) {
    console.error('[balikan] match notification processing failed:', notificationFailureDetails(error));
  }
  const otherSnapshot = await db.collection(PROFILE_COLLECTION).doc(other.uid).get();
  const otherProfile = otherSnapshot.exists ? otherSnapshot.data() || {} : {};
  if (!otherProfile.ownPhone || isExpired(otherProfile)) {
    return { status: 'waiting', hasProfile: true, page };
  }
  const partnerPageSnapshot = otherProfile.pageSlug
    ? await db.collection(PAGE_COLLECTION).doc(String(otherProfile.pageSlug)).get()
    : null;
  const partnerPage = partnerPageSnapshot?.exists ? partnerPageSnapshot.data() || {} : {};
  const canAnnounce = Boolean(
    page?.active === true &&
    otherProfile.status === 'matched' &&
    otherProfile.matchId === profile.matchId &&
    partnerPage.uid === other.uid &&
    partnerPage.active === true
  );
  const announcementConsents = match.announcementConsents || {};
  const myAgree = announcementConsents[uid] === true;
  const partnerAgree = announcementConsents[other.uid] === true;
  const announced = Boolean(canAnnounce && myAgree && partnerAgree && Number(match.announcedAt) > 0);
  return {
    status: 'matched',
    hasProfile: true,
    contact: { name: otherProfile.name, phone: otherProfile.ownPhone },
    page: page ? {
      ...page,
      announced,
      partnerDisplayName: String(partnerPage.displayName || '')
    } : page,
    partnerDisplayName: String(partnerPage.displayName || ''),
    canAnnounce,
    myAgree,
    partnerAgree,
    announced,
    announcedAt: announced ? Number(match.announcedAt) : null,
    chatAvailable: announced
  };
}

async function getUserStatus(uid, db = getAdminDb()) {
  const data = await getUserStatusBase(uid, db);
  const [rewardsSnapshot, profileSnapshot] = await Promise.all([
    db.collection(REWARD_COLLECTION).get(),
    db.collection(PROFILE_COLLECTION).doc(uid).get()
  ]);
  const items = rewardsSnapshot.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .filter((reward) => reward.active === true && Number.isInteger(reward.stock) && reward.stock > 0)
    .map(({ id, name, description, stock }) => ({ id, name, description, stock }));
  let claim = null;
  const profile = profileSnapshot.exists ? profileSnapshot.data() || {} : {};
  if (data.status === 'matched' && profile.matchId) {
    const matchSnapshot = await db.collection(MATCH_COLLECTION).doc(String(profile.matchId)).get();
    const participants = matchSnapshot.exists && Array.isArray(matchSnapshot.data()?.participants)
      ? matchSnapshot.data().participants
      : [];
    const other = participants.find((person) => person?.uid && person.uid !== uid);
    if (other) {
      const claimSnapshot = await db.collection(REWARD_CLAIM_COLLECTION)
        .doc(rewardClaimId(uid, other.uid))
        .get();
      if (claimSnapshot.exists) {
        const currentClaim = claimSnapshot.data() || {};
        claim = { rewardName: String(currentClaim.rewardName || ''), status: String(currentClaim.status || '') };
      }
    }
  }
  return { ...data, reward: { items, claim } };
}

function assertRewardText(value, field, maxLength) {
  const text = String(value || '').trim();
  if (!text || text.length > maxLength) {
    const labels = { name: 'nama hadiah', 'contact-name': 'nama penerima' };
    throw fail(400, `invalid-reward-${field}`, `Data ${labels[field] || field} tidak valid.`);
  }
  return text;
}

async function createRewardClaim(uid, body, db = getAdminDb()) {
  if (body.consent !== true) throw fail(400, 'reward-consent-required', 'Persetujuan pemrosesan kontak harus dipilih.');
  const rewardId = String(body.rewardId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(rewardId)) {
    throw fail(400, 'invalid-reward', 'Hadiah yang dipilih tidak valid.');
  }
  const contactName = assertRewardText(body.contactName, 'contact-name', 80);
  const contactPhone = normalizePhone(body.contactPhone);
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  const profileSnapshot = await profileRef.get();
  const profile = assertProfileExists(profileSnapshot);
  if (profile.status !== 'matched' || !profile.matchId || isExpired(profile)) {
    throw fail(409, 'match-not-active', 'Klaim hanya dapat diajukan saat match aktif.');
  }
  const matchRef = db.collection(MATCH_COLLECTION).doc(String(profile.matchId));
  const rewardRef = db.collection(REWARD_COLLECTION).doc(rewardId);
  await db.runTransaction(async (tx) => {
    const currentProfileSnapshot = await tx.get(profileRef);
    if (!currentProfileSnapshot.exists) throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    const currentProfile = currentProfileSnapshot.data() || {};
    if (currentProfile.status !== 'matched' || currentProfile.matchId !== profile.matchId || isExpired(currentProfile)) {
      throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    }
    const matchSnapshot = await tx.get(matchRef);
    if (!matchSnapshot.exists) throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    const match = matchSnapshot.data() || {};
    const now = Date.now();
    const matchParticipants = Array.isArray(match.participants) ? match.participants : [];
    const participantUids = [...new Set(matchParticipants
      .filter((person) => person && typeof person === 'object')
      .map((person) => String(person.uid || ''))
      .filter(Boolean))];
    if (
      !['matched', 'awaiting_consent', 'confirmed'].includes(match.status) ||
      (Number(match.expiresAt) > 0 && Number(match.expiresAt) <= now) ||
      matchParticipants.length !== 2 ||
      participantUids.length !== 2 ||
      !participantUids.includes(uid) ||
      !(Number(match.announcedAt) > 0) ||
      (match.announcementConsents || {})[participantUids.find((participantUid) => participantUid !== uid)] !== true ||
      (match.announcementConsents || {})[uid] !== true
    ) {
      throw fail(409, 'reward-not-eligible', 'Klaim hanya tersedia untuk match aktif yang sudah diumumkan bersama.');
    }
    const partnerUid = participantUids.find((participantUid) => participantUid !== uid);
    const partnerRef = db.collection(PROFILE_COLLECTION).doc(partnerUid);
    const claimRef = db.collection(REWARD_CLAIM_COLLECTION).doc(rewardClaimId(uid, partnerUid));
    const [partnerSnapshot, rewardSnapshot, claimSnapshot] = await Promise.all([
      tx.get(partnerRef),
      tx.get(rewardRef),
      tx.get(claimRef)
    ]);
    const partner = partnerSnapshot.exists ? partnerSnapshot.data() || {} : {};
    if (
      !partnerSnapshot.exists ||
      partner.status !== 'matched' ||
      partner.matchId !== profile.matchId ||
      isExpired(partner)
    ) {
      throw fail(409, 'match-not-active', 'Match sudah tidak aktif.');
    }
    if (!rewardSnapshot.exists || rewardSnapshot.data()?.active !== true || Number(rewardSnapshot.data()?.stock) <= 0) {
      throw fail(409, 'reward-unavailable', 'Hadiah ini sudah tidak tersedia.');
    }
    if (claimSnapshot.exists && claimSnapshot.data()?.status !== 'cancelled') {
      throw fail(409, 'reward-already-claimed', 'Pasangan ini sudah mengajukan klaim hadiah.');
    }
    const rewardName = String(rewardSnapshot.data()?.name || '');
    const claimData = {
      matchId: String(profile.matchId),
      participantUids,
      rewardId,
      rewardName,
      participantNames: [String(currentProfile.name || ''), String(partner.name || '')],
      contactName,
      contactPhone,
      consent: true,
      status: 'pending',
      createdAt: now,
      updatedAt: now
    };
    if (claimSnapshot.exists) tx.update(claimRef, claimData);
    else tx.create(claimRef, claimData);
  });
}

async function listRewardsAndClaims() {
  const db = getAdminDb();
  const [rewardsSnapshot, claimsSnapshot] = await Promise.all([
    db.collection(REWARD_COLLECTION).get(),
    db.collection(REWARD_CLAIM_COLLECTION).orderBy('createdAt', 'desc').get()
  ]);
  return {
    rewards: rewardsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
    claims: claimsSnapshot.docs.map((doc) => {
      const claim = doc.data() || {};
      return {
        claimId: doc.id,
        rewardName: String(claim.rewardName || ''),
        status: String(claim.status || ''),
        participantNames: Array.isArray(claim.participantNames) ? claim.participantNames : [],
        contactName: String(claim.contactName || ''),
        contactPhone: String(claim.contactPhone || ''),
        createdAt: Number(claim.createdAt || 0)
      };
    })
  };
}

async function saveReward(body, db = getAdminDb()) {
  const name = assertRewardText(body.name, 'name', 100);
  const description = String(body.description || '').trim();
  const stock = body.stock;
  if (description.length > 500) throw fail(400, 'invalid-reward-description', 'Deskripsi hadiah maksimal 500 karakter.');
  if (!Number.isInteger(stock) || stock < 0) throw fail(400, 'invalid-reward-stock', 'Stok hadiah harus bilangan bulat minimal 0.');
  if (typeof body.active !== 'boolean') throw fail(400, 'invalid-reward-active', 'Status aktif hadiah tidak valid.');
  const rewardId = String(body.rewardId || '').trim();
  if (rewardId && !/^[A-Za-z0-9_-]{1,128}$/.test(rewardId)) {
    throw fail(400, 'invalid-reward', 'ID hadiah tidak valid.');
  }
  const ref = rewardId
    ? db.collection(REWARD_COLLECTION).doc(rewardId)
    : db.collection(REWARD_COLLECTION).doc();
  const now = Date.now();
  const reward = { name, description, stock, active: body.active, updatedAt: now };
  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(ref);
    if (rewardId && !snapshot.exists) throw fail(404, 'reward-not-found', 'Hadiah tidak ditemukan.');
    if (snapshot.exists) tx.update(ref, reward);
    else tx.create(ref, { ...reward, createdAt: now });
  });
  return { id: ref.id, ...reward };
}

async function deleteReward(body, db = getAdminDb()) {
  const rewardId = String(body.rewardId || '').trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(rewardId)) {
    throw fail(400, 'invalid-reward', 'ID hadiah tidak valid.');
  }
  const rewardRef = db.collection(REWARD_COLLECTION).doc(rewardId);
  const claimsQuery = db.collection(REWARD_CLAIM_COLLECTION).where('rewardId', '==', rewardId);
  await db.runTransaction(async (tx) => {
    const [rewardSnapshot, claimsSnapshot] = await Promise.all([
      tx.get(rewardRef),
      tx.get(claimsQuery)
    ]);
    if (!rewardSnapshot.exists) throw fail(404, 'reward-not-found', 'Hadiah tidak ditemukan.');
    const hasOpenClaim = claimsSnapshot.docs.some((claim) =>
      ['pending', 'approved'].includes(claim.data()?.status)
    );
    if (hasOpenClaim) {
      throw fail(409, 'reward-has-open-claims', 'Hadiah tidak dapat dihapus selama masih ada klaim yang menunggu verifikasi atau pengiriman.');
    }
    tx.delete(rewardRef);
  });
}

async function updateRewardClaim(body, db = getAdminDb()) {
  const claimId = String(body.claimId || '').trim();
  const status = String(body.status || '').trim();
  if (!/^[a-f0-9]{64}$/.test(claimId)) throw fail(400, 'invalid-claim', 'ID klaim tidak valid.');
  if (!['approved', 'rejected', 'delivered'].includes(status)) {
    throw fail(400, 'invalid-claim-status', 'Status klaim tidak valid.');
  }
  const claimRef = db.collection(REWARD_CLAIM_COLLECTION).doc(claimId);
  await db.runTransaction(async (tx) => {
    const claimSnapshot = await tx.get(claimRef);
    if (!claimSnapshot.exists) throw fail(404, 'claim-not-found', 'Klaim tidak ditemukan.');
    const claim = claimSnapshot.data() || {};
    const now = Date.now();
    if (status === 'approved') {
      if (claim.status !== 'pending') throw fail(409, 'claim-status-conflict', 'Klaim ini tidak lagi menunggu persetujuan.');
      const matchRef = db.collection(MATCH_COLLECTION).doc(String(claim.matchId || ''));
      const rewardRef = db.collection(REWARD_COLLECTION).doc(String(claim.rewardId || ''));
      const [matchSnapshot, rewardSnapshot] = await Promise.all([tx.get(matchRef), tx.get(rewardRef)]);
      const match = matchSnapshot.exists ? matchSnapshot.data() || {} : {};
      const consents = match.announcementConsents || {};
      const participantUids = Array.isArray(claim.participantUids) ? claim.participantUids : [];
      const matchUids = Array.isArray(match.participants)
        ? [...new Set(match.participants.map((person) => String(person?.uid || '')).filter(Boolean))]
        : [];
      const activeAndAnnounced =
        matchSnapshot.exists &&
        ['matched', 'awaiting_consent', 'confirmed'].includes(match.status) &&
        (!Number(match.expiresAt) || Number(match.expiresAt) > now) &&
        Number(match.announcedAt) > 0 &&
        participantUids.length === 2 &&
        Array.isArray(match.participants) &&
        match.participants.length === 2 &&
        matchUids.length === 2 &&
        participantUids.every((uid) => matchUids.includes(uid)) &&
        participantUids.every((uid) => consents[uid] === true);
      if (!activeAndAnnounced) throw fail(409, 'match-not-announced', 'Match tidak lagi aktif dan diumumkan bersama.');
      if (!rewardSnapshot.exists || Number(rewardSnapshot.data()?.stock) <= 0) {
        throw fail(409, 'reward-out-of-stock', 'Stok hadiah sudah habis.');
      }
      tx.update(rewardRef, { stock: Number(rewardSnapshot.data().stock) - 1, updatedAt: now });
      tx.update(claimRef, { status, approvedAt: now, updatedAt: now });
      return;
    }
    if (status === 'rejected' && claim.status === 'pending') {
      tx.update(claimRef, { status, updatedAt: now });
      return;
    }
    if (status === 'delivered' && claim.status === 'approved') {
      tx.update(claimRef, { status, deliveredAt: now, updatedAt: now });
      return;
    }
    throw fail(409, 'claim-status-conflict', 'Perubahan status klaim tidak diizinkan.');
  });
}

export async function removeProfile(uid, expectedOwnHash = '', db = getAdminDb()) {
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  let purgeMatchId = '';

  const removed = await db.runTransaction(async (tx) => {
    purgeMatchId = '';
    const profileSnapshot = await tx.get(profileRef);
    if (!profileSnapshot.exists) return false;
    const profile = profileSnapshot.data() || {};
    if (expectedOwnHash && profile.ownHash !== expectedOwnHash) return false;
    const limitRef = profile.ownHash ? db.collection(LIMIT_COLLECTION).doc(profile.ownHash) : null;
    const matchRef = profile.matchId ? db.collection(MATCH_COLLECTION).doc(String(profile.matchId)) : null;
    const pageRef = profile.pageSlug ? db.collection(PAGE_COLLECTION).doc(String(profile.pageSlug)) : null;
    const [limitSnapshot, matchSnapshot, pageSnapshot] = await Promise.all([
      limitRef ? tx.get(limitRef) : Promise.resolve(null),
      matchRef ? tx.get(matchRef) : Promise.resolve(null),
      pageRef ? tx.get(pageRef) : Promise.resolve(null)
    ]);
    const now = Date.now();
    const match = matchSnapshot?.exists ? matchSnapshot.data() || {} : {};
    if (matchSnapshot?.exists) {
      await cancelPendingRewardClaims(tx, db, matchRef.id, now);
    }
    const otherProfiles = (match.participants || [])
      .filter((person) => person.uid !== uid)
      .map((person) => db.collection(PROFILE_COLLECTION).doc(person.uid));
    const otherSnapshots = await Promise.all(otherProfiles.map((ref) => tx.get(ref)));

    tx.delete(profileRef);
    if (pageRef && pageSnapshot?.exists) tx.delete(pageRef);
    if (limitRef && limitSnapshot?.exists && limitSnapshot.data()?.activeUid === uid) {
      tx.set(limitRef, { activeUid: null, updatedAt: now }, { merge: true });
    }
    if (matchRef && matchSnapshot?.exists) {
      tx.delete(matchRef);
      purgeMatchId = matchRef.id;
    }
    otherSnapshots.forEach((snapshot, index) => {
      if (snapshot.exists && snapshot.data()?.matchId === matchRef?.id) {
        tx.update(otherProfiles[index], { matchId: null, status: 'active', updatedAt: now });
      }
    });
    return true;
  });

  if (removed && purgeMatchId) await purgeChatMessages(db, purgeMatchId);
  return removed;
}

async function removeRegistrationByPhone(value) {
  const ownHash = phoneHash(normalizePhone(value));
  const db = getAdminDb();
  const limitRef = db.collection(LIMIT_COLLECTION).doc(ownHash);
  const [limitSnapshot, profilesSnapshot] = await Promise.all([
    limitRef.get(),
    db.collection(PROFILE_COLLECTION).where('ownHash', '==', ownHash).get()
  ]);
  const activeUid = String(limitSnapshot.data()?.activeUid || '');
  const uids = new Set(profilesSnapshot.docs.map((doc) => doc.id));
  if (activeUid) uids.add(activeUid);

  for (const uid of uids) {
    await removeProfile(uid, ownHash);
  }

  if (activeUid && !profilesSnapshot.docs.some((doc) => doc.id === activeUid)) {
    const activeProfileRef = db.collection(PROFILE_COLLECTION).doc(activeUid);
    await db.runTransaction(async (tx) => {
      const [currentLimit, activeProfile] = await Promise.all([
        tx.get(limitRef),
        tx.get(activeProfileRef)
      ]);
      if (currentLimit.data()?.activeUid === activeUid && !activeProfile.exists) {
        tx.set(limitRef, { activeUid: null, updatedAt: Date.now() }, { merge: true });
      }
    });
  }

  // Reset masa tunggu ganti target untuk nomor ini (hanya lewat admin).
  if (limitSnapshot.exists) {
    await limitRef.set({
      lastTargetHash: null,
      lastTargetChangeAt: 0,
      registrationWindowStart: 0,
      registrationCount: 0,
      updatedAt: Date.now()
    }, { merge: true });
  }
}

async function removeMatchData(matchIdValue) {
  const matchId = String(matchIdValue || '').trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(matchId)) {
    throw fail(400, 'invalid-match', 'Data match yang akan dihapus tidak valid.');
  }

  const db = getAdminDb();
  const matchRef = db.collection(MATCH_COLLECTION).doc(matchId);
  await db.runTransaction(async (tx) => {
    const matchSnapshot = await tx.get(matchRef);
    if (!matchSnapshot.exists) throw fail(404, 'match-not-found', 'Match tidak ditemukan.');

    const participants = Array.isArray(matchSnapshot.data()?.participants)
      ? matchSnapshot.data().participants
      : [];
    const uids = [...new Set(participants
      .filter((person) => person && typeof person === 'object')
      .map((person) => String(person.uid || '').trim())
      .filter(Boolean))];
    if (participants.length !== 2 || uids.length !== 2) {
      throw fail(409, 'match-invalid', 'Data peserta match tidak valid.');
    }

    const profileRefs = uids.map((uid) => db.collection(PROFILE_COLLECTION).doc(uid));
    const profileSnapshots = await Promise.all(profileRefs.map((ref) => tx.get(ref)));
    if (profileSnapshots.some((snapshot) => snapshot.exists && snapshot.data()?.matchId !== matchId)) {
      throw fail(409, 'match-profile-conflict', 'Profil peserta sudah tidak terhubung ke match ini.');
    }
    const ownHashes = [...new Set(profileSnapshots
      .filter((snapshot) => snapshot.exists)
      .map((snapshot) => String(snapshot.data()?.ownHash || ''))
      .filter(Boolean))];
    const limitRefs = ownHashes.map((hash) => db.collection(LIMIT_COLLECTION).doc(hash));
    const limitSnapshots = await Promise.all(limitRefs.map((ref) => tx.get(ref)));
    const pageRefs = profileSnapshots.map((snapshot) => snapshot.exists && snapshot.data()?.pageSlug
      ? db.collection(PAGE_COLLECTION).doc(String(snapshot.data().pageSlug))
      : null);
    const pageSnapshots = await Promise.all(pageRefs.map((ref) => ref ? tx.get(ref) : Promise.resolve(null)));

    await cancelPendingRewardClaims(tx, db, matchId, Date.now());
    tx.delete(matchRef);
    profileSnapshots.forEach((snapshot, index) => {
      if (snapshot.exists) tx.delete(profileRefs[index]);
    });
    pageSnapshots.forEach((snapshot, index) => {
      if (snapshot?.exists && snapshot.data()?.uid === uids[index]) tx.delete(pageRefs[index]);
    });
    limitSnapshots.forEach((snapshot, index) => {
      const activeUid = String(snapshot.data()?.activeUid || '');
      if (snapshot.exists && uids.includes(activeUid)) {
        tx.set(limitRefs[index], { activeUid: null, updatedAt: Date.now() }, { merge: true });
      }
    });
  });
  await purgeChatMessages(db, matchId);
}

export async function changeTarget(uid, value, db = getAdminDb()) {
  const targetPhone = normalizePhone(value);
  const targetHash = phoneHash(targetPhone);
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);
  const profileSnapshot = await profileRef.get();
  const profile = assertProfileExists(profileSnapshot);
  if (isExpired(profile)) throw fail(410, 'profile-expired', 'Pendaftaran sudah kedaluwarsa.');
  if (targetHash === profile.ownHash) throw fail(400, 'same-phone', 'Nomor WhatsApp sendiri harus berbeda dari nomor target.');
  if (targetHash === profile.targetHash) throw fail(400, 'same-target', 'Nomor target tidak berubah.');

  const limitRef = db.collection(LIMIT_COLLECTION).doc(String(profile.ownHash));
  const matchRef = profile.matchId ? db.collection(MATCH_COLLECTION).doc(String(profile.matchId)) : null;
  await db.runTransaction(async (tx) => {
    const [currentSnapshot, limitSnapshot, matchSnapshot] = await Promise.all([
      tx.get(profileRef),
      tx.get(limitRef),
      matchRef ? tx.get(matchRef) : Promise.resolve(null)
    ]);
    if (!currentSnapshot.exists) throw fail(404, 'profile-not-found', 'Profil Balikan Mantan tidak ditemukan.');
    const current = currentSnapshot.data() || {};
    const limit = limitSnapshot.exists ? limitSnapshot.data() || {} : {};
    const now = Date.now();
    if (current.status !== 'active' && current.status !== 'matched' && current.status !== 'confirmed') {
      throw fail(409, 'profile-not-active', 'Target hanya dapat diganti pada profil aktif.');
    }
    if (now - Number(limit.lastTargetChangeAt || 0) < TARGET_CHANGE_COOLDOWN_MS) {
      throw targetCooldownError(limit.lastTargetChangeAt);
    }

    const match = matchSnapshot?.exists ? matchSnapshot.data() || {} : {};
    const otherRef = (match.participants || [])
      .filter((person) => person.uid !== uid)
      .map((person) => db.collection(PROFILE_COLLECTION).doc(person.uid));
    const otherSnapshots = await Promise.all(otherRef.map((ref) => tx.get(ref)));

    if (matchRef && matchSnapshot?.exists) {
      await cancelPendingRewardClaims(tx, db, matchRef.id, now);
    }
    tx.update(profileRef, { targetHash, status: 'active', matchId: null, updatedAt: now });
    tx.set(limitRef, { lastTargetHash: targetHash, lastTargetChangeAt: now, updatedAt: now }, { merge: true });
    if (matchRef && matchSnapshot?.exists) tx.delete(matchRef);
    otherSnapshots.forEach((snapshot, index) => {
      if (snapshot.exists && snapshot.data()?.matchId === matchRef?.id) {
        tx.update(otherRef[index], { matchId: null, status: 'active', updatedAt: now });
      }
    });
  });

  if (profile.matchId) await purgeChatMessages(db, profile.matchId);
  return getUserStatus(uid, db);
}

/* ===================== CHAT BALIKAN ===================== */

function chatNotAvailable() {
  return fail(409, 'chat-not-available', 'Chat hanya tersedia selama kalian berdua menyetujui pengumuman balikan.');
}

async function getChatContext(uid, db = getAdminDb()) {
  const now = Date.now();
  const profileSnapshot = await db.collection(PROFILE_COLLECTION).doc(uid).get();
  const profile = profileSnapshot.exists ? profileSnapshot.data() || {} : {};
  if (profile.status !== 'matched' || !profile.matchId || isExpired(profile, now)) throw chatNotAvailable();

  const matchRef = db.collection(MATCH_COLLECTION).doc(String(profile.matchId));
  const matchSnapshot = await matchRef.get();
  if (!matchSnapshot.exists) throw chatNotAvailable();
  const match = matchSnapshot.data() || {};

  const participants = Array.isArray(match.participants) ? match.participants : [];
  const uids = [...new Set(participants
    .filter((person) => person && typeof person === 'object')
    .map((person) => String(person.uid || ''))
    .filter(Boolean))];
  if (participants.length !== 2 || uids.length !== 2 || !uids.includes(uid)) throw chatNotAvailable();
  const partnerUid = uids.find((id) => id !== uid);
  const consents = match.announcementConsents || {};

  if (
    !['matched', 'awaiting_consent', 'confirmed'].includes(match.status) ||
    (Number(match.expiresAt) > 0 && Number(match.expiresAt) <= now) ||
    !(Number(match.announcedAt) > 0) ||
    consents[uid] !== true ||
    consents[partnerUid] !== true
  ) {
    throw chatNotAvailable();
  }

  const partnerSnapshot = await db.collection(PROFILE_COLLECTION).doc(partnerUid).get();
  const partner = partnerSnapshot.exists ? partnerSnapshot.data() || {} : {};
  if (partner.status !== 'matched' || partner.matchId !== profile.matchId || isExpired(partner, now)) {
    throw chatNotAvailable();
  }
  return { matchRef, partnerUid };
}

function toChatMessage(doc, uid) {
  const data = doc.data() || {};
  return {
    id: doc.id,
    mine: data.senderUid === uid,
    text: String(data.text || ''),
    createdAt: Number(data.createdAt || 0)
  };
}

async function listChatMessages(uid, query, db = getAdminDb()) {
  const { matchRef } = await getChatContext(uid, db);
  const messages = matchRef.collection(CHAT_SUBCOLLECTION);
  const after = Number(query?.after);
  let docs;
  if (Number.isFinite(after) && after > 0) {
    // '>=' supaya pesan dengan timestamp sama tidak terlewat; klien membuang duplikat lewat id.
    const snapshot = await messages
      .where('createdAt', '>=', after)
      .orderBy('createdAt', 'asc')
      .limit(CHAT_PAGE_SIZE)
      .get();
    docs = snapshot.docs;
  } else {
    const snapshot = await messages
      .orderBy('createdAt', 'desc')
      .limit(CHAT_PAGE_SIZE)
      .get();
    docs = snapshot.docs.reverse();
  }
  return docs.map((doc) => toChatMessage(doc, uid));
}

async function sendChatMessage(uid, body, db = getAdminDb()) {
  const text = String(body?.text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  if (!text) throw fail(400, 'empty-message', 'Pesan tidak boleh kosong.');
  if (text.length > CHAT_MESSAGE_MAX) {
    throw fail(400, 'message-too-long', `Pesan maksimal ${CHAT_MESSAGE_MAX} karakter.`);
  }

  const { matchRef, partnerUid } = await getChatContext(uid, db);
  const messageRef = matchRef.collection(CHAT_SUBCOLLECTION).doc();
  const now = Date.now();

  // Cek ulang di dalam transaksi supaya pesan tidak masuk jika persetujuan baru saja dibatalkan.
  await db.runTransaction(async (tx) => {
    const snapshot = await tx.get(matchRef);
    if (!snapshot.exists) throw chatNotAvailable();
    const match = snapshot.data() || {};
    const consents = match.announcementConsents || {};
    if (
      !['matched', 'awaiting_consent', 'confirmed'].includes(match.status) ||
      !(Number(match.announcedAt) > 0) ||
      consents[uid] !== true ||
      consents[partnerUid] !== true
    ) {
      throw chatNotAvailable();
    }
    tx.create(messageRef, { senderUid: uid, text, createdAt: now });
    tx.update(matchRef, { chatLastMessageAt: now, chatLastSenderUid: uid });
  });

  return { id: messageRef.id, mine: true, text, createdAt: now };
}

async function purgeChatMessages(db, matchId) {
  if (!matchId) return;
  try {
    const collection = db.collection(MATCH_COLLECTION).doc(String(matchId)).collection(CHAT_SUBCOLLECTION);
    for (;;) {
      const snapshot = await collection.limit(400).get();
      if (snapshot.empty) return;
      const batch = db.batch();
      snapshot.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
  } catch (error) {
    console.error('[balikan] chat purge failed:', { matchId: String(matchId), code: error?.code || 'unknown' });
  }
}
async function listMatches() {
  const db = getAdminDb();
  const [matchesSnapshot, profilesSnapshot] = await Promise.all([
    db.collection(MATCH_COLLECTION)
    .orderBy('createdAt', 'desc')
    .limit(200)
    .get(),
    db.collection(PROFILE_COLLECTION).get()
  ]);
  const now = Date.now();
  const unmatchedCount = profilesSnapshot.docs.filter((doc) => {
    const profile = doc.data() || {};
    return !isExpired(profile, now) && ['active', 'pending_verification'].includes(profile.status);
  }).length;

  const matches = matchesSnapshot.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .filter((match) => !Number(match.expiresAt) || Number(match.expiresAt) > now)
    .map((match) => {
      const participants = Array.isArray(match.participants) ? match.participants : [];
      const notificationState = match.notificationState || {};
      return {
        matchId: match.id,
        status: match.status === 'closed' ? 'closed' : 'matched',
        participants: participants.map((person) => ({ name: person.name })),
        emailStatuses: participants.map((person) => ({
          name: person.name,
          status: notificationState[person.uid]?.status || 'not-required'
        })),
        createdAt: match.createdAt
      };
  });

  return { matches, unmatchedCount };
}

export async function handleBalikanUserAction(action, req, res) {
  const methods = {
    'balikan-register': 'POST',
    'balikan-status': 'GET',
    'balikan-announce': 'POST',
    'balikan-reward-claim': 'POST',
    'balikan-change-target': 'POST',
    'balikan-withdraw': 'POST',
    'balikan-page': 'GET',
    'balikan-page-update': 'POST',
    'balikan-page-reset': 'POST',
    'balikan-chat-messages': 'GET',
    'balikan-chat-send': 'POST'
  };
  if (!methods[action]) return res.status(404).json({ success: false, code: 'unknown-action', message: 'Aksi Balikan Mantan tidak dikenal.' });
  if (req.method !== methods[action]) return res.status(405).json({ success: false, code: 'method-not-allowed', message: 'Method not allowed.' });

  try {
    if (action === 'balikan-page') {
      return res.status(200).json({
        success: true,
        data: await getPublicPage(req.query?.slug)
      });
    }

    const claims = await authenticateUser(req, { requireVerified: action !== 'balikan-withdraw' });
    const db = getAdminDb();
    if (
      action !== 'balikan-withdraw' &&
      action !== 'balikan-chat-messages' &&
      !(action === 'balikan-announce' && bodyOf(req).agree === false)
    ) {
      const rateLimit = action === 'balikan-status'
        ? 60
        : action === 'balikan-chat-send'
          ? CHAT_SEND_LIMIT
          : RATE_LIMIT;
      await applyRateLimit(db, claims.uid, action, rateLimit);
    }

    if (action === 'balikan-register') {
      const body = bodyOf(req);
      // Validasi email dulu sebelum mendaftar, supaya input salah tidak membuat profil setengah jadi.
      const exEmail = body.notifyEx === true ? normalizeExEmail(body.targetEmail, claims.email) : '';
      const data = await registerProfile(claims.uid, claims, body);
      const pageUrl = data.page?.active === true ? data.page.url : '';
      const exEmailStatus = exEmail ? await sendExInvitation(db, exEmail, pageUrl) : 'none';
      return res.status(200).json({ success: true, data: { ...data, exEmailStatus } });
    }
    if (action === 'balikan-status') {
      const data = await getUserStatus(claims.uid);
      return res.status(200).json({ success: true, data });
    }
    if (action === 'balikan-announce') {
      await setAnnouncementAgreement(claims.uid, bodyOf(req).agree);
      const data = await getUserStatus(claims.uid);
      return res.status(200).json({ success: true, data });
    }
    if (action === 'balikan-reward-claim') {
      await createRewardClaim(claims.uid, bodyOf(req), db);
      const data = await getUserStatus(claims.uid);
      return res.status(200).json({ success: true, data });
    }
    if (action === 'balikan-change-target') {
      const data = await changeTarget(claims.uid, bodyOf(req).targetPhone);
      return res.status(200).json({ success: true, data });
    }
    if (action === 'balikan-page-update') {
      const data = await updateOwnedPage(claims.uid, bodyOf(req));
      return res.status(200).json({ success: true, data });
    }
    if (action === 'balikan-page-reset') {
      const data = await resetPageSlug(claims.uid);
      return res.status(200).json({ success: true, data });
    }
    if (action === 'balikan-chat-messages') {
      const messages = await listChatMessages(claims.uid, req.query, db);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ success: true, data: { messages } });
    }
    if (action === 'balikan-chat-send') {
      const message = await sendChatMessage(claims.uid, bodyOf(req), db);
      return res.status(200).json({ success: true, data: { message } });
    }
    await removeProfile(claims.uid);
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('[balikan] user action failed:', { action, code: error.code || 'unknown' });
    const status = Number(error.statusCode) || 500;
    return res.status(status).json({
      success: false,
      code: error.code || 'balikan-failed',
      message: status >= 500 ? 'Permintaan Balikan Mantan gagal. Coba lagi nanti.' : error.message
    });
  }
}

export async function handleBalikanAdminAction(action, req, res) {
  const methods = {
    'balikan-admin-matches': 'GET',
    'balikan-admin-delete-match': 'POST',
    'balikan-admin-delete-by-phone': 'POST',
    'balikan-admin-rewards': 'GET',
    'balikan-admin-reward-save': 'POST',
    'balikan-admin-reward-delete': 'POST',
    'balikan-admin-claim-update': 'POST'
  };
  if (!methods[action]) return res.status(404).json({ success: false, code: 'unknown-action', message: 'Aksi admin Balikan Mantan tidak dikenal.' });
  if (req.method !== methods[action]) return res.status(405).json({ success: false, code: 'method-not-allowed', message: 'Method not allowed.' });

  try {
    if (action === 'balikan-admin-matches') {
      return res.status(200).json({ success: true, data: await listMatches() });
    }
    if (action === 'balikan-admin-delete-match') {
      const matchId = String(bodyOf(req).matchId || '').trim();
      await removeMatchData(matchId);
      return res.status(200).json({ success: true });
    }
    if (action === 'balikan-admin-rewards') {
      return res.status(200).json({ success: true, data: await listRewardsAndClaims() });
    }
    if (action === 'balikan-admin-reward-save') {
      return res.status(200).json({ success: true, data: await saveReward(bodyOf(req)) });
    }
    if (action === 'balikan-admin-reward-delete') {
      await deleteReward(bodyOf(req));
      return res.status(200).json({ success: true });
    }
    if (action === 'balikan-admin-claim-update') {
      await updateRewardClaim(bodyOf(req));
      return res.status(200).json({ success: true });
    }
    if (action === 'balikan-admin-delete-by-phone') {
      await removeRegistrationByPhone(bodyOf(req).ownPhone);
      return res.status(200).json({
        success: true,
        message: 'Jika pendaftaran aktif ditemukan untuk nomor tersebut, data terkait telah dihapus.'
      });
    }
    return res.status(404).json({ success: false, code: 'unknown-action', message: 'Aksi admin Balikan Mantan tidak dikenal.' });
  } catch (error) {
    console.error('[balikan] admin action failed:', { action, code: error.code || 'unknown' });
    const status = Number(error.statusCode) || 500;
    return res.status(status).json({
      success: false,
      code: error.code || 'balikan-admin-failed',
      message: status >= 500 ? 'Permintaan admin Balikan Mantan gagal.' : error.message
    });
  }
}
