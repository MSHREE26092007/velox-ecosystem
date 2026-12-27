import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKFLOWS,
  catalogBeats,
  contactBeats,
  leadsBeats,
  locationBeats,
  networkBeats,
  nextClock,
  notesBeats,
  payBeats,
  searchBeats,
  securityBeats,
  standeeBeats,
  vaultBeats,
  workflowInView,
} from '../../src/lib/home3d/workflow-beats.ts';

const STEPS = Array.from({ length: 1000 }, (_, i) => i / 1000);
const firstTime = (when) => STEPS.find(when);

// Where the space under each text sits on a page scrolled to `y`, with the first chapter at rest at y = 0.
const PHONE = { viewport: 844, wide: false, slots: (y) => WORKFLOWS.map((_, i) => ({ top: 541 + i * 717 - y, height: 240 })), step: 717 };
const COMPUTER = { viewport: 900, wide: true, slots: (y) => WORKFLOWS.map((_, i) => ({ top: 388 + i * 900 - y, height: 378 })), step: 900 };

for (const [name, screen] of [['phone', PHONE], ['computer', COMPUTER]]) {
  test(`${name}: a chapter at rest shows its own workflow fully`, () => {
    WORKFLOWS.forEach((_, i) => {
      assert.deepEqual(workflowInView(screen.slots(i * screen.step), screen.viewport, screen.wide), { index: i, opacity: 1 });
    });
  });

  test(`${name}: scrolling never swaps one workflow for another while either can be seen`, () => {
    let before = workflowInView(screen.slots(-screen.viewport), screen.viewport, screen.wide);
    for (let y = -screen.viewport; y < screen.step * (WORKFLOWS.length + 1); y += 4) {
      const now = workflowInView(screen.slots(y), screen.viewport, screen.wide);
      if (now.index !== before.index) assert.ok(before.opacity < 0.05 && now.opacity < 0.05, `swap at ${y}: ${before.opacity} to ${now.opacity}`);
      before = now;
    }
  });
}

test('on a phone a workflow is gone before it slides over the big phone', () => {
  assert.ok(workflowInView([{ top: 0.2 * 844, height: 240 }], 844, false).opacity < 0.01);
});

test('nothing is in view without slots, with hidden slots, or far from them', () => {
  for (const slots of [[], [{ top: 500, height: 0 }], [{ top: 5000, height: 240 }], [{ top: -900, height: 240 }]]) {
    assert.deepEqual(workflowInView(slots, 844, false), { index: -1, opacity: 0 });
  }
});

test('a workflow starts from its first step once it can be seen, runs on, and starts over after it was gone', () => {
  assert.equal(nextClock(0, 0.2, 0.016), 0);
  assert.equal(nextClock(0, 0.6, 0.5), 0.5);
  assert.equal(nextClock(2, 0.2, 0.5), 2.5);
  assert.equal(nextClock(2, 0, 0.5), 0);
});

test('one tap: the contact is saved only after it has flown over, and it leaves after the tap', () => {
  const saved = firstTime((t) => contactBeats(t).saved);
  assert.ok(contactBeats(saved).fly > 0.99);
  const tapped = firstTime((t) => contactBeats(t).tap > 0.99);
  assert.ok(contactBeats(tapped).fly < 0.01);
});

test('catalogs: the quote counts a product only when it arrives, one, two, three', () => {
  let count = 0;
  for (const t of STEPS.filter((step) => step < 0.95)) {
    const beats = catalogBeats(t);
    assert.ok(beats.count === count || beats.count === count + 1);
    if (beats.count > count) assert.ok(beats.tiles[beats.count - 1] > 0.95);
    count = beats.count;
  }
  assert.equal(count, 3);
});

test('leads: sent first, then the details travel, then they arrive', () => {
  const sent = firstTime((t) => leadsBeats(t).sent);
  const leaves = firstTime((t) => leadsBeats(t).lead > 0);
  const arrived = firstTime((t) => leadsBeats(t).arrived);
  assert.ok(sent < leaves && leaves < arrived);
  assert.ok(leadsBeats(arrived).lead > 0.99);
});

test('Velox Pay: the card touches before the terminal says Paid, and the receipt comes after', () => {
  const paid = firstTime((t) => payBeats(t).paid);
  assert.ok(payBeats(paid).card > 0.95);
  assert.equal(payBeats(paid).receipt, 0);
  assert.ok(STEPS.every((t) => payBeats(t).receipt === 0 || t > paid));
});

test('search: the magnifier passes every founder, then rests on the third, and only then lights the match', () => {
  for (const place of [0, 1 / 3, 2 / 3, 1]) assert.ok(STEPS.some((t) => Math.abs(searchBeats(t).lens - place) < 0.01));
  for (const t of STEPS) if (searchBeats(t).found > 0.3) assert.ok(Math.abs(searchBeats(t).lens - 2 / 3) < 0.03, `at ${t}`);
  assert.ok(searchBeats(0.75).found === 1);
});

test('location: arrives only after route progress completes', () => {
  const arrived = firstTime((t) => locationBeats(t).arrived);
  assert.ok(locationBeats(arrived).progress > 0.99);
});

test('network: post lands and likes before DM reply travels back', () => {
  const liked = firstTime((t) => networkBeats(t).liked);
  const replyStarts = firstTime((t) => networkBeats(t).reply > 0);
  assert.ok(liked < replyStarts);
  assert.ok(networkBeats(liked).post > 0.99);
});

test('notes: voice dictation speaks before note flies and saves to Supabase', () => {
  const saved = firstTime((t) => notesBeats(t).saved);
  assert.ok(notesBeats(0.3).speak > 0.5);
  assert.ok(notesBeats(saved).fly > 0.99);
});

test('vault: request travels before IDs unlock, and re-locks before reset', () => {
  const unlocked = firstTime((t) => vaultBeats(t).unlocked);
  assert.ok(vaultBeats(unlocked).request > 0.99);
  assert.equal(vaultBeats(0.95).unlocked, false);
});

test('security: card taps to lock shield before spoof cube bounces', () => {
  const locked = firstTime((t) => securityBeats(t).locked);
  const spoofStarts = firstTime((t) => securityBeats(t).spoof > 0);
  assert.ok(locked < spoofStarts);
});

test('standee: badge lights after gleam begins', () => {
  const badge = firstTime((t) => standeeBeats(t).badge);
  assert.ok(standeeBeats(badge).gleam > 0.5);
});

test('every loop ends where it began, so it repeats without a jump', () => {
  const close = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} and ${b}`);
  close(payBeats(0.999).card, payBeats(0).card);
  close(searchBeats(0.999).lens, searchBeats(0).lens);
  close(searchBeats(0.999).found, searchBeats(0).found);
  close(locationBeats(0.999).progress, locationBeats(0).progress);
  close(notesBeats(0.999).speak, notesBeats(0).speak);
  close(vaultBeats(0.999).glow, vaultBeats(0).glow);
  close(securityBeats(0.999).tap, securityBeats(0).tap);
  assert.equal(payBeats(0.999).paid, false);
  assert.equal(contactBeats(0.999).saved, false);
  assert.equal(leadsBeats(0.999).arrived, false);
  assert.equal(catalogBeats(0.999).count, 0);
  assert.equal(locationBeats(0.999).arrived, false);
  assert.equal(networkBeats(0.999).liked, false);
  assert.equal(notesBeats(0.999).saved, false);
  assert.equal(vaultBeats(0.999).unlocked, false);
  assert.equal(securityBeats(0.999).locked, false);
  assert.equal(standeeBeats(0.999).badge, false);
});
