import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import {
  coseKeyToSpkiPem,
  decodeCbor,
  generateChallenge,
  parseAndCheckClientData,
  resolveRpId,
  signBioPassToken,
  toBase64Url,
  verifyAssertion,
  verifyBioPassToken,
} from '../../src/lib/security/webauthn.ts';
import { buildCBitmapHeader, EINK_SPECS, packEinkPlanes } from '../../src/lib/hardware/eink.ts';
import { parseBusinessCardText } from '../../src/lib/contacts/card-ocr-parser.ts';

test('webauthn: resolveRpId parses origin and defaults safely', () => {
  assert.deepEqual(resolveRpId('https://velox-connect.vercel.app/login'), {
    rpId: 'velox-connect.vercel.app',
    expectedOrigin: 'https://velox-connect.vercel.app',
  });
  assert.equal(resolveRpId(null).rpId, 'velox-connect.vercel.app');
});

test('webauthn: CBOR decode + clientData + ES256 assertion verification + bio pass HMAC token', () => {
  // Simple CBOR map { 1: 2, 3: -7 } -> 0xa2 0x01 0x02 0x03 0x26
  const sample = Buffer.from([0xa2, 0x01, 0x02, 0x03, 0x26]);
  const decoded = decodeCbor(sample).value;
  assert.ok(decoded instanceof Map);
  assert.equal(decoded.get(1), 2);
  assert.equal(decoded.get(3), -7);

  // Real EC P-256 keypair roundtrip through COSE -> SPKI -> assertion verify
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const coseMap = new Map([
    [1, 2],
    [3, -7],
    [-2, Buffer.from(jwk.x, 'base64url')],
    [-3, Buffer.from(jwk.y, 'base64url')],
  ]);
  const { spkiPem, algorithm } = coseKeyToSpkiPem(coseMap);
  assert.equal(algorithm, -7);

  const challenge = generateChallenge(32);
  const clientDataObj = { type: 'webauthn.get', challenge, origin: 'https://velox-connect.vercel.app' };
  const clientDataRaw = Buffer.from(JSON.stringify(clientDataObj));
  const checked = parseAndCheckClientData(toBase64Url(clientDataRaw), 'webauthn.get', challenge, 'https://velox-connect.vercel.app');
  assert.deepEqual(checked, clientDataRaw);

  const rpHash = createHash('sha256').update('velox-connect.vercel.app').digest();
  const flagsAndCounter = Buffer.from([0x05, 0x00, 0x00, 0x00, 0x02]); // UP + UV, counter=2
  const authData = Buffer.concat([rpHash, flagsAndCounter]);
  const clientHash = createHash('sha256').update(clientDataRaw).digest();
  const sig = sign('sha256', Buffer.concat([authData, clientHash]), privateKey);

  const out = verifyAssertion({
    authenticatorDataB64: toBase64Url(authData),
    clientDataRaw,
    signatureB64: toBase64Url(sig),
    publicKeySpki: spkiPem,
    algorithm,
    rpId: 'velox-connect.vercel.app',
    previousCounter: 1,
  });
  assert.equal(out.newCounter, 2);
  assert.equal(out.userVerified, true);

  // Replay counter rejected
  assert.throws(() =>
    verifyAssertion({
      authenticatorDataB64: toBase64Url(authData),
      clientDataRaw,
      signatureB64: toBase64Url(sig),
      publicKeySpki: spkiPem,
      algorithm,
      rpId: 'velox-connect.vercel.app',
      previousCounter: 2,
    }),
  );

  // Bio pass HMAC token roundtrip
  const token = signBioPassToken('user-123', 'secret-key', 60);
  assert.equal(verifyBioPassToken(token, 'user-123', 'secret-key'), true);
  assert.equal(verifyBioPassToken(token, 'other-user', 'secret-key'), false);
  assert.equal(verifyBioPassToken(token, 'user-123', 'wrong-secret'), false);
});

test('eink: packs 1-bit B/W and B/W/R bitplanes and formats C header', () => {
  assert.equal(EINK_SPECS['296x128_bwr'].threeColor, true);
  const w = 8;
  const h = 2;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Fill row 0 black, row 1 pure red
  for (let x = 0; x < w; x += 1) {
    rgba[x * 4 + 3] = 255;
    const redIdx = (w + x) * 4;
    rgba[redIdx] = 240;
    rgba[redIdx + 1] = 20;
    rgba[redIdx + 2] = 20;
    rgba[redIdx + 3] = 255;
  }
  const packed = packEinkPlanes(rgba, w, h, true);
  assert.equal(packed.bwBytes[0], 0x00); // row 0 all black
  assert.equal(packed.redBytes[1], 0x00); // row 1 all red
  const header = buildCBitmapHeader({
    symbolPrefix: 'velox_demo',
    width: w,
    height: h,
    threeColor: true,
    bwBytes: packed.bwBytes,
    redBytes: packed.redBytes,
  });
  assert.ok(header.includes('VELOX_DEMO_BW[2]'));
  assert.ok(header.includes('VELOX_DEMO_RED[2]'));
});

test('card-ocr-parser: extracts fields from plain text and vCard QR payloads', () => {
  const plain = parseBusinessCardText(
    'Ananya Iyer\nManaging Director\nIyer Textiles Pvt Ltd\n+91 98765 43210\nananya@iyertextiles.in\niyertextiles.in\n33AABCI1234F1Z5',
  );
  assert.equal(plain.fullName, 'Ananya Iyer');
  assert.equal(plain.role, 'Managing Director');
  assert.equal(plain.company, 'Iyer Textiles Pvt Ltd');
  assert.equal(plain.phone, '+91 98765 43210');
  assert.equal(plain.email, 'ananya@iyertextiles.in');
  assert.equal(plain.website, 'https://iyertextiles.in');
  assert.equal(plain.gstin, '33AABCI1234F1Z5');

  const vcard = parseBusinessCardText(
    'BEGIN:VCARD\nFN:Rahul Verma\nORG:Verma Builders\nTITLE:Founder\nTEL:+919900112233\nEMAIL:rahul@verma.in\nURL:https://verma.in\nEND:VCARD',
  );
  assert.equal(vcard.fullName, 'Rahul Verma');
  assert.equal(vcard.company, 'Verma Builders');
  assert.equal(vcard.role, 'Founder');
});
