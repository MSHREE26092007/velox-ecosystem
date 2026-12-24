// The objects of the 3D scene: the phone, the Velox card, the NFC waves, the data stream, dust and lights.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Shape,
  ShapeGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type Material,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { createScreenMaterial, type ScreenMaterial } from './screenMaterial';
import { OWNER, type ScreenId } from './screens';
import {
  backMarkTexture,
  badgeTexture,
  cardFaceTexture,
  dotTexture,
  glareTexture,
  leadTexture,
  ringTexture,
  screenTexture,
  tileTexture,
  walletFaceTexture,
} from './textures';

export const PHONE = { width: 1.42, height: 2.95, depth: 0.16, corner: 0.175 } as const;
export const SCREEN = { inset: 0.045, corner: 0.13 } as const;
export const CARD = { width: 1.71, height: 1.08, depth: 0.03, corner: 0.075 } as const;
/** Where the card meets the phone, in phone space: the middle of its top edge, on the front. */
export const CONTACT = new Vector3(0, PHONE.height / 2 - 0.02, PHONE.depth / 2);
/** The centre of the screen, just in front of the glass. */
export const SCREEN_CENTRE = new Vector3(0, 0, PHONE.depth / 2 + 0.01);
/** The path a visitor's details take into the phone in the leads step: start, control point and end. */
export const LEAD_PATH = [new Vector3(-1.15, 0.6, 0.8), new Vector3(-0.95, 1.2, 1.0), new Vector3(0, 0.32, 0.12)] as const;

const EMERALD = '#10b981';
const MINT = '#6ee7b7';

