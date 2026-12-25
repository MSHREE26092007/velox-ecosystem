import {
  ACESFilmicToneMapping,
  DirectionalLight,
  MathUtils,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
  type Material,
  type Mesh,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { passes } from './timeline';
import { LOOP_SECONDS, nextClock, WORKFLOW_TAPS, WORKFLOWS } from './workflow-beats';
import { buildWorkflow, type WorkflowScene } from './workflow-scenes';

// Draws the workflow in view on a small canvas of its own, which the page lays over the space under that chapter's
// text. It draws nothing while no workflow is in view.

export type WorkflowEngine = {
  /** Which workflow to draw (-1 for none), and how strongly, from 0 to 1. */
  show(index: number, opacity: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
};

export type WorkflowEngineOptions = {
  coarse: boolean;
  /** Drawing failed or the browser took the 3D context away; nothing is drawn any more. */
  onFail(): void;
  /** A card touches a phone or a terminal, and can be seen doing so. */
  onTap?(): void;
};

const FOV = 30;
/** What the camera frames: a whole workflow with a little air around it. */
const FRAME = { width: 3.36, height: 1.9 } as const;
const LOOK_AT = new Vector3(0, 0.64, 0);
/** Seen from a little above, and beside the big phone from a little to the right. */
const PITCH = 0.27;
const TURN = 0.14;

export function createWorkflowEngine(canvas: HTMLCanvasElement, options: WorkflowEngineOptions): WorkflowEngine {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(MathUtils.clamp(window.devicePixelRatio || 1, 1, options.coarse ? 1.75 : 2));

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.8;
  const key = new DirectionalLight('#ffffff', 1.6);
  key.position.set(-2, 4, 5);
  const rim = new DirectionalLight('#34d399', 2.4);
  rim.position.set(3, 2, -4);
  scene.add(key, rim);

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  const built = new Map<number, WorkflowScene>();
  let index = -1;
  let opacity = 0;
  let clock = 0;
  let last = 0;
  let raf = 0;
  let stopped = false;

  /** A workflow is built when it is first needed: its faces take a moment to draw. */
  const need = (i: number): WorkflowScene => {
    let workflow = built.get(i);
    if (!workflow) {
      workflow = buildWorkflow(WORKFLOWS[i]);
      workflow.root.visible = false;
      built.set(i, workflow);
      scene.add(workflow.root);
    }
    return workflow;
  };

  /** Builds a workflow ahead of time and hands its faces to the graphics card, so it starts without a hitch. */
  const prepare = (i: number) => {
    if (i >= WORKFLOWS.length || built.has(i)) return;
    need(i).root.traverse((node) => {
      const own = (node as Mesh).material as Material | Material[] | undefined;
      for (const material of own ? (Array.isArray(own) ? own : [own]) : []) {
        const { map } = material as Material & { map?: Texture | null };
        if (map) renderer.initTexture(map);
      }
    });
  };

  const fail = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    options.onFail();
  };

  const tick = (now: number) => {
    raf = 0;
    if (stopped || index < 0) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    try {
      const before = clock;
      clock = nextClock(clock, opacity, dt);
      const tap = WORKFLOW_TAPS[WORKFLOWS[index]];
      if (tap !== undefined && opacity >= 0.5 && passes(tap * LOOP_SECONDS, LOOP_SECONDS, before, clock)) options.onTap?.();
      need(index).play((clock / LOOP_SECONDS) % 1, clock);
      renderer.render(scene, camera);
      canvas.dataset.drawn = WORKFLOWS[index];
      // Get the next one ready while this one is being watched.
      if (clock > 1) prepare(index + 1);
    } catch {
      fail();
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  const onLost = () => fail();
  canvas.addEventListener('webglcontextlost', onLost);

  const engine: WorkflowEngine = {
    show(nextIndex, nextOpacity) {
      if (stopped) return;
      opacity = nextIndex < 0 ? 0 : nextOpacity;
      canvas.style.opacity = opacity.toFixed(3);
      if (nextIndex !== index) {
        const before = built.get(index);
        if (before) before.root.visible = false;
        index = nextIndex;
        clock = 0;
        last = 0;
        try {
          if (index >= 0) need(index).root.visible = true;
        } catch {
          fail();
          return;
        }
      }
      if (index >= 0 && !raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    },
    resize(width, height) {
      if (stopped || !(width > 0) || !(height > 0)) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const t = Math.tan(MathUtils.degToRad(FOV / 2));
      const distance = Math.max(FRAME.height / 2 / t, FRAME.width / 2 / (t * camera.aspect)) + 0.3;
      const turn = window.innerWidth >= 768 ? TURN : 0;
      camera.position
        .set(Math.sin(turn) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(turn) * Math.cos(PITCH))
        .multiplyScalar(distance)
        .add(LOOK_AT);
      camera.lookAt(LOOK_AT);
      camera.updateProjectionMatrix();
    },
    dispose() {
      stopped = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', onLost);
      scene.traverse((node) => {
        const mesh = node as Mesh;
        mesh.geometry?.dispose();
        const own = mesh.material as Material | Material[] | undefined;
        for (const material of own ? (Array.isArray(own) ? own : [own]) : []) {
          for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
          material.dispose();
        }
      });
      environment.dispose();
      // dispose() first removes three's own context-lost listener, so the forced loss below logs nothing.
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  try {
    // The first chapter's workflow is the next thing to come into view.
    prepare(0);
  } catch (error) {
    // Free the context the renderer already holds before giving up.
    engine.dispose();
    throw error;
  }
  return engine;
}
