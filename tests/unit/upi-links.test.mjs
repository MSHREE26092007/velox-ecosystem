import assert from 'node:assert/strict';
import test from 'node:test';
import { buildUpiAppLinks, buildUpiDeepLink } from '../../src/lib/upi-links.ts';

test('buildUpiDeepLink uses %20 instead of + and includes amount and note when provided', () => {
  const uri = buildUpiDeepLink({
    upiId: 'merchant@paytm',
    payeeName: 'Velox Connect',
    amount: 250,
    note: 'NFC Card Order',
  });

  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(!uri.includes('+'), `expected %20 encoding without +, got: ${uri}`);
  assert.match(uri, /pa=merchant%40paytm/);
  assert.match(uri, /pn=Velox%20Connect/);
  assert.match(uri, /cu=INR/);
  assert.match(uri, /am=250\.00/);
  assert.match(uri, /tn=NFC%20Card%20Order/);
});

test('buildUpiAppLinks generates generic, GPay, PhonePe, and Paytm deep links with identical payload', () => {
  const links = buildUpiAppLinks({
    upiId: 'shop@okaxis',
    payeeName: 'Shree Groups',
  });

  assert.ok(links.upi.startsWith('upi://pay?'));
  assert.ok(links.gpay.startsWith('tez://upi/pay?'));
  assert.ok(links.phonepe.startsWith('phonepe://pay?'));
  assert.ok(links.paytm.startsWith('paytmmp://pay?'));
  for (const url of Object.values(links)) {
    assert.ok(!url.includes('+'));
    assert.match(url, /pa=shop%40okaxis/);
    assert.match(url, /pn=Shree%20Groups/);
    assert.doesNotMatch(url, /am=/);
  }
});
