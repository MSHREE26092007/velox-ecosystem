import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { badgeTexture, cardFaceTexture, leadTexture, ringTexture, tileTexture, walletFaceTexture } from './textures';
import { catalogBeats, contactBeats, leadsBeats, payBeats, ramp, searchBeats, type WorkflowId } from './workflow-beats';
import {
  cubeFace, FOUNDERS, formFace, founderFace, inboxFace, pdfFace, profileFace, quoteFace, receiptFace, shieldFace, terminalFace,
} from './workflow-faces';
import { OWNER } from './screens';

// The six workflows under the home page chapters. Each stands on a slim stage with a glowing line, about 3.1 wide and
// 1.75 high, with the stage's top at y = 0, and plays from left to right.

export type WorkflowScene = {
  root: Group;
  /** Moves everything to `t` (0 to 1) of the play; `clock` is the seconds since it started, for what never stops. */
  play(t: number, clock: number): void;
};

type Play = WorkflowScene['play'];

const EMERALD = '#34d399';
const STAGE_WIDTH = 3.1;
const ANISOTROPY = 4;

/** How solid one part is, from 0 (gone) to 1. */
function setSolid(part: Object3D, amount: number) {
  part.visible = amount > 0.01;
  part.traverse((node) => {
    const own = (node as Mesh).material as Material | Material[] | undefined;
    if (!own) return;
    for (const material of Array.isArray(own) ? own : [own]) {
      const clear = (material.userData.clear ??= material.transparent) as boolean;
      const full = (material.userData.full ??= material.opacity) as number;
      material.transparent = clear || amount < 1;
      material.opacity = full * Math.min(1, amount);
    }
  });
}

type Slab = Group & { face: MeshBasicMaterial };

/** A slab with a drawn face: every phone, paper, panel and card here. */
function slab(width: number, height: number, depth: number, map: Texture, body = '#222a2c'): Slab {
  const face = new MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const front = new Mesh(new PlaneGeometry(width * 0.95, height * 0.965), face);
  front.position.z = depth / 2 + 0.004;
  const block = new Mesh(
    new RoundedBoxGeometry(width, height, depth, 4, 0.06),
    new MeshStandardMaterial({ color: body, metalness: 0.75, roughness: 0.32 }),
  );
  return Object.assign(new Group(), { face }).add(block, front) as Slab;
}

/** Moves a part from one place to another in an arc. */
function fly(part: Object3D, from: Vector3, to: Vector3, lift: number, u: number) {
  const height = Math.sin(Math.PI * u);
  part.position.lerpVectors(from, to, u);
  part.position.y += height * lift;
  part.position.z += height * 0.25;
}

/** Shown while it travels: in at the start, out as it arrives. */
const travelling = (u: number) => Math.min(ramp(0, 0.08, u), 1 - ramp(0.93, 1, u));

/** The little hop of something that just changed. */
const hop = (from: number, t: number) => 1 + 0.05 * Math.sin(Math.PI * ramp(from, from + 0.12, t));

/** The slim stage: a dark slab, a glowing front edge, and lights running along a line from left to right. */
function addStage(root: Group): (clock: number) => void {
  const base = new Mesh(
    new RoundedBoxGeometry(STAGE_WIDTH, 0.06, 0.95, 3, 0.03),
    new MeshStandardMaterial({ color: '#12211c', metalness: 0.55, roughness: 0.4 }),
  );
  base.position.y = -0.03;
  const edge = new Mesh(new BoxGeometry(STAGE_WIDTH - 0.1, 0.012, 0.012), new MeshBasicMaterial({ color: EMERALD, toneMapped: false }));
  edge.position.set(0, -0.004, 0.475);
  const line = new Mesh(new PlaneGeometry(STAGE_WIDTH - 0.35, 0.028), new MeshBasicMaterial({ color: '#0f766e', toneMapped: false }));
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.004, 0.27);
  const lights = [0, 1, 2, 3].map(
    () => new Mesh(new SphereGeometry(0.026, 14, 10), new MeshBasicMaterial({ color: '#a7f3d0', transparent: true, toneMapped: false })),
  );
  root.add(base, edge, line, ...lights);
  return (clock) =>
    lights.forEach((light, i) => {
      const u = (clock * 0.32 + i / 4) % 1;
      light.position.set(-1.35 + u * 2.7, 0.03, 0.27);
      setSolid(light, Math.min(1, u * 8, (1 - u) * 8));
    });
}

