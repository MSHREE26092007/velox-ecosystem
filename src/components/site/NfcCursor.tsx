'use client';

import { useEffect, useRef } from 'react';
import { cursorModeFor, type CursorMode } from '@/lib/cursor/mode';
import { emitBurst, emitTrail, stepParticles, type Particle, type Point } from '@/lib/cursor/particles';

const FINE = '(hover: hover) and (pointer: fine)';
const CALM = '(prefers-reduced-motion: reduce)';
/** High-contrast and more-contrast settings keep the system pointer the visitor chose. */
const FORCED = '(forced-colors: active)';
const MORE_CONTRAST = '(prefers-contrast: more)';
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
 *
 * The system arrow is hidden only while the NFC cursor is drawn in its place: before the mouse first moves, after it
 * leaves the window, and for pens and touch, the visitor keeps their own pointer. High-contrast and more-contrast
 * settings turn the NFC cursor off. Nothing animates and the effects layer holds no picture while nothing shows.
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
    const forced = window.matchMedia(FORCED);
    const moreContrast = window.matchMedia(MORE_CONTRAST);
    const html = document.documentElement;

    let on = false;
    let mode: CursorMode = 'default';
    let visible = false;
    let last: Point | null = null;
    const at: Point = { x: -100, y: -100 };
    const ringAt: Point = { x: -100, y: -100 };
    let particles: Particle[] = [];
    let scale = 1;
    let fxActive = false;
    let fxFrame = 0;
    let fxLast = 0;
    let ringFrame = 0;
    let ringLast = 0;

    const setVisible = (next: boolean) => {
      if (visible === next) return;
      visible = next;
      root.dataset.visible = next ? '1' : '0';
      // The system arrow is hidden only while the NFC cursor is drawn in its place.
      html.classList.toggle('nfc-cursor-live', next);
    };
    const setMode = (next: CursorMode) => {
      if (mode === next) return;
      mode = next;
      root.dataset.mode = next;
    };

    // The effects canvas: data bits and the rings of a tap.
    const draw = () => {
      if (!ctx || !fxActive) return;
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
    // The effects layer covers the screen only while something is alive on it; otherwise it is hidden and holds a
    // single pixel, so it costs no memory and nothing to composite.
    const size = () => {
      scale = Math.min(2, window.devicePixelRatio || 1);
      fx.width = Math.max(1, Math.round(fx.clientWidth * scale));
      fx.height = Math.max(1, Math.round(fx.clientHeight * scale));
    };
    const activate = () => {
      if (fxActive) return;
      fxActive = true;
      size();
      fx.style.visibility = 'visible';
    };
    const release = () => {
      if (!fxActive) return;
      fxActive = false;
      fx.width = 1;
      fx.height = 1;
      fx.style.visibility = 'hidden';
    };
    const onResize = () => {
      if (!fxActive) return;
      size();
      draw();
    };
    const fxTick = (now: number) => {
      fxFrame = 0;
      const dt = fxLast ? Math.min(0.05, (now - fxLast) / 1000) : 1 / 60;
      fxLast = now;
      particles = stepParticles(particles, dt);
      // The loop stops, and the layer is freed, once nothing is left alive.
      if (particles.length) {
        draw();
        fxFrame = requestAnimationFrame(fxTick);
      } else {
        fxLast = 0;
        release();
      }
    };
    const animate = () => {
      if (!particles.length) return;
      activate();
      if (!fxFrame) fxFrame = requestAnimationFrame(fxTick);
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

    const hide = () => {
      setVisible(false);
      last = null;
    };
    const onMove = (event: PointerEvent) => {
      if (!on) return;
      if (event.pointerType !== 'mouse') {
        // A pen or a finger keeps the system pointer.
        hide();
        return;
      }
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
        hide();
        emitBurst(particles, point, 'touch', Math.random);
      }
      // Draw at once, so a busy frame elsewhere can't hold the ripple back, then animate it.
      activate();
      draw();
      animate();
    };
    const onOut = (event: MouseEvent) => {
      if (!event.relatedTarget) hide();
    };
    const apply = () => {
      const next = fine.matches && !forced.matches && !moreContrast.matches;
      if (next === on) return;
      if (!next) hide();
      on = next;
      html.classList.toggle('nfc-cursor-on', on);
    };

    // Listen first, then switch on: nothing that fails here can leave the arrow hidden with no cursor drawn.
    for (const query of [fine, forced, moreContrast]) query.addEventListener('change', apply);
    window.addEventListener('resize', onResize);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    document.addEventListener('mouseout', onOut);
    window.addEventListener('blur', hide);
    apply();
    // Tells tests the cursor is running: the html class is only set once it is.
    root.dataset.ready = '1';
    return () => {
      delete root.dataset.ready;
      for (const query of [fine, forced, moreContrast]) query.removeEventListener('change', apply);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown, { capture: true });
      document.removeEventListener('mouseout', onOut);
      window.removeEventListener('blur', hide);
      if (fxFrame) cancelAnimationFrame(fxFrame);
      if (ringFrame) cancelAnimationFrame(ringFrame);
      html.classList.remove('nfc-cursor-on', 'nfc-cursor-live');
    };
  }, []);

  return (
    <>
      <canvas ref={fxRef} data-nfc-fx width={1} height={1} aria-hidden="true" className="nfc-fx" />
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
