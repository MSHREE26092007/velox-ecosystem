// Unit tests for the NFC cursor's data bits and ripples. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PARTICLES, emitBurst, emitTrail, stepParticles } from '../../src/lib/cursor/particles.ts';

const rnd = () => 0.5;

test('no movement leaves no trail', () => { const l = []; emitTrail(l, { x: 10, y: 10 }, { x: 10, y: 10 }, rnd); assert.equal(l.length, 0); });
test('longer moves leave more bits, at most 6 per move', () => {
  const a = []; emitTrail(a, { x: 0, y: 0 }, { x: 54, y: 0 }, rnd); assert.equal(a.length, 3);
  const b = []; emitTrail(b, { x: 0, y: 0 }, { x: 900, y: 0 }, rnd); assert.equal(b.length, 6);
});
test('a click makes one ring and ten bits; a touch makes two rings and six bits', () => {
  const c = []; emitBurst(c, { x: 0, y: 0 }, 'click', rnd); assert.equal(c.filter((p) => p.ring).length, 1); assert.equal(c.filter((p) => !p.ring).length, 10);
  const t = []; emitBurst(t, { x: 0, y: 0 }, 'touch', rnd); assert.equal(t.filter((p) => p.ring).length, 2); assert.equal(t.filter((p) => !p.ring).length, 6);
});
test('particles move, age and disappear', () => {
  const next = stepParticles([{ x: 0, y: 0, vx: 100, vy: 0, age: 0, life: 0.45, size: 3, ring: false }], 0.1);
  assert.ok(Math.abs(next[0].x - 10) < 1e-9 && Math.abs(next[0].age - 0.1) < 1e-9);
  assert.equal(stepParticles(next, 0.4).length, 0);
});
test('the list never grows past the cap', () => { const l = []; for (let i = 0; i < 100; i += 1) emitBurst(l, { x: 0, y: 0 }, 'click', rnd); assert.equal(l.length, MAX_PARTICLES); });
