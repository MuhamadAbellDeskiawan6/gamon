import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPageSlug,
  createWaitingNotificationState,
  ensurePageForProfile,
  normalizePhone,
  normalizeRegistrationPhones,
  publicPageResponse,
  removeProfile,
  resetPageSlug,
  sendMatchNotifications,
  validatePageMessage
} from './balikan.js';

function makeMemoryDb(initial = {}) {
  const documents = new Map(
    Object.entries(initial).map(([key, value]) => [key, structuredClone(value)])
  );
  const ref = (collection, id) => ({
    key: `${collection}/${id}`,
    async get() {
      const value = documents.get(`${collection}/${id}`);
      return {
        exists: value !== undefined,
        data: () => value === undefined ? undefined : structuredClone(value)
      };
    },
    async update(value) {
      const current = documents.get(`${collection}/${id}`);
      if (!current) throw new Error('document does not exist');
      documents.set(`${collection}/${id}`, { ...current, ...structuredClone(value) });
    }
  });
  return {
    collection(name) {
      return { doc: (id) => ref(name, id) };
    },
    async runTransaction(callback) {
      const writes = [];
      const tx = {
        async get(document) {
          const value = documents.get(document.key);
          return {
            exists: value !== undefined,
            data: () => value === undefined ? undefined : structuredClone(value)
          };
        },
        create(document, value) {
          writes.push({ type: 'create', key: document.key, value });
        },
        set(document, value, options = {}) {
          writes.push({ type: 'set', key: document.key, value, merge: options.merge === true });
        },
        update(document, value) {
          writes.push({ type: 'update', key: document.key, value });
        },
        delete(document) {
          writes.push({ type: 'delete', key: document.key });
        }
      };
      const result = await callback(tx);
      for (const write of writes) {
        if (write.type === 'delete') {
          documents.delete(write.key);
        } else if (write.type === 'create') {
          if (documents.has(write.key)) throw new Error('document already exists');
          documents.set(write.key, structuredClone(write.value));
        } else if (write.type === 'update') {
          const current = documents.get(write.key);
          if (!current) throw new Error('document does not exist');
          documents.set(write.key, { ...current, ...structuredClone(write.value) });
        } else {
          const current = write.merge ? documents.get(write.key) || {} : {};
          documents.set(write.key, { ...current, ...structuredClone(write.value) });
        }
      }
      return result;
    },
    getDocument(key) {
      const value = documents.get(key);
      return value === undefined ? undefined : structuredClone(value);
    }
  };
}

function makeMatchHarness(matchData) {
  let match = structuredClone(matchData);
  let transactionQueue = Promise.resolve();
  const snapshot = () => ({
    exists: Boolean(match),
    data: () => structuredClone(match)
  });
  const matchRef = {
    async get() {
      return snapshot();
    }
  };
  const db = {
    runTransaction(callback) {
      const transaction = transactionQueue.then(async () => {
        const updates = [];
        const tx = {
          async get(ref) {
            assert.equal(ref, matchRef);
            return snapshot();
          },
          update(ref, data) {
            assert.equal(ref, matchRef);
            updates.push(data);
          }
        };
        const result = await callback(tx);
        for (const update of updates) match = { ...match, ...structuredClone(update) };
        return result;
      });
      transactionQueue = transaction.catch(() => undefined);
      return transaction;
    }
  };
  return { db, matchRef, getMatch: () => structuredClone(match) };
}

function makeMatch(notificationState = createWaitingNotificationState('waiting-a', 1)) {
  return {
    status: 'matched',
    participants: [
      { uid: 'trigger-b', name: 'Trigger B', email: 'b@example.test', phone: '6281111111111' },
      { uid: 'waiting-a', name: 'Waiting A', email: 'a@example.test', phone: '6282222222222' }
    ],
    notificationState
  };
}

test('creates long random page slugs', () => {
  const first = createPageSlug();
  const second = createPageSlug();
  assert.match(first, /^[a-f0-9]{32}$/);
  assert.ok(first.length >= 10);
  assert.notEqual(first, second);
});

test('creates an owned page with a random slug and first-name default', async () => {
  const profile = {
    status: 'active',
    name: 'Ayu Putri',
    expiresAt: Date.now() + 100000
  };
  const db = makeMemoryDb({ 'balikan_profiles/owner': profile });
  const page = await ensurePageForProfile('owner', profile, db);

  assert.match(page.slug, /^[a-f0-9]{32}$/);
  assert.equal(page.page.displayName, 'Ayu');
  assert.equal(page.page.uid, 'owner');
  assert.equal(db.getDocument('balikan_profiles/owner').pageSlug, page.slug);
  assert.equal(db.getDocument(`balikan_pages/${page.slug}`).active, true);
});

