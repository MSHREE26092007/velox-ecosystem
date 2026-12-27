import assert from 'node:assert/strict';
import test from 'node:test';
import {
  constantTimeMatch,
  deriveNtagWritePassword,
  generateNtag424AesKeyHex,
  signTapPass,
  verifyTapPass,
} from '../../src/lib/security/tap-gate.ts';

const SECRET = 'test-master-secret-32-bytes-velox!';

test('signTapPass and verifyTapPass enforce signature, slug binding, and expiry', () => {
  const now = 1_800_000_000;
  const token = signTapPass({
    slug: 'gorobo',
    method: 'ntag424_cmac',
    ttlMinutes: 15,
    secret: SECRET,
    nowUnix: now,
  });

  // Valid for matching slug before expiry
  const ok = verifyTapPass({ token, expectedSlug: 'gorobo', secret: SECRET, nowUnix: now + 60 });
  assert.ok(ok);
  assert.equal(ok.slug, 'gorobo');
  assert.equal(ok.method, 'ntag424_cmac');

  // Fails for a different card slug (prevents opening Bob's card with Alice's tap cookie)
  assert.equal(verifyTapPass({ token, expectedSlug: 'velox-connect', secret: SECRET, nowUnix: now + 60 }), null);

  // Fails after expiry
  assert.equal(verifyTapPass({ token, expectedSlug: 'gorobo', secret: SECRET, nowUnix: now + 901 }), null);

  // Fails with wrong secret or tampered payload
  assert.equal(verifyTapPass({ token, expectedSlug: 'gorobo', secret: 'wrong', nowUnix: now + 60 }), null);
  assert.equal(verifyTapPass({ token: `${token}x`, expectedSlug: 'gorobo', secret: SECRET, nowUnix: now + 60 }), null);
});

test('deriveNtagWritePassword produces deterministic 4-byte PWD + 2-byte PACK per chip UID', () => {
  const a1 = deriveNtagWritePassword({ masterSecret: SECRET, uidHex: '04:aa:bb:cc:dd:11:22' });
  const a2 = deriveNtagWritePassword({ masterSecret: SECRET, uidHex: '04AABBCCDD1122' });
  const b = deriveNtagWritePassword({ masterSecret: SECRET, uidHex: '04AABBCCDD1123' });

  assert.equal(a1.pwdHex, a2.pwdHex);
  assert.equal(a1.packHex, a2.packHex);
  assert.match(a1.pwdHex, /^[0-9A-F]{8}$/);
  assert.match(a1.packHex, /^[0-9A-F]{4}$/);
  assert.notEqual(a1.pwdHex, b.pwdHex);
  assert.throws(() => deriveNtagWritePassword({ masterSecret: SECRET, uidHex: 'ZZ' }));
});

test('generateNtag424AesKeyHex produces 32 uppercase hex chars (128 bits)', () => {
  const k1 = generateNtag424AesKeyHex();
  const k2 = generateNtag424AesKeyHex();
  assert.match(k1, /^[0-9A-F]{32}$/);
  assert.notEqual(k1, k2);
  assert.equal(constantTimeMatch('abc', 'abc'), true);
  assert.equal(constantTimeMatch('abc', 'abd'), false);
  assert.equal(constantTimeMatch('abc', 'abcd'), false);
});
