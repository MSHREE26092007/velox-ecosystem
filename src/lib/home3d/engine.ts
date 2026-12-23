// The home page's 3D scene: a phone that floats and turns, and a Velox card that taps it. HomeStory loads this
// module with import(), so three.js is not part of the page's first download.
import { ACESFilmicToneMapping, Euler, MathUtils, PerspectiveCamera, Quaternion, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';
import { CARD, CONTACT, createObjects } from './objects';
import { initialQuality, nextQuality } from './quality';
import { tapFrame } from './timeline';

export type FallbackReason = 'slow' | 'lost' | 'error';

export type EngineOptions = {
  coarse: boolean;
  finePointer: boolean;
  onFirstFrame(): void;
  onFallback(reason: FallbackReason): void;
};

export type HomeEngine = {
  setStory(position: number): void;
  setActive(active: boolean): void;
  resize(width: number, height: number): void;
  dispose(): void;
};

const FOV = 30;
const FRAME_HEIGHT = 3.98;
const FRAME_WIDTH = 3.3;
const LOOK_AT = new Vector3(0, 0.3, 0);
const MAX_TILT_YAW = 0.2;
const MAX_TILT_PITCH = 0.15;
const MAX_DRAG = 1.2;
const FLOAT = 0.06;
const FLOAT_SECONDS = 3.2;
const SWAY = 0.15;
const SWAY_SECONDS = 9;

// The card at rest, beside and behind the phone, and touching its top: its bottom edge on the phone's top edge.
const CONTACT_TILT = -0.75;
const REST_POSITION = new Vector3(0.72, 0.88, -1.05);
const REST_TURN = new Quaternion().setFromEuler(new Euler(-0.1, -0.5, 0.22));
const CONTACT_TURN = new Quaternion().setFromEuler(new Euler(CONTACT_TILT, 0, 0.05));
const CONTACT_POSITION = CONTACT.clone().add(
  new Vector3(0, (CARD.height / 2) * Math.cos(CONTACT_TILT), (CARD.height / 2) * Math.sin(CONTACT_TILT)),
);
const ARC = new Vector3(0.2, 0.42, 0.6);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function createHomeEngine(canvas: HTMLCanvasElement, options: EngineOptions): HomeEngine {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !options.coarse,
    alpha: true,
    powerPreference: options.coarse ? 'default' : 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  let quality = initialQuality(window.devicePixelRatio || 1, options.coarse);
  renderer.setPixelRatio(quality.ratio);

  const scene = new Scene();
  const objects = createObjects(renderer, scene, { coarse: options.coarse });
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  objects.screen.setTextures(objects.screenTexture('idle'), objects.screenTexture('profile'));
  canvas.style.touchAction = 'pan-y';

  let width = 1;
  let height = 1;
  let story = 0;
  let raf = 0;
  let running = false;
  let disposed = false;
  let failed = false;
  let first = false;
  let last = 0;
  let clock = 0;
  let tapClock = 0;

  // Pointer: a mouse tilts the phone toward it; a drag turns it and it springs back.
  let pointerX = 0;
  let pointerY = 0;
  let tiltYaw = 0;
  let tiltPitch = 0;
  let dragging = false;
  let dragPointer = -1;
  let dragStartX = 0;
  let dragFrom = 0;
  let dragYaw = 0;

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    pointerX = clamp((event.clientX - (box.left + box.width / 2)) / (box.width / 2), -1, 1);
    pointerY = clamp((event.clientY - (box.top + box.height / 2)) / (box.height / 2), -1, 1);
  };
  const onPointerOut = (event: PointerEvent) => {
    if (!event.relatedTarget) {
      pointerX = 0;
      pointerY = 0;
    }
  };
  const onBlur = () => {
    pointerX = 0;
    pointerY = 0;
  };
  const onDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true;
    dragPointer = event.pointerId;
    dragStartX = event.clientX;
    dragFrom = dragYaw;
    canvas.setPointerCapture?.(event.pointerId);
  };
  const onDrag = (event: PointerEvent) => {
    if (!dragging || event.pointerId !== dragPointer) return;
    const box = canvas.getBoundingClientRect();
    dragYaw = clamp(dragFrom + ((event.clientX - dragStartX) / Math.max(240, box.width)) * Math.PI, -MAX_DRAG, MAX_DRAG);
  };
  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== dragPointer) return;
    dragging = false;
    dragPointer = -1;
  };
  const onLost = () => {
    if (disposed || failed) return;
    stop();
    failed = true;
    options.onFallback('lost');
  };
  if (options.finePointer) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerout', onPointerOut);
    window.addEventListener('blur', onBlur);
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onDrag);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('lostpointercapture', onUp);
  canvas.addEventListener('webglcontextlost', onLost);

  const cardPosition = new Vector3();
  const glareMap = (objects.glare.material as { map?: { offset: { x: number } } }).map;
  // The still state the story holds while the loop is stopped: the card at rest and the profile written.
  const resting = tapFrame(4);

  const update = (dt: number) => {
    const frame = story < 0.5 ? tapFrame(tapClock) : resting;
    const ease = 1 - Math.exp(-dt * 4);
    tiltYaw += (pointerX * MAX_TILT_YAW - tiltYaw) * ease;
    tiltPitch += (pointerY * MAX_TILT_PITCH - tiltPitch) * ease;
    if (!dragging) dragYaw *= Math.exp(-dt * 3);
    const sway = Math.sin((clock / SWAY_SECONDS) * Math.PI * 2) * SWAY;
    const yaw = sway + tiltYaw + dragYaw;

    objects.rig.position.set(0, Math.sin((clock / FLOAT_SECONDS) * Math.PI * 2) * FLOAT, -0.06 * frame.bump);
    objects.rig.rotation.set(tiltPitch, yaw, 0);

    cardPosition.lerpVectors(REST_POSITION, CONTACT_POSITION, frame.card).addScaledVector(ARC, Math.sin(Math.PI * frame.card));
    objects.card.position.copy(cardPosition);
    objects.card.quaternion.slerpQuaternions(REST_TURN, CONTACT_TURN, frame.card);
    objects.cardHalo.material.opacity = 0.22 + 0.12 * frame.card + 0.6 * frame.bump;

    frame.waves.forEach((progress, i) => {
      const ring = objects.rings[i];
      ring.visible = progress >= 0;
      if (progress < 0) return;
      const size = 0.35 + progress * 2.6;
      ring.scale.set(size, size, 1);
      ring.material.opacity = Math.pow(1 - progress, 1.6) * 0.9;
    });
    objects.stream.update(frame.stream);

    objects.screen.setReveal(frame.reveal);
    const awake = Math.max(frame.stream >= 0 ? Math.min(1, frame.stream * 3) : 0, Math.min(1, frame.reveal * 4));
    objects.screen.setWake(0.35 + 0.65 * awake);
    if (glareMap) glareMap.offset.x = -yaw * 0.25;
    objects.dust.update(clock);
  };

  const tick = (now: number) => {
    raf = 0;
    if (!running || disposed) return;
    const frameMs = last ? now - last : 16;
    last = now;
    const dt = clamp(frameMs / 1000, 0, 0.05);
    try {
      quality = nextQuality(quality, frameMs);
      if (quality.fallback) {
        stop();
        failed = true;
        options.onFallback('slow');
        return;
      }
      if (renderer.getPixelRatio() !== quality.ratio) {
        renderer.setPixelRatio(quality.ratio);
        renderer.setSize(width, height, false);
      }
      clock += dt;
      if (story < 0.5) tapClock += dt;
      update(dt);
      renderer.render(scene, camera);
    } catch {
      stop();
      failed = true;
      options.onFallback('error');
      return;
    }
    if (!first) {
      first = true;
      options.onFirstFrame();
    }
    raf = requestAnimationFrame(tick);
  };

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function start() {
    if (running || disposed || failed) return;
    running = true;
    last = 0;
    raf = requestAnimationFrame(tick);
  }

  const engine: HomeEngine = {
    setStory(position) {
      story = Number.isFinite(position) ? position : 0;
    },
    setActive(active) {
      if (active) start();
      else stop();
    },
    resize(w, h) {
      width = Math.max(1, Math.round(w));
      height = Math.max(1, Math.round(h));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const t = Math.tan(MathUtils.degToRad(FOV / 2));
      const distance = Math.max(FRAME_HEIGHT / 2 / t, FRAME_WIDTH / 2 / (t * camera.aspect));
      camera.position.set(LOOK_AT.x, LOOK_AT.y, distance);
      camera.lookAt(LOOK_AT);
      camera.updateProjectionMatrix();
    },
    dispose() {
      if (disposed) return;
      stop();
      disposed = true;
      if (options.finePointer) {
        window.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerout', onPointerOut);
        window.removeEventListener('blur', onBlur);
      }
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onDrag);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('lostpointercapture', onUp);
      canvas.removeEventListener('webglcontextlost', onLost);
      objects.dispose();
      // dispose() first removes three's own context-lost listener, so the forced loss below logs nothing.
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  engine.resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
  start();
  return engine;
}
