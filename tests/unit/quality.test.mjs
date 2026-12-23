// Unit tests for the 3D scene's sharpness control. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialQuality, nextQuality } from '../../src/lib/home3d/quality.ts';

const run = (state, frames, ms) => {
  for (let i = 0; i < frames; i += 1) state = nextQuality(state, ms);
  return state;
};

test('starts at the device ratio, capped at 2 (1.75 for touch) and never below 1', () => {
  assert.equal(initialQuality(3, false).ratio, 2);
  assert.equal(initialQuality(3, true).ratio, 1.75);
  assert.equal(initialQuality(0.8, false).ratio, 1);
});

test('warm-up frames never change quality', () => assert.equal(run(initialQuality(2, false), 30, 100).ratio, 2));

test('a slow window lowers sharpness by 0.25', () => {
  const s = run(run(initialQuality(2, false), 30, 16), 60, 40);
  assert.equal(s.ratio, 1.75);
  assert.equal(s.frames, 0);
});

test('smooth frames keep sharpness', () => assert.equal(run(initialQuality(2, false), 300, 16).ratio, 2));

test('pauses over 250 ms are ignored', () => {
  const warm = run(initialQuality(2, false), 30, 16);
  assert.equal(run(warm, 100, 1000).frames, warm.frames);
});

test('a slow window at the lowest sharpness asks for the still phone', () => {
  assert.equal(run(run(initialQuality(1, false), 30, 16), 60, 40).fallback, true);
});