test('public page data contains only the approved fields', () => {
  const response = publicPageResponse({
    uid: 'private-uid',
    displayName: 'Nina',
    message: 'Aku masih terbuka',
    active: true,
    email: 'private@example.test',
    phone: '6281234567890'
  }, {
    status: 'active',
    expiresAt: Date.now() + 100000,
    uid: 'private-uid',
    name: 'Private Full Name'
  });

  assert.deepEqual(response, {
    displayName: 'Nina',
    message: 'Aku masih terbuka',
    active: true
  });
  assert.deepEqual(Object.keys(response).sort(), ['active', 'displayName', 'message']);
});

test('unknown, disabled, and closed-profile pages share a neutral response', () => {
  const neutral = { displayName: '', message: '', active: false };
  const page = { displayName: 'Nina', message: 'Ayo', active: true };
  assert.deepEqual(publicPageResponse(null, null), neutral);
  assert.deepEqual(publicPageResponse({ ...page, active: false }, {
    status: 'active',
    expiresAt: Date.now() + 100000
  }), neutral);
  assert.deepEqual(publicPageResponse(page, {
    status: 'closed',
    expiresAt: Date.now() + 100000
  }), neutral);
});

test('rejects phone numbers, links, and overlong public messages', () => {
  assert.equal(validatePageMessage('Aku masih terbuka'), 'Aku masih terbuka');
  assert.equal(validatePageMessage(''), '');
  assert.throws(() => validatePageMessage('Hubungi aku 0812 3456 7890'), {
    code: 'invalid-page-message'
  });
  assert.throws(() => validatePageMessage('Hubungi aku 0812/3456/7890'), {
    code: 'invalid-page-message'
  });
  assert.throws(() => validatePageMessage('Lihat https://contoh.id'), {
    code: 'invalid-page-message'
  });
  assert.throws(() => validatePageMessage('Lihat ftp://192.168.1.1'), {
    code: 'invalid-page-message'
  });
  assert.throws(() => validatePageMessage('a'.repeat(161)), {
    code: 'invalid-page-message'
  });
});

test('resetting a page slug invalidates the old document and stores the new slug', async () => {
  const now = Date.now();
  const db = makeMemoryDb({
    'balikan_profiles/owner': {
      status: 'active',
      name: 'Nina Putri',
      pageSlug: 'a'.repeat(32),
      expiresAt: now + 100000
    },
    [`balikan_pages/${'a'.repeat(32)}`]: {
      uid: 'owner',
      displayName: 'Nina',
      message: 'Masih terbuka',
      active: false
    }
  });
  const result = await resetPageSlug('owner', db, () => 'b'.repeat(32));

  assert.ok(result.page, JSON.stringify(result));
  assert.equal(result.page.slug, 'b'.repeat(32));
  assert.equal(db.getDocument('balikan_profiles/owner').pageSlug, 'b'.repeat(32));
  assert.equal(db.getDocument(`balikan_pages/${'a'.repeat(32)}`), undefined);
  assert.equal(db.getDocument(`balikan_pages/${'b'.repeat(32)}`).message, 'Masih terbuka');
  assert.equal(db.getDocument(`balikan_pages/${'b'.repeat(32)}`).active, false);
});

test('withdrawing a profile deletes its public page and slug', async () => {
  const slug = 'c'.repeat(32);
  const db = makeMemoryDb({
    'balikan_profiles/owner': {
      status: 'active',
      ownHash: 'own-hash',
      pageSlug: slug
    },
    'balikan_limits/own-hash': { activeUid: 'owner' },
    [`balikan_pages/${slug}`]: {
      uid: 'owner',
      displayName: 'Nina',
      message: '',
      active: true
    }
  });

  assert.equal(await removeProfile('owner', '', db), true);
  assert.equal(db.getDocument('balikan_profiles/owner'), undefined);
  assert.equal(db.getDocument(`balikan_pages/${slug}`), undefined);
});

test('normalizes Indonesian WhatsApp number formats to the same value', () => {
  const expected = '6281234567890';
  assert.equal(normalizePhone('0812 3456 7890'), expected);
  assert.equal(normalizePhone('+62 812-3456-7890'), expected);
  assert.equal(normalizePhone('6281234567890'), expected);
});

