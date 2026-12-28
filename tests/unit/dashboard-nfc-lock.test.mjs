import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCardCodeFromUrl,
  normalizeUidHex,
  signDashboardUnlock,
  verifyDashboardUnlock,
} from '../../src/lib/security/tap-gate.ts';

test('normalizeUidHex strips colons, spaces, and dashes and uppercases hex UID', () => {
  assert.equal(normalizeUidHex('53:67:47:f6:53:00:01'), '536747F6530001');
  assert.equal(normalizeUidHex(' 04-aa bb-cc '), '04AABBCC');
  assert.equal(normalizeUidHex(null), '');
});

test('extractCardCodeFromUrl extracts assigned /t/<code> codes and ignores /t/tap', () => {
  assert.equal(extractCardCodeFromUrl('https://velox-connect.vercel.app/t/AB12-CD34'), 'AB12CD34');
  assert.equal(extractCardCodeFromUrl('https://velox-connect.vercel.app/t/vlx9988?dest=dashboard'), 'VLX9988');
  assert.equal(extractCardCodeFromUrl('https://velox-connect.vercel.app/t/tap?uid=04AABBCCDD1122&ctr=1&cmac=0011223344556677'), null);
  assert.equal(extractCardCodeFromUrl('https://velox-connect.vercel.app/c/gorobo'), null);
});

test('signDashboardUnlock & verifyDashboardUnlock bind strictly to tenant, user, secret, and expiry', () => {
  const now = 1_700_000_000;
  const token = signDashboardUnlock({
    tenantId: 'tenant-a',
    userId: 'user-a',
    method: 'web_nfc_uid',
    ttlMinutes: 15,
    secret: 'master-secret-test',
    nowUnix: now,
  });

  const ok = verifyDashboardUnlock({
    token,
    expectedTenantId: 'tenant-a',
    expectedUserId: 'user-a',
    secret: 'master-secret-test',
    nowUnix: now + 60,
  });
  assert.ok(ok);
  assert.equal(ok.method, 'web_nfc_uid');

  // Wrong tenant rejected
  assert.equal(verifyDashboardUnlock({ token, expectedTenantId: 'tenant-b', expectedUserId: 'user-a', secret: 'master-secret-test', nowUnix: now + 60 }), null);
  // Wrong user rejected
  assert.equal(verifyDashboardUnlock({ token, expectedTenantId: 'tenant-a', expectedUserId: 'user-b', secret: 'master-secret-test', nowUnix: now + 60 }), null);
  // Wrong secret rejected
  assert.equal(verifyDashboardUnlock({ token, expectedTenantId: 'tenant-a', expectedUserId: 'user-a', secret: 'bad-secret', nowUnix: now + 60 }), null);
  // Expired token rejected
  assert.equal(verifyDashboardUnlock({ token, expectedTenantId: 'tenant-a', expectedUserId: 'user-a', secret: 'master-secret-test', nowUnix: now + 15 * 60 + 1 }), null);
});
