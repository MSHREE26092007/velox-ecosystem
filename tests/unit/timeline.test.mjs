// Unit tests for the 3D tap loop's timeline. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOP_SECONDS, tapFrame } from '../../src/lib/home3d/timeline.ts';

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('the card rests, touches the phone at 1.9 s and is back by 3.8 s', () => {
  assert.equal(tapFrame(0).card, 0);
  assert.ok(near(tapFrame(1.9).card, 1));
  assert.equal(tapFrame(5).card, 0);
});

test('waves and the data stream start at contact and end before 4 s', () => {
  assert.deepEqual(tapFrame(1.5).waves, [-1, -1, -1]);
  assert.equal(tapFrame(1.5).stream, -1);
  const f = tapFrame(2.0);
  assert.ok(f.waves[0] > 0 && f.waves[0] < 1 && f.waves[1] === -1);
  assert.ok(f.stream > 0 && f.stream < 1);
  assert.deepEqual(tapFrame(4).waves, [-1, -1, -1]);
  assert.equal(tapFrame(4).stream, -1);
});

test('the profile is written after contact and fades before the loop restarts', () => {
  assert.equal(tapFrame(1).reveal, 0);
  assert.equal(tapFrame(3.5).reveal, 1);
  assert.ok(tapFrame(6.7).reveal > 0 && tapFrame(6.7).reveal < 1);
  assert.equal(tapFrame(7.1).reveal, 0);
});

test('the loop repeats', () => {
  const a = tapFrame(2.0);
  const b = tapFrame(LOOP_SECONDS + 2.0);
  for (const key of ['card', 'bump', 'stream', 'reveal']) assert.ok(near(a[key], b[key]), key);
});
