'use client';

import { useEffect, useRef } from 'react';
import { cursorModeFor, type CursorMode } from '@/lib/cursor/mode';
import { emitBurst, emitTrail, stepParticles, type Particle, type Point } from '@/lib/cursor/particles';

const FINE = '(hover: hover) and (pointer: fine)';
const CALM = '(prefers-reduced-motion: reduce)';
/** How quickly the ring catches up with the pointer, per second. */
const RING_FOLLOW = 14;

const ARC_ANGLE = (40 * Math.PI) / 180;
const arc = (radius: number) => {
  const x = (2 + radius * Math.cos(ARC_ANGLE)).toFixed(2);
  const dy = radius * Math.sin(ARC_ANGLE);
  return `M ${x} ${(12 - dy).toFixed(2)} A ${radius} ${radius} 0 0 1 ${x} ${(12 + dy).toFixed(2)}`;
};
const ARCS = [6, 10.5, 15].map(arc);

/**
 * The site's NFC cursor. With a mouse, a glowing dot with pulsing contactless arcs replaces the arrow; the arcs
 * widen over anything that can be clicked, a ring follows behind, and a click sends out a ripple of data bits.
 * Fields that take typing keep the browser's own cursor. Touch screens keep their own touch, and each touch sends
 * out a small NFC ripple. With reduce motion on, nothing pulses, trails or bursts.
 */