/** Contactless waves from a point. */
function addWaves(root: Group, x: number, y: number, z: number): (u: number) => void {
  const map = ringTexture();
  const rings = [0, 1].map(() => new Sprite(new SpriteMaterial({ map, color: EMERALD, transparent: true, depthWrite: false })));
  for (const ring of rings) ring.position.set(x, y, z);
  root.add(...rings);
  return (u) =>
    rings.forEach((ring, i) => {
      const grown = Math.min(1, Math.max(0, u * 1.5 - i * 0.35));
      ring.scale.setScalar(0.2 + grown * 1.1);
      setSolid(ring, grown > 0 ? (1 - grown) * 0.9 : 0);
    });
}

function contact(root: Group): Play {
  const card = slab(1.02, 0.645, 0.03, cardFaceTexture(ANISOTROPY), '#2f3a3a');
  card.rotation.set(0, 0.3, 0.07);
  const [open, saved] = [profileFace(false), profileFace(true)];
  const phone = slab(0.74, 1.5, 0.08, open);
  phone.position.set(1, 0.78, 0);
  phone.rotation.y = -0.3;
  const badge = new Sprite(new SpriteMaterial({ map: badgeTexture(OWNER.initials, true), transparent: true, depthWrite: false }));
  const waves = addWaves(root, -0.62, 0.86, 0.2);
  root.add(card, phone, badge);
  const from = new Vector3(-0.72, 0.9, 0.25);
  const to = new Vector3(0.95, 1.12, 0.3);
  return (t, clock) => {
    const beats = contactBeats(t);
    card.position.set(-1 + beats.tap * 0.14, 0.66 + Math.sin(clock * 1.3) * 0.02, 0);
    waves(beats.wave);
    fly(badge, from, to, 0.42, beats.fly);
    badge.scale.setScalar(0.4 * (1 - 0.25 * beats.fly));
    setSolid(badge, travelling(beats.fly));
    phone.face.map = beats.saved ? saved : open;
    phone.scale.setScalar(hop(0.55, t));
  };
}

function catalog(root: Group): Play {
  const pdf = slab(0.92, 1.22, 0.025, pdfFace('Catalog'), '#d4d4d8');
  pdf.position.set(-1, 0.65, 0);
  pdf.rotation.y = 0.3;
  const faces = [0, 1, 2, 3].map(quoteFace);
  const quote = slab(1.02, 1.35, 0.05, faces[0]);
  quote.position.set(0.98, 0.71, 0);
  quote.rotation.y = -0.3;
  const tiles = [0, 1, 2].map((i) => slab(0.44, 0.545, 0.02, tileTexture(i, ANISOTROPY)));
  root.add(pdf, quote, ...tiles);
  const from = new Vector3(-0.8, 0.8, 0.25);
  const to = new Vector3(0.9, 0.85, 0.28);
  return (t) => {
    const beats = catalogBeats(t);
    tiles.forEach((tile, i) => {
      const u = beats.tiles[i];
      fly(tile, from, to, 0.45, u);
      tile.scale.setScalar(0.7 + 0.45 * Math.sin(Math.PI * u) - 0.2 * u);
      tile.rotation.y = 0.5 - u;
      setSolid(tile, travelling(u));
    });
    quote.face.map = faces[beats.count];
  };
}

