import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { parseVCards } from '../../src/lib/contacts/vcard-parser.ts';
import { buildOndcCatalogPayload } from '../../src/lib/india/ondc.ts';
import { verifyMetaSignature, verifyRazorpaySignature, verifyStripeSignature } from '../../src/lib/integrations/signatures.ts';
import { evaluateSmartRules } from '../../src/lib/profiles/templates.ts';

test('parseVCards parses folded RFC 6350 contact cards cleanly', () => {
  const vcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Aarav Mehta',
    'ORG:Apex Robotics;R&D',
    'TITLE:Founder',
    'TEL;TYPE=CELL:+91 98765 43210',
    'EMAIL:aarav@apexrobotics.in',
    'URL:https://apexrobotics.in',
    'NOTE:Met at Chennai',
    ' Expo 2026',
    'END:VCARD',
  ].join('\r\n');

  const cards = parseVCards(vcf);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].full_name, 'Aarav Mehta');
  assert.equal(cards[0].company, 'Apex Robotics');
  assert.equal(cards[0].role, 'Founder');
  assert.equal(cards[0].phone, '+919876543210');
  assert.equal(cards[0].email, 'aarav@apexrobotics.in');
  assert.equal(cards[0].notes, 'Met at ChennaiExpo 2026');
});

test('evaluateSmartRules evaluates IST daytime and overnight windows', () => {
  const rules = [
    { id: '1', label: 'Office Hours', banner_message: 'Open now', start_hour: 9, end_hour: 18, weekdays: [1, 2, 3, 4, 5], active: true },
    { id: '2', label: 'After Hours', banner_message: 'Leave a WhatsApp', start_hour: 18, end_hour: 9, active: true },
  ];
  // 2026-12-28T05:00:00Z = Monday 10:30 IST
  assert.equal(evaluateSmartRules(rules, new Date('2026-12-28T05:00:00Z'))?.id, '1');
  // 2026-12-28T14:00:00Z = Monday 19:30 IST
  assert.equal(evaluateSmartRules(rules, new Date('2026-12-28T14:00:00Z'))?.id, '2');
  // 2026-12-27T05:00:00Z = Sunday 10:30 IST (falls through rule 1 & outside rule 2)
  assert.equal(evaluateSmartRules(rules, new Date('2026-12-27T05:00:00Z')), null);
});

test('buildOndcCatalogPayload produces Beckn 1.2 on_search structure', () => {
  const payload = buildOndcCatalogPayload(
    { tenantId: '12345678-abcd-efgh-ijkl-1234567890ab', businessName: 'Velox Store', subscriberId: 'velox.in' },
    [{ id: 'p1', sku: 'NFC-GOLD', name: 'Metal NFC Card', price: 1499, stock_qty: 25, hsn_code: '852352' }]
  );
  assert.equal(payload.context.core_version, '1.2.0');
  assert.equal(payload.context.action, 'on_search');
  const item = payload.message.catalog['bpp/providers'][0].items[0];
  assert.equal(item.id, 'NFC-GOLD');
  assert.equal(item.price.value, '1499.00');
  assert.equal(item.quantity.available.count, '25');
  assert.equal(item.tags[0].list[0].value, '852352');
});

test('webhook HMAC verifiers validate authentic signatures and reject tampering', () => {
  const body = JSON.stringify({ event: 'payment.captured' });
  const secret = 'test_secret_123';

  const rzpSig = createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyRazorpaySignature(body, rzpSig, secret), true);
  assert.equal(verifyRazorpaySignature(body + 'x', rzpSig, secret), false);

  const metaSig = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
  assert.equal(verifyMetaSignature(body, metaSig, secret), true);
  assert.equal(verifyMetaSignature(body, 'sha256=deadbeef', secret), false);

  const ts = 1700000000;
  const stripeSig = `t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}`;
  assert.equal(verifyStripeSignature(body, stripeSig, secret, 300, ts * 1000 + 60_000), true);
  assert.equal(verifyStripeSignature(body, stripeSig, secret, 300, ts * 1000 + 600_000), false);
});
