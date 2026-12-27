// The home page's 3D scene: a phone that floats and turns, a Velox card that taps it, and the feature story the
// phone walks through as the page scrolls. HomeStory loads this module with import(), so three.js is not part of
// the page's first download.
import {
  ACESFilmicToneMapping,
  Euler,
  MathUtils,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type PointsMaterial,
} from 'three';
import { CARD, CONTACT, LEAD_PATH, createObjects, type SceneObjects } from './objects';
import { poseAt, type Pose } from './poses';
import { initialQuality, nextQuality, rested } from './quality';
import type { ScreenId } from './screens';
import { stepAt, type StoryStep } from './story';
import { LOOP_SECONDS, passes, TAP_SECONDS, tapFrame, type TapFrame } from './timeline';

export type FallbackReason = 'slow' | 'lost' | 'error';

export type EngineOptions = {
  coarse: boolean;
  finePointer: boolean;
  onFirstFrame(): void;
  onFallback(reason: FallbackReason): void;
  /** Asked before giving up as too slow. True when something else on the page was turned off, so it is worth going on. */
  shedLoad?(): boolean;
  /** A card touches the phone, and can be seen doing so. */
  onTap?(): void;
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

/** From this story position on, the phone shows the feature story instead of the opening loop. */
const STORY_START = 0.5;
const SWEEP_SECONDS = 0.7;
const POSE_DAMPING = 6;
// The wallet card taps once on entering the pay step: the opening loop's timing, from just before the card
// leaves until it is back at rest.
const PAY_START = 0.45;
const PAY_END = 3.8;
// The visitor's card flies into the phone on entering the leads step, then again every few seconds.
const LEAD_FLIGHT = 1.6;
const LEAD_CYCLE = 4.5;

// The cards at rest, beside and behind the phone, and touching its top: the bottom edge on the phone's top edge.
const CONTACT_TILT = -0.75;
const REST_POSITION = new Vector3(0.72, 0.88, -1.05);
const REST_TURN = new Quaternion().setFromEuler(new Euler(-0.1, -0.5, 0.22));
const WALLET_REST = new Vector3(0.95, 0.32, -0.55);
const WALLET_TURN = new Quaternion().setFromEuler(new Euler(0.06, -0.6, 0.16));
const CONTACT_TURN = new Quaternion().setFromEuler(new Euler(CONTACT_TILT, 0, 0.05));
const CONTACT_POSITION = CONTACT.clone().add(
  new Vector3(0, (CARD.height / 2) * Math.cos(CONTACT_TILT), (CARD.height / 2) * Math.sin(CONTACT_TILT)),
);
const ARC = new Vector3(0.2, 0.42, 0.6);

// The catalog's product tiles, beside the phone on the left.
const TILE_PLACES: ReadonlyArray<readonly [Vector3, Euler]> = [
  [new Vector3(-1.06, 0.8, 0.35), new Euler(0.04, 0.42, 0.05)],
  [new Vector3(-1.3, -0.08, 0.1), new Euler(-0.02, 0.48, -0.03)],
  [new Vector3(-1.0, -0.94, 0.42), new Euler(-0.05, 0.38, 0.04)],
];

const POSE_KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'scale'] as const;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const screenFor = (step: StoryStep): ScreenId => (step === 'hero' ? 'profile' : step);
/** How strongly a step's extra shows: 1 at its step, 0 from two thirds of a step away. */
const weight = (position: number, index: number) => Math.max(0, 1 - 1.5 * Math.abs(position - index));
const quadratic = (out: Vector3, [a, b, c]: readonly [Vector3, Vector3, Vector3], t: number) =>
  out.set(
    (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * b.x + t * t * c.x,
    (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * b.y + t * t * c.y,
    (1 - t) * (1 - t) * a.z + 2 * (1 - t) * t * b.z + t * t * c.z,
  );

/** Moves a card along its arc from rest (0) to touching the top of the phone (1). */
function placeCard(card: Object3D, rest: Vector3, turn: Quaternion, travel: number): void {
  card.position.lerpVectors(rest, CONTACT_POSITION, travel).addScaledVector(ARC, Math.sin(Math.PI * travel));
  card.quaternion.slerpQuaternions(turn, CONTACT_TURN, travel);
}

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
  let objects: SceneObjects;
  try {
    objects = createObjects(renderer, scene, { coarse: options.coarse });
    objects.screen.setTextures(objects.screenTexture('idle'), objects.screenTexture('profile'));
  } catch (error) {
    // Free the context the renderer already holds before giving up.
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  canvas.style.touchAction = 'pan-y';

  let width = 1;
  let height = 1;
  let raf = 0;
  let running = false;
  let disposed = false;
  let failed = false;
  let first = false;
  let last = 0;
  let clock = 0;

  // The opening loop and the story.
  let story = 0;
  let inStory = false;
  let step: StoryStep = 'hero';
  let tapClock = 0;
  let tapCard = 0;
  let sweepFrom: ScreenId = 'idle';
  let sweepTo: ScreenId = 'idle';
  let sweep = 1;
  let wake = 0.35;
  let payClock = PAY_END;
  let leadClock = LEAD_FLIGHT;
  const pose: Pose = { ...poseAt(0) };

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

  const glareMap = (objects.glare.material as { map?: { offset: { x: number } } }).map;
  const streamMaterial = objects.stream.points.material as PointsMaterial;
  const leadPosition = new Vector3();

  /** The screen the phone mostly shows right now. */
  const shownScreen = (loop: TapFrame): ScreenId => {
    if (sweep < 1) return easeInOut(sweep) >= 0.5 ? sweepTo : sweepFrom;
    if (inStory) return sweepTo;
    return loop.reveal >= 0.5 ? 'profile' : 'idle';
  };
  const startSweep = (from: ScreenId, to: ScreenId) => {
    sweepFrom = from;
    sweepTo = to;
    sweep = from === to ? 1 : 0;
  };
  const enterStep = (next: StoryStep, shown: ScreenId) => {
    step = next;
    startSweep(shown, screenFor(next));
    if (next === 'pay') payClock = PAY_START;
    if (next === 'leads') leadClock = 0;
  };

  const update = (dt: number) => {
    // The opening loop runs above STORY_START; below it the phone walks through the story.
    const wantStory = story >= STORY_START;
    if (wantStory !== inStory) {
      const shown = shownScreen(tapFrame(tapClock));
      inStory = wantStory;
      if (inStory) {
        enterStep(stepAt(story), shown);
      } else {
        // Back at the top: the screen sweeps back to the lock screen and the loop starts again from 0 s.
        step = 'hero';
        tapClock = 0;
        startSweep(shown, 'idle');
      }
    } else if (inStory && stepAt(story) !== step) {
      enterStep(stepAt(story), shownScreen(tapFrame(tapClock)));
    }
    if (!inStory) {
      if (passes(TAP_SECONDS, LOOP_SECONDS, tapClock, tapClock + dt)) options.onTap?.();
      tapClock += dt;
    }
    if (sweep < 1) sweep = Math.min(1, sweep + dt / SWEEP_SECONDS);
    const loop = tapFrame(tapClock);

    // The phone's pose for the story position, with the pointer, drag and idle motion on top.
    const target = poseAt(story);
    const follow = 1 - Math.exp(-dt * POSE_DAMPING);
    for (const key of POSE_KEYS) pose[key] += (target[key] - pose[key]) * follow;
    const ease = 1 - Math.exp(-dt * 4);
    tiltYaw += (pointerX * MAX_TILT_YAW - tiltYaw) * ease;
    tiltPitch += (pointerY * MAX_TILT_PITCH - tiltPitch) * ease;
    if (!dragging) dragYaw *= Math.exp(-dt * 3);
    const sway = Math.sin((clock / SWAY_SECONDS) * Math.PI * 2) * SWAY;
    const yaw = sway + tiltYaw + dragYaw;

    // pay: the wallet card's one tap
    const wPay = weight(story, 4);
    const payShows = Math.min(1, wPay * 2);
    if (inStory) {
      const next = Math.min(PAY_END, payClock + dt);
      if (payShows >= 0.5 && passes(TAP_SECONDS, LOOP_SECONDS, payClock, next)) options.onTap?.();
      payClock = next;
    }
    const pay = tapFrame(payClock);
    const bump = inStory ? pay.bump * payShows : loop.bump;

    const float = Math.sin((clock / FLOAT_SECONDS) * Math.PI * 2) * FLOAT;
    objects.rig.position.set(pose.x, pose.y + float, pose.z - 0.06 * bump);
    objects.rig.rotation.set(pose.rx + tiltPitch, pose.ry + yaw, pose.rz);
    objects.rig.scale.setScalar(pose.scale);

    // The Velox card taps in the loop, eases back to rest in the story and fades out after the contact step.
    tapCard = inStory ? tapCard * Math.exp(-dt * 5) : loop.card;
    placeCard(objects.card, REST_POSITION, REST_TURN, tapCard);
    const cardShows = story <= 1 ? 1 : weight(story, 1);
    objects.fadeCard(cardShows);
    objects.cardHalo.material.opacity = (0.22 + 0.12 * tapCard + 0.6 * (inStory ? 0 : loop.bump)) * cardShows;

    placeCard(objects.wallet, WALLET_REST, WALLET_TURN, pay.card);
    objects.fadeWallet(wPay);
    objects.walletHalo.material.opacity = (0.2 + 0.15 * pay.card + 0.6 * pay.bump) * wPay;

    const waves = inStory ? pay.waves : loop.waves;
    const waveShows = inStory ? payShows : 1;
    waves.forEach((progress, i) => {
      const ring = objects.rings[i];
      ring.visible = progress >= 0 && waveShows > 0;
      if (!ring.visible) return;
      const size = 0.35 + progress * 2.6;
      ring.scale.set(size, size, 1);
      ring.material.opacity = Math.pow(1 - progress, 1.6) * 0.9 * waveShows;
    });

    // leads: a visitor's card flies along its path into the screen, trailed by a short data stream
    const wLead = weight(story, 3);
    if (inStory) leadClock += dt;
    const flight = leadClock % LEAD_CYCLE;
    const u = flight / LEAD_FLIGHT;
    if (wLead > 0 && u < 1) {
      const e = easeInOut(u);
      quadratic(leadPosition, LEAD_PATH, e);
      objects.lead.position.copy(leadPosition);
      objects.lead.rotation.set(0, 0.45 * (1 - e), 0.06 * (1 - e));
      objects.lead.scale.setScalar(1.05 - 0.78 * Math.pow(e, 2.2));
      objects.fadeLead(wLead * Math.min(1, u / 0.12) * (1 - smooth(0.78, 1, u)));
    } else {
      objects.fadeLead(0);
    }
    if (!inStory) {
      streamMaterial.opacity = 1;
      objects.stream.update(loop.stream, 'tap');
    } else if (wLead > wPay) {
      streamMaterial.opacity = Math.min(1, wLead * 2);
      objects.stream.update(flight >= 0.25 && flight <= 2.1 ? (flight - 0.25) / 1.4 : -1, 'lead');
    } else {
      streamMaterial.opacity = payShows;
      objects.stream.update(wPay > 0 ? pay.stream : -1, 'tap');
    }

    // catalog: three product tiles slide out to the left of the phone, one after another
    const wTiles = weight(story, 2);
    objects.tiles.forEach((tile, i) => {
      const [place, turn] = TILE_PLACES[i];
      const out = easeOut(clamp(wTiles * 1.2 - i * 0.1, 0, 1));
      tile.position.set(place.x * (0.35 + 0.65 * out), place.y + Math.sin(clock * 1.1 + i * 2.1) * 0.035, place.z - 0.25 * (1 - out));
      tile.rotation.set(turn.x, turn.y, turn.z + Math.sin(clock * 0.8 + i) * 0.02);
      objects.fadeTiles[i](out);
    });

    // workspace, location, vault, security & standee: reuse the two orbiting rings with zero extra geometry
    const wOrbits = Math.max(
      weight(story, 5),
      weight(story, 7) * 0.65,
      weight(story, 10),
      weight(story, 11),
      weight(story, 12),
    );
    objects.fadeOrbits(wOrbits);
    if (wOrbits > 0) {
      const grow = 0.8 + 0.2 * easeOut(wOrbits);
      objects.orbits[0].rotation.y = clock * 0.35;
      objects.orbits[1].rotation.y = 1.3 - clock * 0.27;
      for (const orbit of objects.orbits) orbit.scale.setScalar(grow);
      objects.beads.forEach((bead, i) => {
        const radius = bead.userData.radius as number;
        const angle = clock * (1.1 + i * 0.35) + i * 2;
        bead.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      });
    }

    // search & network: four founders orbit the phone
    const wFounders = Math.max(weight(story, 6), weight(story, 8));
    objects.avatars.forEach((avatar, i) => {
      const appear = easeOut(clamp(wFounders * 1.25 - i * 0.08, 0, 1));
      const angle = clock * 0.42 + (i * Math.PI) / 2;
      const reach = 0.8 + 0.2 * appear;
      avatar.position.set(Math.cos(angle) * 1.2 * reach, 0.1 + Math.sin(angle) * 1.72 * reach, -0.3 + Math.sin(angle + 0.6) * 0.25);
      objects.fadeAvatars[i](appear);
    });

    // The screen: the story's sweep between steps, or the loop's reveal of the profile.
    if (inStory || sweep < 1) {
      objects.screen.setTextures(objects.screenTexture(sweepFrom), objects.screenTexture(sweepTo));
      objects.screen.setReveal(easeInOut(sweep));
    } else {
      objects.screen.setTextures(objects.screenTexture('idle'), objects.screenTexture('profile'));
      objects.screen.setReveal(loop.reveal);
    }
    const loopWake = 0.35 + 0.65 * Math.max(loop.stream >= 0 ? Math.min(1, loop.stream * 3) : 0, Math.min(1, loop.reveal * 4));
    wake += ((inStory ? 1 : loopWake) - wake) * (1 - Math.exp(-dt * 5));
    objects.screen.setWake(wake);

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
      if (quality.fallback && options.shedLoad?.()) quality = rested(quality);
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
