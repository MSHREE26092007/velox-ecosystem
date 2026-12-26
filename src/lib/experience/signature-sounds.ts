// Original synthesized Web Audio sonic logos for Velox Connect (#52).
// Zero external MP3s, zero copyrighted samples — runs natively in browsers after user gesture.

export type SignatureSoundId =
  | 'velvet_chime'
  | 'noir_brass'
  | 'prism_pulse'
  | 'minimal_tap'
  | 'anniversary_fanfare'
  | 'none';

export const SIGNATURE_SOUNDS: Array<{ id: SignatureSoundId; label: string; vibe: string }> = [
  { id: 'velvet_chime', label: 'Velvet Chime', vibe: 'Warm gold arpeggio (default)' },
  { id: 'noir_brass', label: 'Noir Brass Swell', vibe: 'Cinematic black-tie chord swell' },
  { id: 'prism_pulse', label: 'Prism Pulse', vibe: 'Crisp futuristic synth harmonic' },
  { id: 'minimal_tap', label: 'Minimal Tap', vibe: 'Subtle glass click & note' },
  { id: 'anniversary_fanfare', label: 'Royal Fanfare', vibe: 'Celebratory major-9th lift' },
  { id: 'none', label: 'Silent', vibe: 'Disable signature audio' },
];

function tone(
  ctx: AudioContext,
  type: OscillatorType,
  fromFreq: number,
  toFreq: number,
  startAt: number,
  duration: number,
  peakGain: number
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(fromFreq, startAt);
  if (toFreq !== fromFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), startAt + duration);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(peakGain, startAt + Math.min(0.06, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.04);
}

export function playSignatureSound(id: SignatureSoundId): boolean {
  if (id === 'none' || typeof window === 'undefined') return false;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof AudioCtx !== 'function') return false;

  try {
    const ctx = new AudioCtx();
    ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.02;

    if (id === 'velvet_chime') {
      tone(ctx, 'triangle', 523.25, 523.25, t, 0.45, 0.09); // C5
      tone(ctx, 'triangle', 659.25, 659.25, t + 0.09, 0.48, 0.08); // E5
      tone(ctx, 'sine', 987.77, 1046.5, t + 0.18, 0.65, 0.09); // B5 -> C6
    } else if (id === 'noir_brass') {
      tone(ctx, 'sawtooth', 110, 110, t, 0.95, 0.035);
      tone(ctx, 'triangle', 164.81, 164.81, t + 0.04, 0.92, 0.05);
      tone(ctx, 'sine', 220, 220, t + 0.08, 0.9, 0.06);
      tone(ctx, 'triangle', 329.63, 330, t + 0.14, 0.85, 0.04);
    } else if (id === 'prism_pulse') {
      tone(ctx, 'sine', 260, 880, t, 0.22, 0.09);
      tone(ctx, 'triangle', 1174.66, 1760, t + 0.1, 0.35, 0.07);
    } else if (id === 'minimal_tap') {
      tone(ctx, 'sine', 300, 120, t, 0.06, 0.12);
      tone(ctx, 'triangle', 1318.5, 1318.5, t + 0.025, 0.18, 0.07);
    } else if (id === 'anniversary_fanfare') {
      tone(ctx, 'triangle', 392.0, 392.0, t, 0.22, 0.08); // G4
      tone(ctx, 'triangle', 523.25, 523.25, t + 0.14, 0.26, 0.09); // C5
      tone(ctx, 'triangle', 659.25, 659.25, t + 0.28, 0.3, 0.09); // E5
      tone(ctx, 'sine', 783.99, 783.99, t + 0.42, 0.65, 0.1); // G5
      tone(ctx, 'triangle', 1174.66, 1174.66, t + 0.48, 0.6, 0.06); // D6 (add9 sparkle)
    }

    setTimeout(() => ctx.close().catch(() => undefined), 1500);
    return true;
  } catch {
    return false;
  }
}