function roundedRect(width: number, height: number, radius: number): Shape {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  const shape = new Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.absarc(x + width - r, y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x + width, y + height - r);
  shape.absarc(x + width - r, y + height - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x + r, y + height);
  shape.absarc(x + r, y + height - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** A flat rounded rectangle whose UVs run 0..1 across it. */
function roundedPlane(width: number, height: number, radius: number): ShapeGeometry {
  const geometry = new ShapeGeometry(roundedRect(width, height, radius), 12);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** A rounded slab with bevelled edges, centred on the origin. Group 0 is the front and back, group 1 the sides. */
function slab(width: number, height: number, depth: number, corner: number, bevel: number, curveSegments: number): BufferGeometry {
  const core = depth - bevel * 2;
  const geometry = new ExtrudeGeometry(roundedRect(width - bevel * 2, height - bevel * 2, Math.max(0.002, corner - bevel)), {
    depth: core,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments,
  });
  geometry.translate(0, 0, -core / 2);
  return toCreasedNormals(geometry, Math.PI / 5);
}

/** Which way the data stream flows: from the top of the phone where a card taps, or along the lead's path. */
export type StreamPath = 'tap' | 'lead';
export type StreamParticles = { points: Points; update(progress: number, path?: StreamPath): void };
/** Fades a group of objects in and out as a whole (0 hides it). */
export type Fade = (alpha: number) => void;
export type DustParticles = { points: Points; update(seconds: number): void };

export type SceneObjects = {
  /** Everything that floats and turns together: the phone, the card, the waves and the stream. */
  rig: Group;
  phone: Group;
  card: Group;
  cardHalo: Sprite;
  rings: Sprite[];
  stream: StreamParticles;
  dust: DustParticles;
  glare: Mesh;
  backGlow: Sprite;
  screen: ScreenMaterial;
  /** The texture of a phone screen, drawn when first needed. */
  screenTexture(id: ScreenId): Texture;
  /** Fades the Velox card (its halo is set by the engine). */
  fadeCard: Fade;
  /** The extras of the story steps. */
  tiles: Group[];
  fadeTiles: Fade[];
  lead: Group;
  fadeLead: Fade;
  wallet: Group;
  walletHalo: Sprite;
  fadeWallet: Fade;
  orbits: Group[];
  beads: Sprite[];
  fadeOrbits: Fade;
  avatars: Sprite[];
  fadeAvatars: Fade[];
  dispose(): void;
};

/** Remembers the opacity of every material under `root` (sprites in `skip` excepted) so the whole can be faded. */
function fader(root: Object3D, skip: Object3D[] = []): Fade {
  const materials: Array<[Material, number]> = [];
  root.traverse((object) => {
    if (skip.includes(object)) return;
    const holder = object as Object3D & { material?: Material | Material[] };
    if (!holder.material) return;
    for (const material of [holder.material].flat()) {
      if (materials.some(([known]) => known === material)) continue;
      material.transparent = true;
      materials.push([material, material.opacity]);
    }
  });
  return (alpha) => {
    const a = Math.min(1, Math.max(0, alpha));
    root.visible = a > 0.002;
    for (const [material, base] of materials) material.opacity = base * a;
  };
}

function createStream(count: number, dot: Texture): StreamParticles {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  const material = new PointsMaterial({
    size: 0.2,
    map: dot,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  // Each particle has its own delay, sideways drift and brightness.
  const delay = new Float32Array(count);
  const drift = new Float32Array(count * 2);
  const glow = new Float32Array(count);
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    delay[i] = random() * 0.42;
    drift[i * 2] = (random() - 0.5) * 0.5;
    drift[i * 2 + 1] = (random() - 0.5) * 0.3;
    glow[i] = 0.55 + random() * 0.45;
  }
  const paths: Record<StreamPath, readonly [Vector3, Vector3, Vector3]> = {
    tap: [CONTACT.clone().add(new Vector3(0, 0.02, 0.06)), new Vector3(0, 1.05, 0.95), SCREEN_CENTRE.clone().add(new Vector3(0, 0.25, 0))],
    lead: LEAD_PATH,
  };
  const mint = new Color(MINT);
  const white = new Color('#ffffff');
  const tint = new Color();
  const update = (progress: number, path: StreamPath = 'tap') => {
    const [from, via, to] = paths[path];
    for (let i = 0; i < count; i += 1) {
      const u = progress < 0 ? -1 : Math.min(1.2, progress * 1.45 - delay[i]);
      const live = u > 0 && u < 1;
      const t = live ? u : 0;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      const spread = Math.sin(Math.PI * t);
      positions[i * 3] = a * from.x + b * via.x + c * to.x + drift[i * 2] * spread;
      positions[i * 3 + 1] = a * from.y + b * via.y + c * to.y;
      positions[i * 3 + 2] = a * from.z + b * via.z + c * to.z + drift[i * 2 + 1] * spread;
      const brightness = live ? Math.sin(Math.PI * t) * glow[i] : 0;
      tint.copy(mint).lerp(white, t * 0.6).multiplyScalar(brightness);
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  };
  update(-1);
  return { points, update };
}

function createDust(count: number, dot: Texture): DustParticles {
  const positions = new Float32Array(count * 3);
  const base = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  let seed = 23;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    base[i * 3] = (random() - 0.5) * 6.4;
    base[i * 3 + 1] = (random() - 0.5) * 5;
    base[i * 3 + 2] = -2.4 + random() * 3.4;
    speed[i] = 0.04 + random() * 0.1;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const material = new PointsMaterial({
    size: 0.075,
    map: dot,
    color: MINT,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    blending: AdditiveBlending,
    toneMapped: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  const update = (seconds: number) => {
    for (let i = 0; i < count; i += 1) {
      const rise = (base[i * 3 + 1] + 2.5 + seconds * speed[i]) % 5;
      positions[i * 3] = base[i * 3] + Math.sin(seconds * 0.3 + i) * 0.08;
      positions[i * 3 + 1] = rise - 2.5;
      positions[i * 3 + 2] = base[i * 3 + 2];
    }
    geometry.attributes.position.needsUpdate = true;
  };
  update(0);
  return { points, update };
}

export function createObjects(renderer: WebGLRenderer, scene: Scene, options: { coarse: boolean }): SceneObjects {
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const dot = dotTexture();
  const ring = ringTexture();
  const glareMap = glareTexture();
  const backMark = backMarkTexture();
  const cardFace = cardFaceTexture(anisotropy);

  // Light: a soft studio environment, a white key light and an emerald rim from behind.
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  scene.environment = environment;
  scene.environmentIntensity = 0.55;
  const key = new DirectionalLight('#ffffff', 1.3);
  key.position.set(-3, 4, 5);
  const rim = new DirectionalLight('#34d399', 2.4);
  rim.position.set(4, 1.5, -4);
  scene.add(key, rim);

  const rig = new Group();

  // The phone
  const phone = new Group();
  const glass = new MeshStandardMaterial({ color: '#050507', metalness: 0.35, roughness: 0.25 });
  const frame = new MeshStandardMaterial({ color: '#1d2124', metalness: 0.9, roughness: 0.32 });
  const body = new Mesh(slab(PHONE.width, PHONE.height, PHONE.depth, PHONE.corner, 0.035, 14), [glass, frame]);
  phone.add(body);
  const buttons: Array<[number, number, number]> = [
    [-1, 0.78, 0.2],
    [-1, 0.5, 0.2],
    [1, 0.62, 0.34],
  ];
  for (const [side, y, length] of buttons) {
    const button = new Mesh(slab(0.05, length, 0.06, 0.02, 0.01, 4), frame);
    button.rotation.y = Math.PI / 2;
    button.position.set(side * (PHONE.width / 2 + 0.008), y, 0);
    phone.add(button);
  }
  const screen = createScreenMaterial();
  const screenShape = roundedPlane(PHONE.width - SCREEN.inset * 2, PHONE.height - SCREEN.inset * 2, SCREEN.corner);
  const screenMesh = new Mesh(screenShape, screen.material);
  screenMesh.position.z = PHONE.depth / 2 + 0.0015;
  phone.add(screenMesh);
  const glare = new Mesh(
    screenShape,
    new MeshBasicMaterial({ map: glareMap, transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  glare.position.z = PHONE.depth / 2 + 0.003;
  phone.add(glare);
  const mark = new Mesh(
    roundedPlane(PHONE.width - 0.1, PHONE.height - 0.1, 0.12),
    new MeshBasicMaterial({ map: backMark, color: EMERALD, transparent: true, blending: AdditiveBlending, depthWrite: false }),
  );
  mark.rotation.y = Math.PI;
  mark.position.z = -PHONE.depth / 2 - 0.002;
  phone.add(mark);
  rig.add(phone);

  // The Velox card
  const card = new Group();
  const cardBack = new MeshStandardMaterial({ color: '#0b0b0d', metalness: 0.3, roughness: 0.55 });
  const cardEdge = new MeshStandardMaterial({ color: '#064e3b', emissive: EMERALD, emissiveIntensity: 1.6, metalness: 0.2, roughness: 0.4 });
  card.add(new Mesh(slab(CARD.width, CARD.height, CARD.depth, CARD.corner, 0.006, 10), [cardBack, cardEdge]));
  const face = new Mesh(
    roundedPlane(CARD.width - 0.014, CARD.height - 0.014, CARD.corner - 0.007),
    new MeshStandardMaterial({ map: cardFace, metalness: 0.35, roughness: 0.5 }),
  );
  face.position.z = CARD.depth / 2 + 0.0008;
  card.add(face);
  const cardHalo = new Sprite(
    new SpriteMaterial({ map: dot, color: EMERALD, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }),
  );
  cardHalo.scale.set(3, 2.2, 1);
  cardHalo.position.z = -0.1;
  card.add(cardHalo);
  rig.add(card);

  // The NFC waves
  const rings: Sprite[] = [];
  for (let i = 0; i < 3; i += 1) {
    const sprite = new Sprite(
      new SpriteMaterial({ map: ring, color: MINT, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
    );
    sprite.position.copy(CONTACT).add(new Vector3(0, 0, 0.05));
    sprite.visible = false;
    rings.push(sprite);
    rig.add(sprite);
  }

  const stream = createStream(options.coarse ? 36 : 60, dot);
  rig.add(stream.points);

  // The extras of the story steps. Each starts hidden; the engine fades it in at its step.
  const extraTextures: Texture[] = [];
  const track = <T extends Texture>(texture: T): T => {
    extraTextures.push(texture);
    return texture;
  };

  // catalog: three product tiles beside the phone
  const tileGeometry = roundedPlane(0.7, 0.7 * (520 / 420), 0.07);
  const tiles: Group[] = [];
  for (let i = 0; i < 3; i += 1) {
    const tile = new Group();
    tile.add(
      new Mesh(tileGeometry, new MeshBasicMaterial({ map: track(tileTexture(i, anisotropy)), transparent: true, toneMapped: false })),
    );
    const shine = new Sprite(
      new SpriteMaterial({ map: dot, color: EMERALD, transparent: true, opacity: 0.25, blending: AdditiveBlending, depthWrite: false }),
    );
    shine.scale.set(1.45, 1.65, 1);
    shine.position.z = -0.05;
    tile.add(shine);
    tiles.push(tile);
    rig.add(tile);
  }

  // leads: a visitor's card that flies into the screen
  const lead = new Group();
  lead.add(
    new Mesh(
      roundedPlane(0.9, 0.9 * (200 / 560), 0.07),
      new MeshBasicMaterial({ map: track(leadTexture(anisotropy)), transparent: true, toneMapped: false }),
    ),
  );
  rig.add(lead);

  // pay: an emerald Velox Pay wallet card
  const wallet = new Group();
  const walletBack = new MeshStandardMaterial({ color: '#04362a', metalness: 0.3, roughness: 0.45 });
  const walletEdge = new MeshStandardMaterial({ color: '#065f46', emissive: MINT, emissiveIntensity: 1.2, metalness: 0.2, roughness: 0.4 });
  wallet.add(new Mesh(slab(CARD.width, CARD.height, CARD.depth, CARD.corner, 0.006, 10), [walletBack, walletEdge]));
  const walletFace = new Mesh(
    roundedPlane(CARD.width - 0.014, CARD.height - 0.014, CARD.corner - 0.007),
    new MeshStandardMaterial({ map: track(walletFaceTexture(anisotropy)), metalness: 0.25, roughness: 0.45 }),
  );
  walletFace.position.z = CARD.depth / 2 + 0.0008;
  wallet.add(walletFace);
  const walletHalo = new Sprite(
    new SpriteMaterial({ map: dot, color: EMERALD, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false }),
  );
  walletHalo.scale.set(3, 2.2, 1);
  walletHalo.position.z = -0.1;
  wallet.add(walletHalo);
  rig.add(wallet);

  // workspace: two thin emerald rings around the phone, each with a bead of light
  const orbitHolder = new Group();
  const orbits: Group[] = [];
  const beads: Sprite[] = [];
  const orbitShapes: Array<[number, number, number]> = [
    [1.06, 0.32, 0.12],
    [1.24, -0.42, -0.5],
  ];
  for (const [radius, tilt, roll] of orbitShapes) {
    const pivot = new Group();
    const loop = new Mesh(
      new TorusGeometry(radius, 0.007, 6, 192),
      new MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    loop.rotation.set(Math.PI / 2 + tilt, 0, roll);
    const bead = new Sprite(
      new SpriteMaterial({ map: dot, color: MINT, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false }),
    );
    bead.scale.set(0.16, 0.16, 1);
    bead.position.set(radius, 0, 0);
    bead.userData.radius = radius;
    loop.add(bead);
    pivot.add(loop);
    orbitHolder.add(pivot);
    orbits.push(pivot);
    beads.push(bead);
  }
  rig.add(orbitHolder);

  // search: four founders' initials orbiting the phone
  const founders: Array<[string, boolean]> = [
    [OWNER.initials, true],
    ['VR', false],
    ['AI', false],
    ['PN', false],
  ];
  const avatars = founders.map(([initials, highlight]) => {
    const sprite = new Sprite(new SpriteMaterial({ map: track(badgeTexture(initials, highlight)), transparent: true, depthWrite: false }));
    sprite.scale.set(0.44, 0.44, 1);
    rig.add(sprite);
    return sprite;
  });

  const fadeCard = fader(card, [cardHalo]);
  const fadeTiles = tiles.map((tile) => fader(tile));
  const fadeLead = fader(lead);
  const fadeWallet = fader(wallet, [walletHalo]);
  const fadeOrbits = fader(orbitHolder);
  const fadeAvatars = avatars.map((avatar) => fader(avatar));
  for (const fade of [...fadeTiles, fadeLead, fadeWallet, fadeOrbits, ...fadeAvatars]) fade(0);
  scene.add(rig);

  const dust = createDust(options.coarse ? 60 : 120, dot);
  scene.add(dust.points);

  const backGlow = new Sprite(
    new SpriteMaterial({ map: dot, color: EMERALD, transparent: true, opacity: 0.2, blending: AdditiveBlending, depthWrite: false }),
  );
  backGlow.scale.set(6.5, 6.5, 1);
  backGlow.position.set(0, 0.1, -1.8);
  scene.add(backGlow);

  // Screens are drawn when first needed; a few are kept.
  const screens = new Map<ScreenId, Texture>();
  const screenTextureFor = (id: ScreenId): Texture => {
    const cached = screens.get(id);
    if (cached) {
      screens.delete(id);
      screens.set(id, cached);
      return cached;
    }
    const created = screenTexture(id, anisotropy);
    screens.set(id, created);
    while (screens.size > 5) {
      const [oldest, texture] = screens.entries().next().value as [ScreenId, Texture];
      screens.delete(oldest);
      texture.dispose();
    }
    return created;
  };

  const dispose = () => {
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<Material>();
    scene.traverse((object: Object3D) => {
      const holder = object as Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };
      if (holder.geometry) geometries.add(holder.geometry);
      if (holder.material) for (const material of [holder.material].flat()) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    for (const texture of [dot, ring, glareMap, backMark, cardFace, environment, ...extraTextures, ...screens.values()]) texture.dispose();
    screens.clear();
    scene.clear();
    scene.environment = null;
  };

  return {
    rig,
    phone,
    card,
    cardHalo,
    rings,
    stream,
    dust,
    glare,
    backGlow,
    screen,
    screenTexture: screenTextureFor,
    fadeCard,
    tiles,
    fadeTiles,
    lead,
    fadeLead,
    wallet,
    walletHalo,
    fadeWallet,
    orbits,
    beads,
    fadeOrbits,
    avatars,
    fadeAvatars,
    dispose,
  };
}
