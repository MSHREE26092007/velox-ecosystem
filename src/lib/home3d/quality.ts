// How sharp the 3D scene renders, adjusted to how fast the device draws it. When even the lowest sharpness is
// too slow, it asks for the still phone instead. Pure: no imports, so unit tests run it directly.

export type QualityState = {
  /** The renderer's pixel ratio. */
  ratio: number;
  /** Frames counted in the current window. */
  frames: number;
  /** Slow frames in the current window. */
  slow: number;
  /** Frames still to skip while the scene warms up. */
  warmup: number;
  /** True when the device is too slow even at the lowest sharpness. */
  fallback: boolean;
};

const WARMUP_FRAMES = 30;
const WINDOW_FRAMES = 60;
const SLOW_FRAME_MS = 34;
const IGNORE_OVER_MS = 250;
const STEP = 0.25;

export function initialQuality(deviceRatio: number, coarse: boolean): QualityState {
  const ratio = Number.isFinite(deviceRatio) ? deviceRatio : 1;
  return { ratio: Math.max(1, Math.min(ratio, coarse ? 1.75 : 2)), frames: 0, slow: 0, warmup: WARMUP_FRAMES, fallback: false };
}

export function nextQuality(state: QualityState, frameMs: number): QualityState {
  // A long pause (a hidden tab, a debugger, a scroll jank spike) says nothing about drawing speed.
  if (!(frameMs >= 0) || frameMs > IGNORE_OVER_MS) return state;
  if (state.warmup > 0) return { ...state, warmup: state.warmup - 1 };
  const frames = state.frames + 1;
  const slow = state.slow + (frameMs > SLOW_FRAME_MS ? 1 : 0);
  if (frames < WINDOW_FRAMES) return { ...state, frames, slow };
  if (slow * 2 < WINDOW_FRAMES) return { ...state, frames: 0, slow: 0 };
  if (state.ratio <= 1) return { ...state, frames: 0, slow: 0, fallback: true };
  return { ...state, ratio: Math.max(1, state.ratio - STEP), frames: 0, slow: 0 };
}