export default function NfcCursor() {
  const rootRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const pointer = pointerRef.current;
    const ring = ringRef.current;
    const fx = fxRef.current;
    if (!root || !pointer || !ring || !fx) return;
    const ctx = fx.getContext('2d');
    const fine = window.matchMedia(FINE);
    const calm = window.matchMedia(CALM);
    const html = document.documentElement;

    let on = false;
    let mode: CursorMode = 'default';
    let visible = false;
    let last: Point | null = null;
    const at: Point = { x: -100, y: -100 };
    const ringAt: Point = { x: -100, y: -100 };
    let particles: Particle[] = [];
    let scale = 1;
    let fxFrame = 0;
    let fxLast = 0;
    let ringFrame = 0;
    let ringLast = 0;

    const setVisible = (next: boolean) => {
      if (visible === next) return;
      visible = next;
      root.dataset.visible = next ? '1' : '0';
    };
    const setMode = (next: CursorMode) => {
      if (mode === next) return;
      mode = next;
      root.dataset.mode = next;
    };

    // The effects canvas: data bits and the rings of a tap.
    const draw = () => {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, fx.width, fx.height);
      if (!particles.length) return;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      for (const p of particles) {
        const t = p.age / p.life;
        const fade = 1 - t;
        if (p.ring) {
          ctx.strokeStyle = `rgba(110, 231, 183, ${(0.85 * fade).toFixed(3)})`;
          ctx.lineWidth = 0.75 + 1.75 * fade;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.25 + 0.75 * (1 - Math.pow(1 - t, 3))), 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const s = p.size * (1 - 0.4 * t);
          ctx.fillStyle = `rgba(52, 211, 153, ${(0.35 * fade).toFixed(3)})`;
          ctx.fillRect(p.x - s * 1.5, p.y - s * 1.5, s * 3, s * 3);
          ctx.fillStyle = `rgba(110, 231, 183, ${fade.toFixed(3)})`;
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        }
      }
    };
    const size = () => {
      scale = Math.min(2, window.devicePixelRatio || 1);
      fx.width = Math.max(1, Math.round(fx.clientWidth * scale));
      fx.height = Math.max(1, Math.round(fx.clientHeight * scale));
      draw();
    };
    const fxTick = (now: number) => {
      fxFrame = 0;
      const dt = fxLast ? Math.min(0.05, (now - fxLast) / 1000) : 1 / 60;
      fxLast = now;
      particles = stepParticles(particles, dt);
      draw();
      // The loop stops once nothing is left alive.
      if (particles.length) fxFrame = requestAnimationFrame(fxTick);
      else fxLast = 0;
    };
    const animate = () => {
      if (!fxFrame && particles.length) fxFrame = requestAnimationFrame(fxTick);
    };

    // The cursor: the dot and arcs sit exactly on the pointer; the ring follows behind, or locks on over controls.
    const place = () => {
      pointer.style.transform = `translate3d(${at.x}px, ${at.y}px, 0)`;
    };
    const placeRing = () => {
      ring.style.transform = `translate3d(${ringAt.x}px, ${ringAt.y}px, 0)`;
    };
    const ringTick = (now: number) => {
      ringFrame = 0;
      const dt = ringLast ? Math.min(0.05, (now - ringLast) / 1000) : 1 / 60;
      ringLast = now;
      const k = mode === 'interactive' || calm.matches ? 1 : 1 - Math.exp(-RING_FOLLOW * dt);
      ringAt.x += (at.x - ringAt.x) * k;
      ringAt.y += (at.y - ringAt.y) * k;
      placeRing();
      if (Math.abs(at.x - ringAt.x) + Math.abs(at.y - ringAt.y) > 0.4) ringFrame = requestAnimationFrame(ringTick);
      else ringLast = 0;
    };
    const follow = () => {
      if (!ringFrame) ringFrame = requestAnimationFrame(ringTick);
    };

    const onMove = (event: PointerEvent) => {
      if (!on || event.pointerType !== 'mouse') return;
      const next = { x: event.clientX, y: event.clientY };
      if (last && !calm.matches && mode !== 'native') {
        emitTrail(particles, last, next, Math.random);
        animate();
      }
      last = next;
      at.x = next.x;
      at.y = next.y;
      if (!visible) {
        // Come back where the pointer is, not where it left.
        ringAt.x = at.x;
        ringAt.y = at.y;
        placeRing();
      }
      place();
      setVisible(true);
      follow();
    };
    const onOver = (event: PointerEvent) => {
      if (on && event.pointerType === 'mouse') setMode(cursorModeFor(event.target));
    };
    const onDown = (event: PointerEvent) => {
      if (calm.matches) return;
      const point = { x: event.clientX, y: event.clientY };
      if (event.pointerType === 'mouse') {
        if (!on || mode === 'native') return;
        emitBurst(particles, point, 'click', Math.random);
      } else {
        emitBurst(particles, point, 'touch', Math.random);
      }
      // Draw at once, so a busy frame elsewhere can't hold the ripple back, then animate it.
      draw();
      animate();
    };
    const hide = () => {
      setVisible(false);
      last = null;
    };
    const onOut = (event: MouseEvent) => {
      if (!event.relatedTarget) hide();
    };
    const apply = () => {
      if (fine.matches === on) return;
      on = fine.matches;
      html.classList.toggle('nfc-cursor-on', on);
      if (!on) hide();
    };

    apply();
    size();
    fine.addEventListener('change', apply);
    window.addEventListener('resize', size);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    document.addEventListener('mouseout', onOut);
    window.addEventListener('blur', hide);
    // Tells tests the cursor is running: the html class is only set once it is.
    root.dataset.ready = '1';
    return () => {
      delete root.dataset.ready;
      fine.removeEventListener('change', apply);
      window.removeEventListener('resize', size);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown, { capture: true });
      document.removeEventListener('mouseout', onOut);
      window.removeEventListener('blur', hide);
      if (fxFrame) cancelAnimationFrame(fxFrame);
      if (ringFrame) cancelAnimationFrame(ringFrame);
      html.classList.remove('nfc-cursor-on');
    };
  }, []);

  return (
    <>
      <canvas ref={fxRef} data-nfc-fx aria-hidden="true" className="nfc-fx" />
      <div ref={rootRef} data-nfc-cursor data-mode="default" data-visible="0" aria-hidden="true" className="nfc-cursor">
        <div ref={ringRef} className="nfc-cursor-ring" />
        <div ref={pointerRef} className="nfc-cursor-pointer">
          <svg className="nfc-cursor-arcs" viewBox="0 0 24 24" fill="none">
            {ARCS.map((d) => (
              <path key={d} className="nfc-cursor-arc" d={d} />
            ))}
          </svg>
          <span className="nfc-cursor-dot" />
        </div>
      </div>
    </>
  );
}