function leads(root: Group): Play {
  const [form, sent] = [formFace(false), formFace(true)];
  const phone = slab(0.74, 1.5, 0.08, form);
  phone.position.set(-1.02, 0.78, 0);
  phone.rotation.y = 0.3;
  const [before, after] = [inboxFace(false), inboxFace(true)];
  const inbox = slab(1.02, 1.35, 0.05, before);
  inbox.position.set(0.98, 0.71, 0);
  inbox.rotation.y = -0.3;
  const lead = slab(0.86, 0.31, 0.02, leadTexture(ANISOTROPY));
  const file = slab(0.34, 0.45, 0.012, pdfFace('Brochure'), '#d4d4d8');
  root.add(phone, inbox, lead, file);
  const from = new Vector3(-0.8, 0.75, 0.28);
  const to = new Vector3(0.92, 0.95, 0.3);
  return (t) => {
    const beats = leadsBeats(t);
    phone.face.map = beats.sent ? sent : form;
    for (const [part, u, lift, lean] of [[lead, beats.lead, 0.55, 0.05], [file, beats.file, 0.12, -0.12]] as const) {
      fly(part, from, to, lift, u);
      part.scale.setScalar(1 - 0.35 * u);
      part.rotation.set(0, 0.3 - 0.6 * u, lean);
      setSolid(part, travelling(u));
    }
    inbox.face.map = beats.arrived ? after : before;
    inbox.scale.setScalar(hop(0.44, t));
  };
}

function pay(root: Group): Play {
  const [ask, paid] = [terminalFace(false), terminalFace(true)];
  const terminal = slab(0.86, 1.42, 0.2, ask, '#2a3336');
  terminal.position.set(0.02, 0.74, -0.05);
  terminal.rotation.x = -0.1;
  const card = slab(0.92, 0.58, 0.025, walletFaceTexture(ANISOTROPY), '#065f46');
  const receipt = new Mesh(new PlaneGeometry(0.6, 0.914), new MeshBasicMaterial({ map: receiptFace(), transparent: true, toneMapped: false }));
  // It grows upwards from its lower edge.
  receipt.geometry.translate(0, 0.457, 0);
  receipt.position.set(1.06, 0.01, 0);
  receipt.rotation.y = -0.3;
  const waves = addWaves(root, -0.1, 1.05, 0.35);
  root.add(terminal, card, receipt);
  return (t) => {
    const beats = payBeats(t);
    card.position.set(-1.05 + beats.card * 0.62, 0.55 + beats.card * 0.42, 0.1 + beats.card * 0.32);
    card.rotation.set(-0.15 * beats.card, 0.4 - 0.25 * beats.card, 0.05);
    waves(beats.wave);
    terminal.face.map = beats.paid ? paid : ask;
    receipt.scale.y = Math.max(0.001, beats.receipt);
    setSolid(receipt, Math.min(ramp(0, 0.1, beats.receipt), 1 - ramp(0.93, 0.98, t)));
  };
}

