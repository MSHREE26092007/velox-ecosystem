import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmailQrImageUrl,
  buildEmailSignatureHtml,
  buildEmailSignatureText,
  escapeHtml,
  normalizeTelHref,
  safeEmailAddress,
  safeHttpUrl,
} from '../../src/lib/email/signature.ts';

test('escapeHtml neutralizes HTML injection characters', () => {
  assert.equal(
    escapeHtml(`<script>alert("x'&")</script>`),
    '&lt;script&gt;alert(&quot;x&#39;&amp;&quot;)&lt;/script&gt;'
  );
});

test('safeHttpUrl accepts http(s) URLs and rejects unsafe schemes', () => {
  assert.equal(safeHttpUrl('https://velox-connect.vercel.app/c/gorobo'), 'https://velox-connect.vercel.app/c/gorobo');
  assert.equal(safeHttpUrl('javascript:alert(1)'), '');
  assert.equal(safeHttpUrl('data:image/png;base64,abc'), '');
  assert.equal(safeHttpUrl('not a url'), '');
});

test('normalizeTelHref strips formatting while preserving optional leading plus', () => {
  assert.equal(normalizeTelHref('+91 98765-43210'), 'tel:+919876543210');
  assert.equal(normalizeTelHref('(044) 2233 4455'), 'tel:04422334455');
  assert.equal(normalizeTelHref('abc'), '');
});

test('safeEmailAddress rejects header injection and invalid addresses', () => {
  assert.equal(safeEmailAddress('founder@velox.in'), 'founder@velox.in');
  assert.equal(safeEmailAddress('bad\r\nBcc:evil@x.com'), '');
  assert.equal(safeEmailAddress('not-an-email'), '');
});

test('buildEmailQrImageUrl points to public PNG endpoint on site origin', () => {
  assert.equal(
    buildEmailQrImageUrl('https://velox-connect.vercel.app/', 'GoRobo'),
    'https://velox-connect.vercel.app/api/qr/gorobo.png'
  );
});

test('buildEmailSignatureHtml produces email-safe table HTML with hosted PNG QR and escapes XSS', () => {
  const html = buildEmailSignatureHtml({
    fullName: 'Asha <script>alert(1)</script>',
    role: 'Founder & CEO',
    business: 'GoRobo "Labs"',
    phone: '+91 98765 43210',
    email: 'asha@gorobo.in',
    cardUrl: 'https://velox-connect.vercel.app/c/gorobo',
    qrImageUrl: 'https://velox-connect.vercel.app/api/qr/gorobo.png',
    theme: 'gold',
    qrSize: 104,
    showEmail: true,
  });

  // Table layout & inline styles, never embedded SVG or base64 data URIs
  assert.match(html, /^<table\b/);
  assert.doesNotMatch(html, /data:image/i);
  assert.doesNotMatch(html, /<svg\b/i);
  assert.doesNotMatch(html, /<script>/i);

  // Escaped content present
  assert.match(html, /Asha &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Founder &amp; CEO/);
  assert.match(html, /GoRobo &quot;Labs&quot;/);

  // Hosted HTTPS PNG QR with explicit dimensions
  assert.match(html, /src="https:\/\/velox-connect\.vercel\.app\/api\/qr\/gorobo\.png"/);
  assert.match(html, /width="104" height="104"/);
  assert.match(html, /href="tel:\+919876543210"/);
  assert.match(html, /href="mailto:asha@gorobo\.in"/);
  assert.match(html, /href="https:\/\/velox-connect\.vercel\.app\/c\/gorobo"/);
  assert.match(html, /background-color:#09090b/);
});

test('buildEmailSignatureHtml respects visibility toggles cleanly', () => {
  const html = buildEmailSignatureHtml({
    fullName: 'Ravi Kumar',
    role: 'Director',
    business: 'Velox',
    phone: '+91 90000 00000',
    email: 'ravi@velox.in',
    cardUrl: 'https://velox-connect.vercel.app/c/ravi',
    qrImageUrl: 'https://velox-connect.vercel.app/api/qr/ravi.png',
    showRole: false,
    showBusiness: false,
    showPhone: false,
    showEmail: false,
    showCardLink: false,
    showQr: false,
  });

  assert.match(html, /Ravi Kumar/);
  assert.doesNotMatch(html, /Director/);
  assert.doesNotMatch(html, /Velox/);
  assert.doesNotMatch(html, /90000/);
  assert.doesNotMatch(html, /ravi@velox\.in/);
  assert.doesNotMatch(html, /<img\b/);
  assert.doesNotMatch(html, /velox-connect\.vercel\.app\/c\/ravi/);
});

test('buildEmailSignatureText emits clean plain-text fallback', () => {
  const text = buildEmailSignatureText({
    fullName: 'Meera Nair',
    role: 'Sales Lead',
    business: 'Velox Connect',
    phone: '+91 98400 11223',
    email: 'meera@velox.in',
    cardUrl: 'https://velox-connect.vercel.app/c/meera',
    qrImageUrl: 'https://velox-connect.vercel.app/api/qr/meera.png',
    showEmail: true,
  });

  assert.equal(
    text,
    [
      'Meera Nair',
      'Sales Lead · Velox Connect',
      'Phone: +91 98400 11223',
      'Email: meera@velox.in',
      'Digital Card: https://velox-connect.vercel.app/c/meera',
    ].join('\n')
  );
});
