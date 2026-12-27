// Unit tests for the home page story tracking. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { storyPosition, stepAt } from '../../src/lib/home3d/story.ts';

test('position is the index of the anchor at the focus line', () => {
  assert.equal(storyPosition([100, 900, 1700], 100), 0);
  assert.equal(storyPosition([100, 900, 1700], 500), 0.5);
  assert.equal(storyPosition([100, 900, 1700], 1700), 2);
});

test('position is clamped and never NaN', () => {
  assert.equal(storyPosition([100, 900, 1700], -50), 0);
  assert.equal(storyPosition([100, 900, 1700], 9999), 2);
  assert.equal(storyPosition([100, 100], 100), 0);
  assert.equal(storyPosition([], 100), 0);
});

test('stepAt picks the nearest step', () => {
  assert.equal(stepAt(0.49), 'hero');
  assert.equal(stepAt(0.5), 'contact');
  assert.equal(stepAt(6.7), 'location');
  assert.equal(stepAt(12.4), 'standee');
  assert.equal(stepAt(99), 'standee');
  assert.equal(stepAt(-3), 'hero');
});
