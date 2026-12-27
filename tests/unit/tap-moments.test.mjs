// Unit tests for when the 3D taps make their sound. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOP_SECONDS, passes, TAP_SECONDS, tapFrame } from '../../src/lib/home3d/timeline.ts';
import { contactBeats, payBeats, securityBeats, WORKFLOW_TAPS } from '../../src/lib/home3d/workflow-beats.ts';

/** How often the sound plays over `seconds` drawn at `fps`. */
const count = (moment, loop, seconds, fps) => {
  let times = 0;
  for (let i = 0; i < seconds * fps; i += 1) times += passes(moment, loop, i / fps, (i + 1) / fps) ? 1 : 0;
  return times;
};

test('the opening tap sounds once a loop, when the card touches the phone, at any frame rate', () => {
  assert.equal(tapFrame(TAP_SECONDS).card, 1);
  assert.ok(tapFrame(TAP_SECONDS - 0.05).card < 1);
  for (const fps of [7, 30, 60, 144]) assert.equal(count(TAP_SECONDS, LOOP_SECONDS, LOOP_SECONDS * 3, fps), 3, `${fps} fps`);
});

test('nothing sounds before the touch, while time stands still, or when the loop is set back to its start', () => {
  assert.equal(passes(1.9, 7.2, 0, 1.89), false);
  assert.equal(passes(1.9, 7.2, 1.9, 1.9), false);
  assert.equal(passes(1.9, 7.2, 5, 0), false);
  assert.equal(passes(1.9, 7.2, 1.88, 1.9), true);
  assert.equal(passes(1.9, 7.2, 1.9, 1.95), false, 'one touch, one sound');
});

test('the small workflows sound where a card touches: the contact at its nearest, the payment as the terminal is reached, and security as the shield locks', () => {
  assert.deepEqual(Object.keys(WORKFLOW_TAPS), ['contact', 'pay', 'security']);
  const near = contactBeats(WORKFLOW_TAPS.contact).tap;
  assert.ok(near > 0.999, `the card is at ${near}`);
  assert.ok(payBeats(WORKFLOW_TAPS.pay).card > 0.999);
  assert.equal(payBeats(WORKFLOW_TAPS.pay).paid, false, 'the sound comes before Paid');
  assert.ok(securityBeats(WORKFLOW_TAPS.security).tap > 0.999);
  assert.equal(securityBeats(WORKFLOW_TAPS.security).locked, false, 'the sound comes before Locked');
});