test('rejects invalid WhatsApp numbers', () => {
  assert.throws(() => normalizePhone('nama mantan'), { code: 'invalid-phone' });
  assert.throws(() => normalizePhone('0812'), { code: 'invalid-phone' });
});

test('normalizes both registration numbers and rejects the same number', () => {
  assert.deepEqual(normalizeRegistrationPhones('0812 3456 7890', '+62 813-4567-8901'), {
    ownPhone: '6281234567890',
    targetPhone: '6281345678901'
  });
  assert.throws(() => normalizeRegistrationPhones('08 1234 567890', '6281234567890'), {
    code: 'same-phone'
  });
});

test('creates notification state only for the profile that was waiting', () => {
  assert.deepEqual(createWaitingNotificationState('waiting-a', 123), {
    'waiting-a': { status: 'pending', updatedAt: 123 }
  });
});

test('sends one privacy-safe email only to the waiting participant', async () => {
  const legacyState = {
    'trigger-b': { status: 'pending', updatedAt: 1 },
    'waiting-a': { status: 'pending', updatedAt: 1 }
  };
  const matchData = makeMatch(legacyState);
  const { db, matchRef, getMatch } = makeMatchHarness(matchData);
  const deliveries = [];

  await sendMatchNotifications(db, matchRef, {
    emailSender: async (email) => {
      deliveries.push(email);
      return { provider: 'test' };
    }
  });

  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].to, 'a@example.test');
  assert.equal(deliveries[0].subject, 'Ada pembaruan di akun Gamon Space kamu');
  const message = `${deliveries[0].subject}\n${deliveries[0].text}\n${deliveries[0].html}`;
  for (const privateValue of [
    'b@example.test',
    'a@example.test',
    'Trigger B',
    '6281111111111',
    '6282222222222'
  ]) {
    assert.equal(message.includes(privateValue), false);
  }
  assert.match(deliveries[0].text, /Halo Waiting A/);
  assert.match(message, /https:\/\/gamonspace\.my\.id\/user\/balikan\/dashboard\.html/);
  assert.match(message, /Email ini dikirim karena kamu mendaftarkan ajuan Balikan Mantan/i);
  assert.doesNotMatch(message, /nomor WhatsApp tidak diverifikasi|<button|style=/i);
  const htmlText = deliveries[0].html
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  assert.equal(htmlText, deliveries[0].text.replace(/\s+/g, ' ').trim());
  assert.equal(getMatch().notificationState['waiting-a'].status, 'sent');
});

test('does not send duplicate emails when dashboards load repeatedly', async () => {
  const { db, matchRef } = makeMatchHarness(makeMatch());
  const deliveries = [];
  const emailSender = async (email) => {
    deliveries.push(email);
    await new Promise((resolve) => setTimeout(resolve, 10));
    return { provider: 'test' };
  };

  await Promise.all([
    sendMatchNotifications(db, matchRef, { emailSender }),
    sendMatchNotifications(db, matchRef, { emailSender })
  ]);
  await sendMatchNotifications(db, matchRef, { emailSender });

  assert.equal(deliveries.length, 1);
});

test('keeps a match active after email failure and retries it on a later dashboard load', async () => {
  const { db, matchRef, getMatch } = makeMatchHarness(makeMatch());
  const logs = [];
  const originalConsoleError = console.error;
  console.error = (...args) => logs.push(args);
  let attempts = 0;
  const emailSender = async () => {
    attempts += 1;
    if (attempts === 1) {
      throw Object.assign(new Error('SMTP failed for b@example.test and 6281234567890'), {
        code: 'mail-send-failed'
      });
    }
    return { provider: 'test' };
  };

  try {
    await sendMatchNotifications(db, matchRef, { emailSender });
    assert.equal(getMatch().status, 'matched');
    assert.equal(getMatch().notificationState['waiting-a'].status, 'failed');
    assert.equal(getMatch().notificationState['waiting-a'].failureCode, 'mail-send-failed');
    assert.match(JSON.stringify(logs), /mail-send-failed/);
    assert.match(JSON.stringify(logs), /SMTP failed/);
    assert.doesNotMatch(JSON.stringify(logs), /b@example\.test|6281234567890/);

    await sendMatchNotifications(db, matchRef, { emailSender });
    assert.equal(attempts, 2);
    assert.equal(getMatch().status, 'matched');
    assert.equal(getMatch().notificationState['waiting-a'].status, 'sent');
  } finally {
    console.error = originalConsoleError;
  }
});
