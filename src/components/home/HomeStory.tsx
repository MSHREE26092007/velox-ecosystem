'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { stepAt, storyPosition, type StoryStep } from '@/lib/home3d/story';
import type { ScreenId } from '@/lib/home3d/screens';
import StillPhone from './StillPhone';

type Fallback = 'no-webgl' | 'reduced-motion';

const WIDE = '(min-width: 1024px)';

/**
 * The home page story. The page's hero and feature steps are the children; this adds the stage that shows the
 * phone. On wide screens the stage fills the right half and stays in view; on phones it follows the hero and
 * sticks to the top of the screen while the steps slide over it.
 */
export default function HomeStory({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<StoryStep>('hero');
  const [fallback, setFallback] = useState<Fallback>('no-webgl');

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setFallback(calm.matches ? 'reduced-motion' : 'no-webgl');
    update();
    calm.addEventListener('change', update);
    return () => calm.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const wide = window.matchMedia(WIDE);
    let frame = 0;
    const measure = () => {
      frame = 0;
      const centers = Array.from(root.querySelectorAll<HTMLElement>('[data-story-anchor]'), (anchor) => {
        const box = anchor.getBoundingClientRect();
        return box.top + box.height / 2;
      });
      const focusY = window.innerHeight * (wide.matches ? 0.5 : 0.72);
      setStep(stepAt(storyPosition(centers, focusY)));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const screen: ScreenId = step === 'hero' ? 'profile' : step;

  return (
    <div ref={rootRef} className="relative flex flex-col">
      <div
        aria-hidden="true"
        className="sticky top-0 z-0 order-1 h-[56svh] sm:top-16 lg:absolute lg:inset-y-0 lg:left-1/2 lg:right-0 lg:order-none lg:h-auto"
      >
        <div
          data-home-stage
          data-state="still"
          data-fallback={fallback}
          data-step={step}
          className="relative h-full w-full overflow-hidden lg:sticky lg:top-16 lg:h-[calc(100svh-4rem)]"
        >
          <StillPhone screen={screen} />
        </div>
      </div>
      {children}
    </div>
  );
}
