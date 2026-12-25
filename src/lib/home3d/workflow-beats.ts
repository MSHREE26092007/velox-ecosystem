// When each workflow under a home page chapter shows, and what moves when. Pure: no imports, so unit tests run it directly.

export const WORKFLOWS = ['contact', 'catalog', 'leads', 'pay', 'workspace', 'search'] as const;

export type WorkflowId = (typeof WORKFLOWS)[number];

/** One play of a workflow, from its first step to its result. */
export const LOOP_SECONDS = 5;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** 0 before `from`, 1 after `to`, easing in and out between them. `from` may be the larger one. */
export function ramp(from: number, to: number, value: number): number {
  const u = clamp01((value - from) / (to - from));
  return u * u * (3 - 2 * u);
}

/**
 * The workflow to draw, and how strongly. `slots` are the spaces under the texts, top to bottom, in viewport pixels.
 * A workflow fades in as its space rises into view and is gone again before the next one shows. On phones it is
 * also gone before its space slides over the big phone in the top half of the screen.
 */
export function workflowInView(
  slots: readonly { top: number; height: number }[],
  viewport: number,
  wide: boolean,
): { index: number; opacity: number } {
  const [below, risen, leaving, gone] = wide ? [1, 0.72, 0.24, 0] : [1, 0.8, 0.46, 0.2];
  let index = -1;
  let opacity = 0;
  slots.forEach((slot, i) => {
    if (!(slot.height > 0) || !(viewport > 0)) return;
    const top = slot.top / viewport;
    const strength = Math.min(ramp(below, risen, top), ramp(gone, leaving, top));
    if (strength > opacity) {
      index = i;
      opacity = strength;
    }
  });
  return { index, opacity };
}

/** Seconds the workflow in view has played. It starts once it can be seen, and starts over after it was gone. */
export function nextClock(clock: number, opacity: number, dt: number): number {
  if (opacity <= 0.01) return 0;
  return clock > 0 || opacity >= 0.5 ? clock + dt : 0;
}

// The beats of one play. `t` runs from 0 to 1; every play ends as it began.

/** Results stay up until just before the play starts over. */
const RESET = 0.95;
const during = (from: number, t: number) => t >= from && t < RESET;

/** The card taps, waves go out, the contact flies to the visitor's phone, and it is saved. */
export function contactBeats(t: number): { tap: number; wave: number; fly: number; saved: boolean } {
  return { tap: Math.sin(Math.PI * ramp(0.02, 0.2, t)), wave: ramp(0.08, 0.34, t), fly: ramp(0.2, 0.55, t), saved: during(0.55, t) };
}

/** Where in a play (0 to 1) a card touches something, for the workflows in which one does. */
export const WORKFLOW_TAPS: Partial<Record<WorkflowId, number>> = { contact: 0.11, pay: 0.24 };

/** Three products leave the catalog one after another; the quote counts each as it arrives. */
export function catalogBeats(t: number): { tiles: number[]; count: number } {
  const starts = [0.08, 0.25, 0.42];
  return {
    tiles: starts.map((start) => ramp(start, start + 0.24, t)),
    count: t < RESET ? starts.filter((start) => t >= start + 0.22).length : 0,
  };
}

/** A visitor sends their details; the details and a brochure travel to the leads inbox. */
export function leadsBeats(t: number): { sent: boolean; lead: number; file: number; arrived: boolean } {
  return { sent: during(0.1, t), lead: ramp(0.12, 0.44, t), file: ramp(0.24, 0.56, t), arrived: during(0.44, t) };
}

/** The wallet card moves to the terminal and touches it, the terminal says Paid, the receipt comes up, the card returns. */
export function payBeats(t: number): { card: number; wave: number; paid: boolean; receipt: number } {
  return { card: ramp(0.05, 0.24, t) - ramp(0.42, 0.62, t), wave: ramp(0.22, 0.46, t), paid: during(0.27, t), receipt: ramp(0.34, 0.58, t) };
}

/** The magnifier runs along the row (0 to 1), comes back to the third founder, lights the match, and returns. */
export function searchBeats(t: number): { lens: number; found: number } {
  return {
    lens: ramp(0.03, 0.38, t) - ramp(0.42, 0.56, t) / 3 - (2 / 3) * ramp(0.93, 1, t),
    found: ramp(0.53, 0.62, t) * (1 - ramp(0.87, 0.93, t)),
  };
}
