import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkErasureChallengeUsable,
  executeVisitorErasureAcrossStores,
  generateErasureChallengeSecrets,
  hashErasureToken,
  normalizePhoneLast10,
  verifyErasureOtp,
} from '../../src/lib/security/visitor-erasure.ts';
import {
  assertValidWindowMs,
  consumeRateLimit,
  createMemoryRateLimitStore,
} from '../../src/lib/security/rate-limit-core.ts';
import { fetchTenantConnectionsForHub } from '../../src/lib/networking/hub-queries.ts';
import { validateMetaWebhookRequest } from '../../src/lib/integrations/signatures.ts';

// ---------------------------------------------------------------------------
// 1. visitor-delete ownership verification + dedicated tenant database coverage
// ---------------------------------------------------------------------------

test('visitor-delete OTP and emailed link secrets hash safely and reject tampering/expiry/replay', () => {
  const now = 1_700_000_000_000;
  const secrets = generateErasureChallengeSecrets(now);

  assert.match(secrets.otp, /^\d{6}$/);
  assert.notEqual(secrets.otpHash, secrets.otp);
  assert.notEqual(secrets.tokenHash, secrets.token);
  assert.equal(verifyErasureOtp(secrets.otp, secrets.otpHash), true);
  assert.equal(verifyErasureOtp('000000' === secrets.otp ? '111111' : '000000', secrets.otpHash), false);
  assert.equal(verifyErasureOtp('12345', secrets.otpHash), false);
  assert.equal(hashErasureToken(secrets.token), secrets.tokenHash);
  assert.equal(hashErasureToken('wrong-token'), secrets.tokenHash ? hashErasureToken('wrong-token') : '');
  assert.notEqual(hashErasureToken('wrong-token'), secrets.tokenHash);

  assert.equal(normalizePhoneLast10('+91 98765-43210'), '9876543210');
  assert.equal(normalizePhoneLast10('12345'), null);

  // Fresh challenge is usable
  assert.deepEqual(
    checkErasureChallengeUsable(
      { expiresAt: secrets.expiresAtIso, verifiedAt: null, attempts: 0, maxAttempts: 5 },
      now + 1000
    ),
    { ok: true }
  );

  // Already-used (replay) rejected
  const used = checkErasureChallengeUsable(
    { expiresAt: secrets.expiresAtIso, verifiedAt: new Date(now).toISOString(), attempts: 1, maxAttempts: 5 },
    now + 1000
  );
  assert.equal(used.ok, false);
  assert.equal(used.status, 410);

  // Expired rejected
  const expired = checkErasureChallengeUsable(
    { expiresAt: secrets.expiresAtIso, verifiedAt: null, attempts: 0, maxAttempts: 5 },
    now + 16 * 60_000
  );
  assert.equal(expired.ok, false);
  assert.equal(expired.status, 410);

  // Too many attempts rejected
  const locked = checkErasureChallengeUsable(
    { expiresAt: secrets.expiresAtIso, verifiedAt: null, attempts: 5, maxAttempts: 5 },
    now + 1000
  );
  assert.equal(locked.ok, false);
  assert.equal(locked.status, 429);
});

test('visitor-delete erasure covers shared DB and all dedicated tenant DBs without aborting on one failure', async () => {
  const calls = [];
  const sharedStore = {
    async eraseByEmail(email) {
      calls.push(['shared-email', email]);
      return { removedConsents: 2, anonymizedLeads: 1 };
    },
    async eraseByPhoneLast10(last10) {
      calls.push(['shared-phone', last10]);
      return { removedConsents: 1, anonymizedLeads: 0 };
    },
  };
  const dedicatedTargets = [
    {
      tenantId: 'tenant-ded-1',
      async eraseByEmail(email) {
        calls.push(['ded-1', email]);
        return 3;
      },
      async eraseByPhoneLast10(last10) {
        calls.push(['ded-1-phone', last10]);
        return 1;
      },
    },
    {
      tenantId: 'tenant-ded-fail',
      async eraseByEmail() {
        calls.push(['ded-fail']);
        throw new Error('Dedicated DB timeout');
      },
      async eraseByPhoneLast10() {
        throw new Error('Dedicated DB timeout');
      },
    },
    {
      tenantId: 'tenant-ded-2',
      async eraseByEmail(email) {
        calls.push(['ded-2', email]);
        return 2;
      },
      async eraseByPhoneLast10(last10) {
        calls.push(['ded-2-phone', last10]);
        return 4;
      },
    },
  ];

  const emailResult = await executeVisitorErasureAcrossStores({
    targetKind: 'email',
    targetValue: 'visitor@example.com',
    sharedStore,
    dedicatedTargets,
  });

  assert.equal(emailResult.removedConsents, 2);
  assert.equal(emailResult.anonymizedLeads, 6); // 1 shared + 3 ded-1 + 2 ded-2
  assert.equal(emailResult.dedicatedDatabasesChecked, 3);
  assert.equal(emailResult.dedicatedDatabasesFailed, 1);
  assert.deepEqual(emailResult.failedTenantIds, ['tenant-ded-fail']);
  assert.deepEqual(calls.map((c) => c[0]), ['shared-email', 'ded-1', 'ded-fail', 'ded-2']);
});

// ---------------------------------------------------------------------------
// 2. enforceRateLimit millisecond windows + shared store behavior
// ---------------------------------------------------------------------------

