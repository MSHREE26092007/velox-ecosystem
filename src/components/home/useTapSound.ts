import { useCallback, useEffect, useRef, useState } from 'react';
import { createTapSound, type TapSound } from '@/lib/home3d/tap-sound';

/** `waiting`: the browser allows no sound until the visitor clicks, taps or presses a key. `none`: it can't make any. */
type SoundState = 'waiting' | 'on' | 'off' | 'none';

/** Kept while the visitor moves around the site, so sound they turned off stays off when they come back. */
let turnedOff = false;

/** The sound of the 3D taps. It comes on with the visitor's first click, tap or key press, unless they turn it off. */
export function useTapSound(enabled: boolean): { sound: SoundState; play(): void; toggle(): void } {
  const [sound, setSound] = useState<SoundState>('waiting');
  const playerRef = useRef<TapSound | null>(null);
  const onRef = useRef(false);

  const turnOn = useCallback(async () => {
    turnedOff = false;
    const player = (playerRef.current ??= createTapSound());
    if (!player) {
      setSound('none');
      return false;
    }
    const allowed = await player.unlock();
    // Turned off again, or the page was left, in the meantime.
    if (!allowed || turnedOff || playerRef.current !== player) return false;
    onRef.current = true;
    setSound('on');
    return true;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    setSound(turnedOff ? 'off' : 'waiting');
    // A hidden tab lets go of the speaker, which saves battery.
    const onVisibility = () => {
      if (!onRef.current) return;
      if (document.hidden) playerRef.current?.rest();
      else void playerRef.current?.unlock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      onRef.current = false;
      playerRef.current?.close();
      playerRef.current = null;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || sound !== 'waiting') return;
    const onFirst = (event: Event) => {
      // The sound button answers for itself.
      if (event.target instanceof Element && event.target.closest('[data-tap-sound]')) return;
      void turnOn();
    };
    // iPhones send no click for a tap on plain text. A touch that scrolled isn't allowed sound; the next one is tried.
    document.addEventListener('touchend', onFirst, { passive: true });
    document.addEventListener('click', onFirst);
    document.addEventListener('keydown', onFirst);
    return () => {
      document.removeEventListener('touchend', onFirst);
      document.removeEventListener('click', onFirst);
      document.removeEventListener('keydown', onFirst);
    };
  }, [enabled, sound, turnOn]);

  const play = useCallback(() => {
    if (onRef.current) playerRef.current?.play();
  }, []);

  const toggle = useCallback(() => {
    if (sound === 'on') {
      turnedOff = true;
      onRef.current = false;
      playerRef.current?.rest();
      setSound('off');
      return;
    }
    // Let them hear it at once.
    void turnOn().then((on) => on && playerRef.current?.play());
  }, [sound, turnOn]);

  return { sound, play, toggle };
}
