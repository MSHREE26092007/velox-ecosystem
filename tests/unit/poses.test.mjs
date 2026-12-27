// Unit tests for the 3D phone's pose at each step of the home page story. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP_POSES, poseAt } from '../../src/lib/home3d/poses.ts';

test('there is one pose per story step', () => assert.equal(STEP_POSES.length, 13));
test('each whole position is its step pose', () => { assert.deepEqual(poseAt(0), STEP_POSES[0]); assert.deepEqual(poseAt(3), STEP_POSES[3]); assert.deepEqual(poseAt(12), STEP_POSES[12]); });
test('halfway between steps is the midpoint', () => {
  const mid = poseAt(2.5);
  for (const key of Object.keys(mid)) assert.ok(Math.abs(mid[key] - (STEP_POSES[2][key] + STEP_POSES[3][key]) / 2) < 1e-9, key);
});
test('positions outside the story are clamped', () => {
  assert.deepEqual(poseAt(-1), STEP_POSES[0]); assert.deepEqual(poseAt(42), STEP_POSES[12]);
});