function workspace(root: Group): Play {
  const metal = (color: string) => new MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.3 });
  const body = new Mesh(new RoundedBoxGeometry(1.12, 1.3, 0.62, 5, 0.1), metal('#28333a'));
  body.position.set(0.9, 0.66, -0.12);
  const rim = new MeshStandardMaterial({ color: '#065f46', emissive: EMERALD, emissiveIntensity: 1, metalness: 0.5, roughness: 0.3 });
  const bolts = new Group();
  for (let i = 0; i < 6; i += 1) {
    const bolt = new Mesh(new CylinderGeometry(0.032, 0.032, 0.05, 16), metal('#9ca3af'));
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(Math.cos((i * Math.PI) / 3) * 0.5, Math.sin((i * Math.PI) / 3) * 0.5, 0);
    bolts.add(bolt);
  }
  const door = new Group().add(
    new Mesh(new PlaneGeometry(0.8, 0.8), new MeshBasicMaterial({ map: shieldFace(), transparent: true, toneMapped: false })),
    new Mesh(new TorusGeometry(0.43, 0.035, 16, 64), rim),
    bolts,
  );
  door.position.set(0.9, 0.68, 0.22);
  // The same counts the big phone's workspace screen shows.
  const cubes = ([['128', 'Leads'], ['342', 'Contacts'], ['24', 'Products'], ['56', 'Payments']] as const).map(([count, name]) => {
    const side = new MeshStandardMaterial({ color: '#0f2a21', metalness: 0.4, roughness: 0.45 });
    const front = new MeshBasicMaterial({ map: cubeFace(count, name), transparent: true, toneMapped: false });
    return new Mesh(new BoxGeometry(0.5, 0.5, 0.5), [side, side, side, side, front, side]);
  });
  root.add(body, door, ...cubes);
  return (_t, clock) => {
    let entering = 0;
    cubes.forEach((cube, i) => {
      const u = (clock * 0.17 + i / 4) % 1;
      const size = 1 - 0.65 * ramp(0.72, 0.94, u);
      cube.scale.setScalar(size);
      cube.position.set(-1.45 + u * 2.2, 0.01 + 0.25 * size + 0.4 * ramp(0.74, 0.94, u), 0.12);
      setSolid(cube, Math.min(ramp(0, 0.07, u), 1 - ramp(0.86, 0.95, u)));
      entering = Math.max(entering, 1 - Math.min(1, Math.abs(u - 0.93) / 0.07));
    });
    bolts.rotation.z = clock * 0.5;
    rim.emissiveIntensity = 0.9 + 2.2 * entering;
    door.scale.setScalar(1 + 0.05 * entering);
  };
}

function search(root: Group): Play {
  const cards = FOUNDERS.map((founder, i) => {
    const [plain, lit] = [founderFace(founder, false), founderFace(founder, true)];
    const card = slab(0.64, 0.995, 0.035, plain);
    card.position.set(-1.11 + i * 0.74, 0.53, 0);
    card.rotation.y = 0.12 - i * 0.08;
    return { card, plain, lit, place: i / (FOUNDERS.length - 1), match: i === 2 };
  });
  const metal = new MeshStandardMaterial({ color: '#e5e7eb', metalness: 0.95, roughness: 0.18 });
  const glass = new Mesh(
    new CylinderGeometry(0.3, 0.3, 0.012, 48),
    new MeshBasicMaterial({ color: '#a7f3d0', transparent: true, opacity: 0.1, depthWrite: false }),
  );
  glass.rotation.x = Math.PI / 2;
  const handle = new Mesh(new CylinderGeometry(0.042, 0.05, 0.46, 20), metal);
  handle.position.set(0.35, -0.42, 0);
  handle.rotation.z = 0.7;
  const lens = new Group().add(new Mesh(new TorusGeometry(0.31, 0.034, 18, 64), metal), glass, handle);
  root.add(...cards.map(({ card }) => card), lens);
  return (t, clock) => {
    const beats = searchBeats(t);
    // On the match it rises to frame the initials, so the name under them can be read.
    lens.position.set(-1.16 + beats.lens * 2.22, 0.78 + 0.03 * Math.sin(clock * 2.2) + 0.27 * beats.found, 0.42);
    for (const { card, plain, lit, place, match } of cards) {
      card.face.map = Math.abs(beats.lens - place) < 0.16 || (match && beats.found > 0) ? lit : plain;
      card.position.y = 0.53 + (match ? 0.14 * beats.found : 0);
      card.position.z = match ? 0.12 * beats.found : 0;
      if (!match) setSolid(card, 1 - 0.55 * beats.found);
    }
  };
}

const BUILD: Record<WorkflowId, (root: Group) => Play> = { contact, catalog, leads, pay, workspace, search };

export function buildWorkflow(id: WorkflowId): WorkflowScene {
  const root = new Group();
  const runLights = addStage(root);
  const play = BUILD[id](root);
  return {
    root,
    play(t, clock) {
      runLights(clock);
      play(t, clock);
    },
  };
}
