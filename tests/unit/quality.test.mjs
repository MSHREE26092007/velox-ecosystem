// Unit tests for the 3D scene's sharpness control. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { initialQuality, nextQuality, rested } from '../../src/lib/home3d/quality.ts';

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

test('frames mostly over 50 ms ask for the still phone at once, without stepping down first', () => {
  const s = run(run(initialQuality(2, false), 30, 16), 60, 60);
  assert.equal(s.fallback, true);
});

test('very long frames count, so a device drawing under 4 frames a second still falls back', () => {
  const warm = run(initialQuality(2, false), 30, 16);
  assert.equal(run(warm, 20, 1000).fallback, true);
});

test('one long frame among smooth ones changes nothing', () => {
  let s = run(run(initialQuality(2, false), 30, 16), 30, 16);
  s = run(run(nextQuality(s, 2000), 29, 16), 30, 16);
  assert.equal(s.ratio, 2);
  assert.equal(s.fallback, false);
});

/** Milliseconds of frames at a steady speed until the scene asks for the still phone (Infinity if it never does). */
const timeToStill = (state, ms) => {
  for (let i = 0; i < 2000; i += 1) {
    state = nextQuality(state, ms);
    if (state.fallback) return (i + 1) * ms;
  }
  return Infinity;
};

test('a phone drawing 15 frames a second reaches the still phone within 5 seconds', () => {
  assert.ok(timeToStill(initialQuality(3, true), 66) <= 5000);
});

test('a device drawing 3 frames a second reaches the still phone within 5 seconds', () => {
  assert.ok(timeToStill(initialQuality(2, false), 300) <= 5000);
});

test('a slow window at the lowest sharpness asks for the still phone', () => {
  assert.equal(run(run(initialQuality(1, false), 30, 16), 60, 40).fallback, true);
});

test('after something was turned off, the scene is judged afresh at the same sharpness', () => {
  const tired = run(run(initialQuality(2, false), 30, 16), 60, 60);
  assert.equal(tired.fallback, true);
  const again = rested(tired);
  assert.equal(again.fallback, false);
  assert.equal(again.ratio, tired.ratio);
  assert.equal(timeToStill(again, 16), Infinity);
  assert.ok(timeToStill(again, 66) <= 5000);
});
