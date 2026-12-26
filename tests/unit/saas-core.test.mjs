import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGstDocument, isValidGstin, isValidUdyam } from '../../src/lib/billing/gst.ts';
import { computeCompatibilityScore, computeRelationshipScore } from '../../src/lib/networking/matching.ts';
import { applyPrivacyFlags, DEFAULT_PRIVACY_FLAGS, evaluateSmartLinkAccess } from '../../src/lib/security/smart-links.ts';

test('isValidGstin and isValidUdyam validate Indian business identifiers', () => {
  assert.equal(isValidGstin('33AABCU9603R1ZM'), true);
  assert.equal(isValidGstin('33aabcu9603r1zm'), true);
  assert.equal(isValidGstin('INVALID123'), false);
  assert.equal(isValidUdyam('UDYAM-TN-02-0012345'), true);
  assert.equal(isValidUdyam('UDYAM-TN-02-123'), false);
});

test('computeGstDocument calculates intra-state CGST+SGST and inter-state IGST accurately', () => {
  const intra = computeGstDocument({
    interState: false,
    items: [{ name: 'NFC Card', quantity: 10, unit_price: 500, discount_pct: 10, gst_rate: 18 }],
  });
  assert.equal(intra.subtotal, 5000);
  assert.equal(intra.discount_total, 500);
  assert.equal(intra.taxable_total, 4500);
  assert.equal(intra.cgst_total, 405);
  assert.equal(intra.sgst_total, 405);
  assert.equal(intra.igst_total, 0);
  assert.equal(intra.grand_total, 5310);

  const inter = computeGstDocument({
    interState: true,
    items: [{ name: 'NFC Card', quantity: 10, unit_price: 500, discount_pct: 10, gst_rate: 18 }],
  });
  assert.equal(inter.cgst_total, 0);
  assert.equal(inter.sgst_total, 0);
  assert.equal(inter.igst_total, 810);
  assert.equal(inter.grand_total, 5310);
});

test('computeCompatibilityScore and computeRelationshipScore return bounded deterministic scores', () => {
  const match = computeCompatibilityScore(
    { industry: 'SaaS', city: 'Chennai', tags: ['nfc', 'b2b'] },
    { industry: 'SaaS', city: 'Chennai', tags: ['b2b', 'retail'] },
    2
  );
  assert.ok(match.score >= 85 && match.score <= 100);
  assert.ok(match.reasons.length >= 3);

  const hotLead = computeRelationshipScore({ stage: 'proposal', activityCount: 4, daysSinceLastTouch: 2, dealValue: 60000 });
  const coldLead = computeRelationshipScore({ stage: 'contacted', activityCount: 0, daysSinceLastTouch: 45, dealValue: 0 });
  assert.ok(hotLead > coldLead);
  assert.ok(hotLead <= 100 && coldLead >= 0);
});

test('evaluateSmartLinkAccess handles revocation, expiration, and view limits', () => {
  const now = new Date('2026-12-26T10:00:00Z');
  assert.equal(evaluateSmartLinkAccess({ revokedAt: '2026-12-25T00:00:00Z', viewCount: 0, now }), 'revoked');
  assert.equal(evaluateSmartLinkAccess({ expiresAt: '2026-12-25T00:00:00Z', viewCount: 0, now }), 'expired');
  assert.equal(evaluateSmartLinkAccess({ maxViews: 3, viewCount: 3, now }), 'limit_reached');
  assert.equal(evaluateSmartLinkAccess({ expiresAt: '2026-12-27T00:00:00Z', maxViews: 5, viewCount: 2, now }), 'active');
});

test('applyPrivacyFlags redacts hidden profile fields on the server', () => {
  const redacted = applyPrivacyFlags(
    {
      phone: '+91 9876543210',
      email: 'a@b.com',
      whatsapp_number: '+91 9876543210',
      upi_id: 'a@okaxis',
      location: 'Chennai',
      catalog_pdf_url: 'https://example.com/c.pdf',
      links: [{ label: 'X', url: 'https://x.com' }],
      products: [{ id: '1' }],
    },
    { ...DEFAULT_PRIVACY_FLAGS, show_phone: false, show_upi: false, show_catalog: false }
  );
  assert.equal(redacted.phone, null);
  assert.equal(redacted.upi_id, null);
  assert.equal(redacted.catalog_pdf_url, null);
  assert.deepEqual(redacted.products, []);
  assert.equal(redacted.email, 'a@b.com');
});
