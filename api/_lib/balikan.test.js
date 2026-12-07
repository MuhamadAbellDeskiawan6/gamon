import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createWaitingNotificationState,
  normalizePhone,
  normalizeRegistrationPhones,
  sendMatchNotifications
} from './balikan.js';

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