test('rate-limit rejects sub-second accidental windows and shares counters across callers', async () => {
  assert.throws(() => assertValidWindowMs(60), /milliseconds/i);
  assert.throws(() => assertValidWindowMs(0), /milliseconds/i);
  assert.equal(assertValidWindowMs(60_000), 60_000);

  let fakeNow = 1_700_000_000_000;
  const sharedStore = createMemoryRateLimitStore({ now: () => fakeNow });

  // Simulated serverless instance A consumes 2 hits in a 60_000ms window
  assert.equal((await consumeRateLimit({ store: sharedStore, bucket: 'vote:abc', ip: '1.2.3.4', limit: 2, windowMs: 60_000 })).allowed, true);
  fakeNow += 5_000;
  // Simulated serverless instance B shares the same store and still sees hit #1
  assert.equal((await consumeRateLimit({ store: sharedStore, bucket: 'vote:abc', ip: '1.2.3.4', limit: 2, windowMs: 60_000 })).allowed, true);
  fakeNow += 10_000;
  // 3rd hit inside 60_000ms is blocked (would have wrongly passed under old 60ms bug)
  const blocked = await consumeRateLimit({ store: sharedStore, bucket: 'vote:abc', ip: '1.2.3.4', limit: 2, windowMs: 60_000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 40);

  // After full 60_000ms window elapses, requests are allowed again
  fakeNow += 50_000;
  assert.equal((await consumeRateLimit({ store: sharedStore, bucket: 'vote:abc', ip: '1.2.3.4', limit: 2, windowMs: 60_000 })).allowed, true);
});

test('no enforceRateLimit call in src/ passes a sub-second window like 60', () => {
  const srcRoot = path.resolve(import.meta.dirname, '../../src');
  const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
    });

  const calls = [];
  for (const file of walk(srcRoot)) {
    const content = fs.readFileSync(file, 'utf8');
    const re = /enforceRateLimit\([^,]+,\s*[^,]+,\s*([^)]+)\)/g;
    let m;
    while ((m = re.exec(content)) !== null) {
      calls.push({ file: path.relative(srcRoot, file), windowExpr: m[1].trim() });
    }
  }

  assert.ok(calls.length >= 20, `Expected >= 20 enforceRateLimit calls, found ${calls.length}`);
  for (const call of calls) {
    assert.notEqual(call.windowExpr, '60', `Found 60ms bug in ${call.file}`);
    assert.match(call.windowExpr, /60_000|windowMs/, `Unexpected window expression "${call.windowExpr}" in ${call.file}`);
  }
});

// ---------------------------------------------------------------------------
// 3. loadNetworkingHubData filters connections by current tenant
// ---------------------------------------------------------------------------

test('fetchTenantConnectionsForHub strictly filters connections by tenant_id', async () => {
  const recorded = [];
  const fakeClient = {
    from(table) {
      recorded.push(['from', table]);
      return {
        select(cols) {
          recorded.push(['select', cols]);
          return {
            eq(col, val) {
              recorded.push(['eq', col, val]);
              return {
                async limit(n) {
                  recorded.push(['limit', n]);
                  return { data: [{ customer_email: 'a@tenant.test', customer_phone: '+919999900001' }] };
                },
              };
            },
          };
        },
      };
    },
  };

  await fetchTenantConnectionsForHub(fakeClient, 'tenant-alpha-123');
  assert.deepEqual(recorded, [
    ['from', 'connections'],
    ['select', 'customer_phone, customer_email'],
    ['eq', 'tenant_id', 'tenant-alpha-123'],
    ['limit', 100],
  ]);

  await assert.rejects(() => fetchTenantConnectionsForHub(fakeClient, ''), /tenantId is required/);

  // Confirm features50.ts delegates to fetchTenantConnectionsForHub
  const features50Src = fs.readFileSync(
    path.resolve(import.meta.dirname, '../../src/lib/platform/features50.ts'),
    'utf8'
  );
  assert.match(features50Src, /fetchTenantConnectionsForHub\(/);
  assert.doesNotMatch(features50Src, /admin\.from\('connections'\)\.select\('customer_phone, customer_email'\)\.limit/);
});

// ---------------------------------------------------------------------------
// 4. WhatsApp webhook rejects missing META_APP_SECRET or invalid signature
// ---------------------------------------------------------------------------

test('validateMetaWebhookRequest fails closed when META_APP_SECRET is missing or signature is invalid', () => {
  const rawBody = JSON.stringify({ entry: [] });
  const secret = 'test-meta-app-secret';
  const validSig = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');

  // Missing secret -> 503
  assert.deepEqual(
    validateMetaWebhookRequest({ rawBody, signatureHeader: validSig, appSecret: undefined }),
    { ok: false, status: 503, error: 'META_APP_SECRET not configured.' }
  );
  assert.deepEqual(
    validateMetaWebhookRequest({ rawBody, signatureHeader: null, appSecret: '   ' }),
    { ok: false, status: 503, error: 'META_APP_SECRET not configured.' }
  );

  // Present secret, missing or wrong signature -> 401
  assert.deepEqual(
    validateMetaWebhookRequest({ rawBody, signatureHeader: null, appSecret: secret }),
    { ok: false, status: 401, error: 'Invalid Meta signature.' }
  );
  assert.deepEqual(
    validateMetaWebhookRequest({ rawBody, signatureHeader: 'sha256=deadbeef', appSecret: secret }),
    { ok: false, status: 401, error: 'Invalid Meta signature.' }
  );
  assert.deepEqual(
    validateMetaWebhookRequest({ rawBody: rawBody + ' ', signatureHeader: validSig, appSecret: secret }),
    { ok: false, status: 401, error: 'Invalid Meta signature.' }
  );

  // Present secret + valid HMAC -> ok
  assert.deepEqual(
    validateMetaWebhookRequest({ rawBody, signatureHeader: validSig, appSecret: secret }),
    { ok: true }
  );
});
