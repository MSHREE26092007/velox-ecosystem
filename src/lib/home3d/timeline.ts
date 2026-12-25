// The opening tap loop of the 3D scene: where the card is, the NFC waves, the data stream and the screen reveal,
// as a pure function of time. Pure: no imports, so unit tests run it directly.

export const LOOP_SECONDS = 7.2;

export type TapFrame = {
  /** 0 = resting beside the phone, 1 = touching its top. */
  card: number;
  /** The contact pulse, 0..1. */
  bump: number;
  /** Each wave is −1 (off) or its progress 0..1. */
  waves: [number, number, number];
  /** −1 (off) or the progress 0..1 of the data flowing into the phone. */
  stream: number;
  /** 0 = the idle screen, 1 = the profile fully written. */
  reveal: number;
};

const CARD_LEAVES = 0.6;
const CARD_ARRIVES = 1.9;
const CARD_RETURNS = 2.6;
const CARD_RESTS = 3.8;
/** The moment the card touches the phone. */
export const TAP_SECONDS = CARD_ARRIVES;
const BUMP_RISES = 1.84;
const BUMP_ENDS = 2.25;
const WAVE_STARTS = [1.9, 2.08, 2.26] as const;
const WAVE_SECONDS = 1.1;
const STREAM_STARTS = 1.95;
const STREAM_ENDS = 2.75;
const REVEAL_STARTS = 2.1;
const REVEAL_ENDS = 2.9;
const HIDE_STARTS = 6.4;
const HIDE_ENDS = 7.0;

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

function progress(t: number, from: number, to: number): number {
  return (t - from) / (to - from);
}

function window01(t: number, from: number, to: number): number {
  return t >= from && t < to ? progress(t, from, to) : -1;
}

function cardAt(t: number): number {
  if (t < CARD_LEAVES || t >= CARD_RESTS) return 0;
  if (t < CARD_ARRIVES) return easeInOutCubic(progress(t, CARD_LEAVES, CARD_ARRIVES));
  if (t < CARD_RETURNS) return 1;
  return 1 - easeInOutCubic(progress(t, CARD_RETURNS, CARD_RESTS));
}

function bumpAt(t: number): number {
  if (t < BUMP_RISES || t >= BUMP_ENDS) return 0;
  if (t < CARD_ARRIVES) return Math.sin((progress(t, BUMP_RISES, CARD_ARRIVES) * Math.PI) / 2);
  return (1 - progress(t, CARD_ARRIVES, BUMP_ENDS)) ** 3;
}

function revealAt(t: number): number {
  if (t < REVEAL_STARTS || t >= HIDE_ENDS) return 0;
  if (t < REVEAL_ENDS) return easeInOutCubic(progress(t, REVEAL_STARTS, REVEAL_ENDS));
  if (t < HIDE_STARTS) return 1;
  return 1 - easeInOutCubic(progress(t, HIDE_STARTS, HIDE_ENDS));
}

/** Whether a loop of `period` seconds reaches `moment` between two frames, `from` exclusive and `to` inclusive. */
export function passes(moment: number, period: number, from: number, to: number): boolean {
  return to > from && Math.floor((to - moment) / period) > Math.floor((from - moment) / period);
}

/** The state of the tap loop at `seconds` (wrapped to the loop). */
export function tapFrame(seconds: number): TapFrame {
  const t = Number.isFinite(seconds) ? ((seconds % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS : 0;
  return {
    card: cardAt(t),
    bump: bumpAt(t),
    waves: [
      window01(t, WAVE_STARTS[0], WAVE_STARTS[0] + WAVE_SECONDS),
      window01(t, WAVE_STARTS[1], WAVE_STARTS[1] + WAVE_SECONDS),
      window01(t, WAVE_STARTS[2], WAVE_STARTS[2] + WAVE_SECONDS),
    ],
    stream: window01(t, STREAM_STARTS, STREAM_ENDS),
    reveal: revealAt(t),
  };
}
