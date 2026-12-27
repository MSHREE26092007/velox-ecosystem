// Which part of the home page story is in view. Pure: no imports, so unit tests run it directly.

export const STORY_STEPS = [
  'hero',
  'contact',
  'catalog',
  'leads',
  'pay',
  'workspace',
  'search',
  'location',
  'network',
  'notes',
  'vault',
  'security',
  'standee',
] as const;

export type StoryStep = (typeof STORY_STEPS)[number];

/**
 * The continuous story index at the focus line. `centers` are the vertical centres of the story anchors in
 * viewport pixels, top to bottom. Between two anchors the index moves linearly; it is clamped to the first and
 * last anchor and is never NaN.
 */
export function storyPosition(centers: readonly number[], focusY: number): number {
  const last = centers.length - 1;
  if (last <= 0 || !Number.isFinite(focusY)) return 0;
  if (!(focusY > centers[0])) return 0;
  for (let i = 0; i < last; i += 1) {
    const from = centers[i];
    const to = centers[i + 1];
    if (focusY < to) {
      const span = to - from;
      if (!(span > 0)) return i;
      const position = i + Math.min(1, Math.max(0, (focusY - from) / span));
      return Number.isFinite(position) ? position : 0;
    }
  }
  return last;
}

/** The story step nearest to a position, clamped to the first and last step. */
export function stepAt(position: number): StoryStep {
  const index = Number.isFinite(position) ? Math.min(STORY_STEPS.length - 1, Math.max(0, Math.round(position))) : 0;
  return STORY_STEPS[index];
}
