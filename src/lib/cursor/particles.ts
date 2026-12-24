// The NFC cursor's effects: bits of data that trail the pointer and burst out on a click or a touch, and the rings
// of a tap. Pure: no runtime imports, so `node --test` loads it. Positions are in CSS pixels, times in seconds.

export type Point = { x: number; y: number };
export type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; ring: boolean };

export const MAX_PARTICLES = 160;

const TRAIL_SPACING = 18;
const TRAIL_MAX = 6;
const TRAIL_LIFE = 0.45;
const BURST_LIFE = 0.55;
const RING_LIFE = 0.5;
const DRAG = 3;

/** Keeps only the newest MAX_PARTICLES, in place. */
function trim(list: Particle[]): void {
  if (list.length > MAX_PARTICLES) list.splice(0, list.length - MAX_PARTICLES);
}

/** Leaves one bit per 18 px the pointer moved, at most 6, drifting back the way it came. */
export function emitTrail(list: Particle[], from: Point, to: Point, random: () => number): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const count = Math.min(TRAIL_MAX, Math.floor(distance / TRAIL_SPACING));
  if (!count) return;
  const ux = dx / distance;
  const uy = dy / distance;
  for (let i = 0; i < count; i += 1) {
    const t = (i + 1) / count;
    const speed = 24 + random() * 30;
    const side = (random() - 0.5) * 30;
    list.push({
      x: from.x + dx * t,
      y: from.y + dy * t,
      vx: -ux * speed - uy * side,
      vy: -uy * speed + ux * side,
      age: 0,
      life: TRAIL_LIFE,
      size: 2 + random() * 1.5,
      ring: false,
    });
  }
  trim(list);
}

/** A click sends one ring and ten bits fanned up and to the right; a touch sends two rings and six bits all round. */
export function emitBurst(list: Particle[], at: Point, kind: 'click' | 'touch', random: () => number): void {
  const rings = kind === 'click' ? [34] : [30, 52];
  for (const size of rings) list.push({ x: at.x, y: at.y, vx: 0, vy: 0, age: 0, life: RING_LIFE, size, ring: true });
  const bits = kind === 'click' ? 10 : 6;
  const spread = (40 * Math.PI) / 180;
  for (let i = 0; i < bits; i += 1) {
    const angle =
      kind === 'click'
        ? -Math.PI / 4 + (i / (bits - 1) - 0.5) * 2 * spread + (random() - 0.5) * 0.12
        : (i / bits) * Math.PI * 2 + (random() - 0.5) * 0.5;
    const speed = 110 + random() * 120;
    list.push({
      x: at.x,
      y: at.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: BURST_LIFE,
      size: 2.2 + random() * 1.6,
      ring: false,
    });
  }
  trim(list);
}

/** Moves and ages every particle by `seconds`, slows the bits down, and drops the ones that have lived out. */
export function stepParticles(list: Particle[], seconds: number): Particle[] {
  const dt = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const slow = Math.exp(-DRAG * dt);
  const next: Particle[] = [];
  for (const p of list) {
    const age = p.age + dt;
    if (age >= p.life) continue;
    next.push({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vx: p.vx * slow, vy: p.vy * slow, age });
  }
  return next;
}
