// Unit tests for card enquiries from the shop and for the shop settings. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { shopEnquirySchema } from '../../src/lib/validators/support.ts';
import { shopSettingsSchema } from '../../src/lib/validators/shop.ts';

const ask = (message, extra = {}) =>
  shopEnquirySchema.safeParse({ topic: 'other', name: 'Asha', email: 'asha@shop.example', message, order_number: 'VC-1001', ...extra });

test('a short selection with no extra details is accepted, marked as an enquiry about cards', () => {
  const { data } = ask('1 × NFC');
  assert.equal(data.message, 'Card quote request — 1 × NFC');
  assert.equal(data.topic, 'order');
  assert.equal(data.order_number, null);
});

test('an enquiry that says nothing, is too long, or gives no way to reply is explained', () => {
  const why = (result) => result.error.issues[0].message;
  assert.equal(why(ask('   ')), 'Tell us which cards you need.');
  assert.match(why(ask('x'.repeat(2000))), /under 2,000 characters/);
  assert.match(why(ask('Two cards', { email: '' })), /email address or a phone number/);
});

test('a delivery fee has whole paise, as the database stores it', () => {
  const fee = (delivery_fee) => shopSettingsSchema.safeParse({ is_open: true, upi_id: '', payee_name: '', delivery_fee, delivery_note: '' });
  for (const ok of ['0', '50', '49.99', '1.1', '9999.95']) assert.ok(fee(ok).success, `${ok} is refused`);
  assert.equal(fee('10.005').success, false);
});
