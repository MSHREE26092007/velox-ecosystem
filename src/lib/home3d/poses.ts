// How the 3D phone sits at each step of the home page story. Pure: no runtime imports, so `node --test` loads it.

export type Pose = { x: number; y: number; z: number; rx: number; ry: number; rz: number; scale: number };

/**
 * One pose per story step, in STORY_STEPS order:
 * hero, contact, catalog, leads, pay, workspace, search, location, network, notes, vault, security, standee.
 */
export const STEP_POSES: readonly Pose[] = [
  { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1 },
  { x: -0.12, y: -0.04, z: 0, rx: 0.03, ry: -0.3, rz: 0.02, scale: 0.98 },
  { x: 0.34, y: -0.02, z: 0, rx: 0.02, ry: 0.26, rz: -0.02, scale: 0.94 },
  { x: -0.06, y: -0.04, z: 0, rx: -0.04, ry: -0.2, rz: 0.015, scale: 0.97 },
  { x: 0.04, y: -0.12, z: 0, rx: 0.05, ry: 0.18, rz: 0.03, scale: 0.94 },
  { x: 0, y: -0.02, z: -0.2, rx: 0.1, ry: -0.32, rz: 0, scale: 0.9 },
  { x: 0, y: -0.02, z: -0.1, rx: -0.03, ry: 0.28, rz: -0.025, scale: 0.88 },
  // 7: location — angled up slightly like a navigation display
  { x: -0.08, y: -0.05, z: -0.06, rx: -0.06, ry: -0.24, rz: 0.02, scale: 0.94 },
  // 8: network — crisp social feed tilt right
  { x: 0.1, y: 0, z: -0.04, rx: 0.03, ry: 0.24, rz: -0.02, scale: 0.95 },
  // 9: notes — slight lean forward for voice dictation feel
  { x: -0.04, y: -0.06, z: 0.04, rx: 0.06, ry: -0.18, rz: 0.015, scale: 0.96 },
  // 10: vault — authoritative upright shield angle
  { x: 0.02, y: -0.02, z: -0.16, rx: 0.08, ry: 0.22, rz: 0, scale: 0.91 },
  // 11: security — bold angled card lock showcase
  { x: -0.05, y: -0.03, z: -0.12, rx: -0.04, ry: -0.3, rz: 0.03, scale: 0.92 },
  // 12: standee — hero showcase pullback
  { x: 0, y: 0.02, z: -0.08, rx: 0.02, ry: 0.16, rz: -0.015, scale: 0.93 },
];

const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'scale'] as const;

/** The phone's pose at a story position, blended between neighbouring steps with smoothstep, and clamped. */
export function poseAt(position: number): Pose {
  const last = STEP_POSES.length - 1;
  const p = Number.isFinite(position) ? Math.min(last, Math.max(0, position)) : 0;
  const index = Math.floor(p);
  const fraction = p - index;
  if (index >= last || fraction === 0) return { ...STEP_POSES[index] };
  const t = fraction * fraction * (3 - 2 * fraction);
  const from = STEP_POSES[index];
  const to = STEP_POSES[index + 1];
  const pose = { ...from };
  for (const key of KEYS) pose[key] = from[key] + (to[key] - from[key]) * t;
  return pose;
}
