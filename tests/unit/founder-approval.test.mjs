import assert from 'node:assert/strict';
import test from 'node:test';
import { parseVeloxTagUrl } from '../../src/lib/nfc/tag-url.ts';

test('parseVeloxTagUrl parses full and relative /c/<slug> URLs', () => {
  assert.deepEqual(parseVeloxTagUrl('https://velox.example/c/ananya?src=nfc'), {
    kind: 'slug',
    value: 'ananya',
  });
  assert.deepEqual(parseVeloxTagUrl('https://velox.example/c/Rohan-Iyer/'), {
    kind: 'slug',
    value: 'rohan-iyer',
  });
  assert.deepEqual(parseVeloxTagUrl('/c/shree-traders'), {
    kind: 'slug',
    value: 'shree-traders',
  });
});

test('parseVeloxTagUrl parses pre-written /t/<code> URLs and normalizes formatting', () => {
  assert.deepEqual(parseVeloxTagUrl('https://velox.example/t/abcd-2345'), {
    kind: 'code',
    value: 'ABCD2345',
  });
  assert.deepEqual(parseVeloxTagUrl('/t/efgh6789?src=qr'), {
    kind: 'code',
    value: 'EFGH6789',
  });
});

test('parseVeloxTagUrl ignores unrelated, look-alike or malformed records', () => {
  assert.equal(parseVeloxTagUrl(''), null);
  assert.equal(parseVeloxTagUrl('https://example.com/about'), null);
  assert.equal(parseVeloxTagUrl('https://velox.example/t/BAD!'), null);
  assert.equal(parseVeloxTagUrl('https://velox.example/t/ABCD01IL'), null);
  assert.equal(parseVeloxTagUrl('plain text note'), null);
});
