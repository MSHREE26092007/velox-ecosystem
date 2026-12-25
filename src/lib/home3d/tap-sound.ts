// The sound of a card touching a phone: a soft knock and two short rising notes, made by the browser itself, so there
// is nothing to download. Browsers stay silent until the visitor has clicked, tapped or pressed a key on the page.

export type TapSound = {
  /** Call from a click, tap or key press. False when the browser still doesn't allow sound. */
  unlock(): Promise<boolean>;
  play(): void;
  rest(): void;
  close(): void;
};

/** Two scenes can touch at nearly the same moment; one sound is enough. */
const REST_SECONDS = 1;

/** Puts one tap on `out`, starting at `at` seconds. */
export function chime(context: BaseAudioContext, out: AudioNode, at: number): void {
  const note = (type: OscillatorType, from: number, to: number, start: number, loud: number, seconds: number) => {
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(from, start);
    if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(loud, start + 0.006);
    level.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    tone.connect(level).connect(out);
    tone.start(start);
    tone.stop(start + seconds + 0.02);
  };
  note('sine', 220, 90, at, 0.22, 0.07);
  note('triangle', 1174.7, 1174.7, at + 0.02, 0.13, 0.16);
  note('triangle', 1760, 1760, at + 0.11, 0.15, 0.36);
}

/** Null where the browser can't make sound. */
export function createTapSound(): TapSound | null {
  if (typeof window.AudioContext !== 'function') return null;
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return null;
  }
  let last = -REST_SECONDS;
  return {
    async unlock() {
      // Without the visitor's say-so, resume() can stay unanswered for good.
      await Promise.race([context.resume().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 500))]);
      return context.state === 'running';
    },
    play() {
      // A call or another app can pause it; this tap is lost, the next one is heard.
      if (context.state !== 'running') {
        context.resume().catch(() => {});
        return;
      }
      const now = context.currentTime;
      if (now - last < REST_SECONDS) return;
      last = now;
      chime(context, context.destination, now + 0.005);
    },
    rest() {
      context.suspend().catch(() => {});
    },
    close() {
      context.close().catch(() => {});
    },
  };
}
