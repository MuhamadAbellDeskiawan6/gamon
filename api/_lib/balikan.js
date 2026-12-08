import crypto from 'crypto';
import { getAdminAuth, getAdminDb } from './firebase-admin.js';
import { readEnv, sendEmail } from './marketplace-orders.js';

const PROFILE_COLLECTION = 'balikan_profiles';
const MATCH_COLLECTION = 'balikan_matches';
const LIMIT_COLLECTION = 'balikan_limits';
const PAGE_COLLECTION = 'balikan_pages';
const BALIKAN_DASHBOARD_URL = 'https://gamonspace.my.id/user/balikan/dashboard.html';
const PROFILE_LIFETIME_MS = 365 * 24 * 60 * 60 * 1000;
const TARGET_CHANGE_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 10;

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

async function getUserStatus(uid, db = getAdminDb()) {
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
    announcedAt: announced ? Number(match.announcedAt) : null
  };
}

export async function removeProfile(uid, expectedOwnHash = '', db = getAdminDb()) {
  const profileRef = db.collection(PROFILE_COLLECTION).doc(uid);

  return db.runTransaction(async (tx) => {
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
    const match = matchSnapshot?.exists ? matchSnapshot.data() || {} : {};
    const otherProfiles = (match.participants || [])
      .filter((person) => person.uid !== uid)
      .map((person) => db.collection(PROFILE_COLLECTION).doc(person.uid));
    const otherSnapshots = await Promise.all(otherProfiles.map((ref) => tx.get(ref)));

    tx.delete(profileRef);
    if (pageRef && pageSnapshot?.exists) tx.delete(pageRef);
    if (limitRef && limitSnapshot?.exists && limitSnapshot.data()?.activeUid === uid) {
      tx.set(limitRef, { activeUid: null, updatedAt: Date.now() }, { merge: true });
    }
    if (matchRef && matchSnapshot?.exists) tx.delete(matchRef);
    otherSnapshots.forEach((snapshot, index) => {
      if (snapshot.exists && snapshot.data()?.matchId === matchRef?.id) {
        tx.update(otherProfiles[index], { matchId: null, status: 'active', updatedAt: Date.now() });
      }
    });
    return true;
  });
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

    tx.update(profileRef, { targetHash, status: 'active', matchId: null, updatedAt: now });
    tx.set(limitRef, { lastTargetHash: targetHash, lastTargetChangeAt: now, updatedAt: now }, { merge: true });
    if (matchRef && matchSnapshot?.exists) tx.delete(matchRef);
    otherSnapshots.forEach((snapshot, index) => {
      if (snapshot.exists && snapshot.data()?.matchId === matchRef?.id) {
        tx.update(otherRef[index], { matchId: null, status: 'active', updatedAt: now });
      }
    });
  });

  return getUserStatus(uid, db);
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
    'balikan-change-target': 'POST',
    'balikan-withdraw': 'POST',
    'balikan-page': 'GET',
    'balikan-page-update': 'POST',
    'balikan-page-reset': 'POST'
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
      !(action === 'balikan-announce' && bodyOf(req).agree === false)
    ) {
      const rateLimit = action === 'balikan-status' ? 60 : RATE_LIMIT;
      await applyRateLimit(db, claims.uid, action, rateLimit);
    }

    if (action === 'balikan-register') {
      const data = await registerProfile(claims.uid, claims, bodyOf(req));
      return res.status(200).json({ success: true, data });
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
    'balikan-admin-delete-by-phone': 'POST'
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
