import assert from 'node:assert/strict';
import test from 'node:test';
import { configureNfcOrder, pickBestDiscount } from '../../src/lib/billing/discounts.ts';
import { detectCardLang, getCardLabels } from '../../src/lib/i18n/card-labels.ts';
import { detectImpersonationRisks } from '../../src/lib/security/impersonation.ts';
import { aes128Cmac, verifyNtag424SunTap } from '../../src/lib/security/ntag424.ts';
import { generateCredentialKeyPair, signCredentialPayload, verifyCredentialSignature } from '../../src/lib/security/signed-credentials.ts';

test('RFC 4493 AES-128 CMAC matches official NIST/RFC test vectors', () => {
  const key = '2b7e151628aed2a6abf7158809cf4f3c';
  // Empty message vector
  assert.equal(aes128Cmac(key, Buffer.alloc(0)).toString('hex'), 'bb1d6929e95937287fa37d129b756746');
  // 16-byte vector
  const msg16 = Buffer.from('6bc1bee22e409f96e93d7e117393172a', 'hex');
  assert.equal(aes128Cmac(key, msg16).toString('hex'), '070a16b46b4d4144f79bdd9dd04a287c');
});

test('NTAG 424 DNA SUN tap verifier accepts valid tap and blocks replay', () => {
  const key = '00112233445566778899aabbccddeeff';
  const uid = '04a1b2c3d4e5f6';
  const first = verifyNtag424SunTap({
    aesKeyHex: key,
    piccUidHex: uid,
    readCounter: 5,
    receivedCmacHex: '0000000000000000',
    lastCounter: 4,
  });
  const real = verifyNtag424SunTap({
    aesKeyHex: key,
    piccUidHex: uid,
    readCounter: 5,
    receivedCmacHex: first.expectedCmacHex,
    lastCounter: 4,
  });
  assert.equal(real.authentic, true);
  assert.equal(real.replay, false);

  const replay = verifyNtag424SunTap({
    aesKeyHex: key,
    piccUidHex: uid,
    readCounter: 5,
    receivedCmacHex: first.expectedCmacHex,
    lastCounter: 5,
  });
  assert.equal(replay.authentic, false);
  assert.equal(replay.replay, true);
});

test('Ed25519 signed credentials verify authentic payload and reject tampering', () => {
  const { publicKeyPem, privateKeyPem } = generateCredentialKeyPair();
  const payload = { id: 'cred-1', title: 'AWS Certified', issuer: 'Amazon', tenant: 'velox' };
  const sig = signCredentialPayload(payload, privateKeyPem);
  assert.equal(verifyCredentialSignature(payload, sig, publicKeyPem), true);
  assert.equal(verifyCredentialSignature({ ...payload, title: 'Forged' }, sig, publicKeyPem), false);
});

test('impersonation detector flags lookalike slugs and duplicate GSTINs', () => {
  const existing = [
    { id: 't1', slug: 'gorobo', full_name: 'Go Robo Founder', business_name: 'GoRobo Labs', phone: '+919876543210', gst_number: '33AABCU9603R1ZM' },
  ];
  const matches = detectImpersonationRisks(
    { slug: 'gorob0', business_name: 'GoRobo Lab', gst_number: '33AABCU9603R1ZM' },
    existing
  );
  assert.equal(matches.length, 1);
  assert.ok(matches[0].riskScore >= 80);
  assert.ok(matches[0].reasons.length >= 2);
});

test('smart discount engine and NFC card configurator compute accurate INR pricing', () => {
  const rules = [
    { id: '1', code: 'SMALL5', label: '5%', percent_off: 5, min_amount_inr: 500, active: true },
    { id: '2', code: 'PRO15', label: '15%', percent_off: 15, min_amount_inr: 2000, active: true },
  ];
  const best = pickBestDiscount(rules, 3000);
  assert.equal(best.rule?.code, 'PRO15');
  assert.equal(best.savingsInr, 450);
  assert.equal(best.finalAmountInr, 2550);

  const cfg = configureNfcOrder({ material: 'metal', finish: 'brushed', quantity: 10, customQrPrinted: true, expressDelivery: true });
  assert.equal(cfg.tierDiscountPct, 10);
  assert.equal(cfg.unitPrice, 1729);
  assert.ok(cfg.totalInr > cfg.taxable);
});

test('language detector maps Accept-Language header to Indian languages', () => {
  assert.equal(detectCardLang('ta-IN,ta;q=0.9,en;q=0.8'), 'ta');
  assert.equal(detectCardLang('hi-IN,en;q=0.5'), 'hi');
  assert.equal(detectCardLang('fr-FR,es;q=0.8'), 'en');
  assert.equal(getCardLabels('ta').call, 'அழைக்க');
});
