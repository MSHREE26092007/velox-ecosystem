import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ID_DOC_TYPES,
  isAccessRequestViewable,
  maskIdNumber,
  VOICE_LANGUAGES,
} from '../../src/lib/security/id-vault.ts';

test('maskIdNumber hides sensitive Aadhaar/PAN/Passport characters safely', () => {
  assert.equal(maskIdNumber('1234 5678 9012'), 'XXXX XXXX 9012');
  assert.equal(maskIdNumber('ABCDE1234F'), '••••••234F');
  assert.equal(maskIdNumber('A1234567'), '••••4567');
  assert.equal(maskIdNumber('12'), '****');
  assert.equal(maskIdNumber('12345'), '***45');
});

test('isAccessRequestViewable enforces pending, denied, revoked, expiry, and view limit', () => {
  const now = Date.UTC(2026, 11, 27, 7, 0, 0);
  const future = new Date(now + 60_000).toISOString();
  const past = new Date(now - 60_000).toISOString();

  assert.deepEqual(
    isAccessRequestViewable({ status: 'pending', expires_at: null, view_count: 0, max_views: 3 }, now),
    { viewable: false, reason: 'pending' },
  );
  assert.deepEqual(
    isAccessRequestViewable({ status: 'denied', expires_at: future, view_count: 0, max_views: 3 }, now),
    { viewable: false, reason: 'denied' },
  );
  assert.deepEqual(
    isAccessRequestViewable({ status: 'revoked', expires_at: future, view_count: 0, max_views: 3 }, now),
    { viewable: false, reason: 'revoked' },
  );
  assert.deepEqual(
    isAccessRequestViewable({ status: 'approved', expires_at: past, view_count: 0, max_views: 3 }, now),
    { viewable: false, reason: 'expired' },
  );
  assert.deepEqual(
    isAccessRequestViewable({ status: 'approved', expires_at: future, view_count: 3, max_views: 3 }, now),
    { viewable: false, reason: 'limit' },
  );
  assert.deepEqual(
    isAccessRequestViewable({ status: 'approved', expires_at: future, view_count: 1, max_views: 3 }, now),
    { viewable: true, reason: 'ok' },
  );
});

test('ID_DOC_TYPES and VOICE_LANGUAGES include Indian government IDs and regional languages', () => {
  assert.ok(ID_DOC_TYPES.includes('aadhaar'));
  assert.ok(ID_DOC_TYPES.includes('pan'));
  assert.ok(ID_DOC_TYPES.includes('driving_license'));
  assert.ok(ID_DOC_TYPES.includes('passport'));
  assert.ok(VOICE_LANGUAGES.some((l) => l.code === 'en-IN'));
  assert.ok(VOICE_LANGUAGES.some((l) => l.code === 'ta-IN'));
  assert.ok(VOICE_LANGUAGES.some((l) => l.code === 'hi-IN'));
});
