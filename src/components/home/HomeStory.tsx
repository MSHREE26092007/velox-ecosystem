'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { HomeEngine } from '@/lib/home3d/engine';
import { stepAt, storyPosition, type StoryStep } from '@/lib/home3d/story';
import type { ScreenId } from '@/lib/home3d/screens';
import { workflowInView } from '@/lib/home3d/workflow-beats';
import type { WorkflowEngine } from '@/lib/home3d/workflow-engine';
import StillPhone from './StillPhone';
import { useTapSound } from './useTapSound';

type StageState = 'loading' | '3d' | 'still';
type Fallback = 'no-webgl' | 'reduced-motion' | 'slow' | 'lost' | 'error';

const WIDE = '(min-width: 768px)';
const CALM = '(prefers-reduced-motion: reduce)';

/** True when the browser can create a WebGL 2 context. The test context is freed straight away. */
function hasWebGL2(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * The home page story. The page's hero and feature steps are the children; this adds the stage that shows the
 * phone. From 768 px wide the stage fills the right half and stays in view; on phones it follows the hero and
 * sticks to the top of the screen while the steps slide over it. The stage shows the 3D scene, or a still phone
 * when reduce motion is on or 3D can't run smoothly.
 *
 * Under each step's text the page leaves a space (`data-workflow`). The step in view gets a small 3D workflow there, on
 * a canvas of its own that lies in the page, so it scrolls with the text. Where 3D can't run, or when the device is too
 * slow for both, each space shows a still picture instead (the page's styles read `data-workflows`).
 *
 * When a card touches a phone or a terminal in the 3D it makes a sound, once the browser allows it; a button on the
 * stage turns it off and on.
 */
export default function HomeStory({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<HomeEngine | null>(null);
  const workflowCanvasRef = useRef<HTMLCanvasElement>(null);
  const workflowRef = useRef<WorkflowEngine | null>(null);
  const measureRef = useRef(() => {});
  const positionRef = useRef(0);
  const activeRef = useRef(true);
  const [step, setStep] = useState<StoryStep>('hero');
  const [stage, setStage] = useState<{ state: StageState; fallback?: Fallback }>({ state: 'loading' });
  const [firstFrame, setFirstFrame] = useState(false);
  const [workflows, setWorkflows] = useState<'off' | '3d' | 'still'>('off');
  const { sound, play, toggle } = useTapSound(stage.state === '3d');

  const stopWorkflows = useCallback(() => {
    workflowRef.current?.dispose();
    workflowRef.current = null;
    setWorkflows('still');
  }, []);

  // Which step is at the focus line, and which workflow is in view.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const wide = window.matchMedia(WIDE);
    let frame = 0;
    let placed = '';
    /** Lays the workflow canvas over the space in view. Both are in the page, so it only moves between spaces. */
    const placeWorkflow = () => {
      const engine = workflowRef.current;
      const canvas = workflowCanvasRef.current;
      if (!engine || !canvas) return;
      const slots = Array.from(root.querySelectorAll<HTMLElement>('[data-workflow]'), (slot) => slot.getBoundingClientRect());
      const { index, opacity } = workflowInView(slots, window.innerHeight, wide.matches);
      if (index >= 0) {
        const slot = slots[index];
        const origin = root.getBoundingClientRect();
        const [left, top, width, height] = [slot.left - origin.left, slot.top - origin.top, slot.width, slot.height].map(Math.round);
        const place = [left, top, width, height].join();
        if (place !== placed || !canvas.style.width) {
          placed = place;
          Object.assign(canvas.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
          engine.resize(width, height);
        }
      }
      engine.show(index, opacity);
    };
    const measure = () => {
      frame = 0;
      const centers = Array.from(root.querySelectorAll<HTMLElement>('[data-story-anchor]'), (anchor) => {
        const box = anchor.getBoundingClientRect();
        return box.top + box.height / 2;
      });
      // On phones and tablets the stage sits in the page between the hero text and the first feature, so the opening
      // plays while the stage itself is at the focus line: the opening is measured from the stage's centre.
      const stageBox = stageRef.current?.getBoundingClientRect();
      if (!wide.matches && stageBox && centers.length) centers[0] = stageBox.top + stageBox.height / 2;
      const position = storyPosition(centers, window.innerHeight * (wide.matches ? 0.5 : 0.72));
      positionRef.current = position;
      engineRef.current?.setStory(position);
      setStep(stepAt(position));
      placeWorkflow();
    };
    measureRef.current = measure;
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

  // Start the 3D scene, or settle on the still phone.
  useEffect(() => {
    const calm = window.matchMedia(CALM);
    if (calm.matches) {
      setStage({ state: 'still', fallback: 'reduced-motion' });
      return;
    }
    if (!hasWebGL2()) {
      setStage({ state: 'still', fallback: 'no-webgl' });
      return;
    }
    let cancelled = false;
    const fallBack = (reason: Fallback) => {
      engineRef.current?.dispose();
      engineRef.current = null;
      if (!cancelled) setStage({ state: 'still', fallback: reason });
    };
    const onCalm = () => {
      if (calm.matches) fallBack('reduced-motion');
    };
    calm.addEventListener('change', onCalm);
    import('@/lib/home3d/engine')
      .then(({ createHomeEngine }) => {
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const engine = createHomeEngine(canvas, {
          coarse: window.matchMedia('(pointer: coarse)').matches,
          finePointer: window.matchMedia('(hover: hover) and (pointer: fine)').matches,
          onFirstFrame: () => {
            if (cancelled) return;
            setFirstFrame(true);
            setStage((current) => (current.state === 'loading' ? { state: '3d' } : current));
          },
          onFallback: fallBack,
          // Too slow for both: the workflows go first, and the phone gets another chance.
          shedLoad: () => {
            if (!workflowRef.current) return false;
            stopWorkflows();
            return true;
          },
          onTap: () => {
            // On phones the stage can still be partly below the screen: no sound without seeing the card touch.
            const box = stageRef.current?.getBoundingClientRect();
            const touch = box ? box.top + box.height * 0.2 : -1;
            if (touch >= 0 && touch <= window.innerHeight) play();
          },
        });
        engineRef.current = engine;
        const box = stageRef.current?.getBoundingClientRect();
        if (box) engine.resize(box.width, box.height);
        engine.setStory(positionRef.current);
        engine.setActive(activeRef.current);
      })
      .catch(() => fallBack('error'));
    return () => {
      cancelled = true;
      calm.removeEventListener('change', onCalm);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [stopWorkflows, play]);

  // The workflows start once the big phone draws and the page has a quiet moment. Without 3D there are still pictures.
  useEffect(() => {
    if (stage.state === 'still') setWorkflows('still');
    if (stage.state !== '3d') return;
    let cancelled = false;
    const start = () => {
      import('@/lib/home3d/workflow-engine')
        .then(({ createWorkflowEngine }) => {
          const canvas = workflowCanvasRef.current;
          if (cancelled || !canvas) return;
          workflowRef.current = createWorkflowEngine(canvas, {
            coarse: window.matchMedia('(pointer: coarse)').matches,
            onFail: stopWorkflows,
            onTap: play,
          });
          setWorkflows('3d');
          measureRef.current();
        })
        .catch(() => {
          if (!cancelled) stopWorkflows();
        });
    };
    // Safari has no requestIdleCallback.
    const idle = typeof window.requestIdleCallback === 'function';
    const timer = idle ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 400);
    return () => {
      cancelled = true;
      if (idle) window.cancelIdleCallback(timer);
      else window.clearTimeout(timer);
      workflowRef.current?.dispose();
      workflowRef.current = null;
    };
  }, [stage.state, stopWorkflows, play]);

  // Keep the scene sized to the stage, and pause it while the stage is off screen or the tab is hidden.
  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    let visible = true;
    const apply = () => {
      activeRef.current = visible && !document.hidden;
      engineRef.current?.setActive(activeRef.current);
    };
    const sizes = new ResizeObserver(([entry]) => {
      engineRef.current?.resize(entry.contentRect.width, entry.contentRect.height);
    });
    const views = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      apply();
    });
    sizes.observe(element);
    views.observe(element);
    document.addEventListener('visibilitychange', apply);
    return () => {
      sizes.disconnect();
      views.disconnect();
      document.removeEventListener('visibilitychange', apply);
    };
  }, []);

  const screen: ScreenId = step === 'hero' ? 'profile' : step;

  return (
    <div ref={rootRef} data-story data-workflows={workflows} className="group/story relative flex flex-col">
      <div className="sticky top-0 z-0 order-1 h-[56svh] sm:top-16 md:absolute md:inset-y-0 md:left-1/2 md:right-0 md:order-none md:h-auto">
        <div
          ref={stageRef}
          data-home-stage
          data-state={stage.state}
          data-fallback={stage.fallback}
          data-first-frame={firstFrame ? '1' : undefined}
          data-step={step}
          className="relative h-full w-full overflow-hidden md:sticky md:top-16 md:h-[calc(100svh-4rem)]"
        >
          {stage.state === 'still' ? (
            <div aria-hidden="true" className="h-full w-full">
              <StillPhone screen={screen} />
            </div>
          ) : (
            <>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(closest-side,rgba(16,185,129,0.12),transparent)]" />
              <canvas
                ref={canvasRef}
                aria-hidden="true"
                className={`home-stage-canvas absolute inset-0 block h-full w-full transition-opacity duration-700 ${stage.state === '3d' ? 'opacity-100' : 'opacity-0'}`}
              />
              {stage.state === '3d' && sound !== 'none' ? (
                <button
                  type="button"
                  data-tap-sound={sound}
                  onClick={toggle}
                  aria-label={sound === 'on' ? 'Turn off sound' : 'Turn on sound'}
                  className="absolute bottom-3 right-3 z-20 flex h-10 min-w-10 items-center justify-center gap-2 rounded-full border border-zinc-700 bg-zinc-950/85 px-3 text-xs font-semibold text-zinc-200 shadow-lg backdrop-blur-sm hover:border-emerald-500/60 hover:text-white md:bottom-6 md:right-6 md:h-11 md:min-w-11"
                >
                  {sound === 'on' ? <Volume2 className="h-5 w-5 text-emerald-300" /> : <VolumeX className="h-5 w-5" />}
                  {sound === 'waiting' ? 'Turn on sound' : null}
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
      <canvas
        ref={workflowCanvasRef}
        data-workflow-canvas
        aria-hidden="true"
        hidden={workflows !== '3d'}
        className="pointer-events-none absolute z-0"
        style={{ opacity: 0 }}
      />
      {children}
    </div>
  );
}
