// How sharp the 3D scene renders, adjusted to how fast the device draws it. When the device is far too slow, or
// still too slow at the lowest sharpness, it asks for the still phone instead. Pure: no imports, so unit tests run
// it directly.

export type QualityState = {
  /** The renderer's pixel ratio. */
  ratio: number;
  /** Frames counted in the current window. */
  frames: number;
  /** Frames over 34 ms in the current window. */
  slow: number;
  /** Frames over 50 ms in the current window. */
  verySlow: number;
  /** Milliseconds the current window covers. */
  elapsed: number;
  /** Frames still to skip while the scene warms up. */
  warmup: number;
  /** Milliseconds of warm-up left: warm-up ends after 30 frames or 1.5 s, whichever comes first. */
  warmupMs: number;
  /** True when the device can't draw the scene smoothly. */
  fallback: boolean;
};

const WARMUP_FRAMES = 30;
const WARMUP_MS = 1500;
/** A window closes after 60 frames, or after 2.5 s once it holds at least 8, so slow devices are judged quickly. */
const WINDOW_FRAMES = 60;
const WINDOW_MS = 2500;
const MIN_WINDOW_FRAMES = 8;
const SLOW_FRAME_MS = 34;
const VERY_SLOW_FRAME_MS = 50;
const STEP = 0.25;

const EMPTY_WINDOW = { frames: 0, slow: 0, verySlow: 0, elapsed: 0 };

export function initialQuality(deviceRatio: number, coarse: boolean): QualityState {
  const ratio = Number.isFinite(deviceRatio) ? deviceRatio : 1;
  return {
    ratio: Math.max(1, Math.min(ratio, coarse ? 1.75 : 2)),
    ...EMPTY_WINDOW,
    warmup: WARMUP_FRAMES,
    warmupMs: WARMUP_MS,
    fallback: false,
  };
}

/**
 * Takes one frame's length. Every frame counts, however long: the engine starts its clock afresh after a pause, so a
 * long frame means the device really was that slow. One long frame among smooth ones changes nothing.
 */
export function nextQuality(state: QualityState, frameMs: number): QualityState {
  if (!(frameMs >= 0) || !Number.isFinite(frameMs) || state.fallback) return state;
  if (state.warmup > 0 && state.warmupMs > 0) return { ...state, warmup: state.warmup - 1, warmupMs: state.warmupMs - frameMs };
  const frames = state.frames + 1;
  const slow = state.slow + (frameMs > SLOW_FRAME_MS ? 1 : 0);
  const verySlow = state.verySlow + (frameMs > VERY_SLOW_FRAME_MS ? 1 : 0);
  const elapsed = state.elapsed + frameMs;
  const closed = frames >= WINDOW_FRAMES || (elapsed >= WINDOW_MS && frames >= MIN_WINDOW_FRAMES);
  if (!closed) return { ...state, frames, slow, verySlow, elapsed };
  // Mostly under 20 frames a second: a lower sharpness won't make it smooth, so go straight to the still phone.
  if (verySlow * 2 >= frames) return { ...state, ...EMPTY_WINDOW, fallback: true };
  if (slow * 2 < frames) return { ...state, ...EMPTY_WINDOW };
  if (state.ratio <= 1) return { ...state, ...EMPTY_WINDOW, fallback: true };
  return { ...state, ...EMPTY_WINDOW, ratio: Math.max(1, state.ratio - STEP) };
}

/** After something else on the page was turned off: the same sharpness, with a fresh warm-up and nothing held against it. */
export function rested(state: QualityState): QualityState {
  return { ...state, ...EMPTY_WINDOW, warmup: WARMUP_FRAMES, warmupMs: WARMUP_MS, fallback: false };
}
