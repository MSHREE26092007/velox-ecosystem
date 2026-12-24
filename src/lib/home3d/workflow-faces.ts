import { CanvasTexture, SRGBColorSpace } from 'three';
import { FONT, OWNER } from './screens';

// The drawn faces of the home page workflows: phones, papers, lists, the terminal and the vault. Every name and
// amount here is one the big phone's screens already show.

type Ctx = CanvasRenderingContext2D;

const C = {
  green: '#34d399',
  ink: '#04231a',
  deep: '#065f46',
  mint: '#6ee7b7',
  panel: '#0b1512',
  lit: '#12382c',
  row: '#141a18',
  line: '#27302d',
  white: '#ffffff',
  grey: '#a1a1aa',
} as const;

function draw(width: number, height: number, paint: (c: Ctx) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no 2D canvas');
  paint(c);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string, line = 3) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (!stroke) return;
  c.strokeStyle = stroke;
  c.lineWidth = line;
  c.stroke();
}

function text(c: Ctx, words: string, x: number, y: number, size: number, color: string, weight = 700, align: CanvasTextAlign = 'left') {
  c.font = `${weight} ${size}px ${FONT}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(words, x, y);
}

function disc(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function tick(c: Ctx, x: number, y: number, size: number, color: string, line: number) {
  c.beginPath();
  c.moveTo(x - size, y + size * 0.05);
  c.lineTo(x - size * 0.25, y + size * 0.75);
  c.lineTo(x + size, y - size * 0.65);
  c.strokeStyle = color;
  c.lineWidth = line;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
}

/** A green button, or its done state: a tick and a word. */
function button(c: Ctx, y: number, h: number, words: string, done: string | null) {
  box(c, 36, y, 348, h, 30, done ? C.deep : C.green);
  if (!done) return text(c, words, 210, y + h / 2 + 3, 42, C.ink, 800, 'center');
  tick(c, 122, y + h / 2, 19, C.white, 9);
  text(c, done, 160, y + h / 2 + 3, 42, C.white, 800);
}

const phone = (paint: (c: Ctx) => void) =>
  draw(420, 860, (c) => {
    box(c, 0, 0, 420, 860, 54, C.panel);
    box(c, 154, 20, 112, 30, 15, '#000000');
    paint(c);
  });

/** A visitor's phone with the owner's card page open. */
export const profileFace = (saved: boolean) =>
  phone((c) => {
    disc(c, 210, 210, 88, C.green);
    text(c, OWNER.initials, 210, 213, 74, C.ink, 800, 'center');
    text(c, OWNER.name, 210, 352, 50, C.white, 800, 'center');
    text(c, OWNER.business, 210, 406, 32, C.mint, 600, 'center');
    button(c, 480, 108, 'Save contact', saved ? 'Saved' : null);
    ['Call', 'Email', 'Chat'].forEach((words, i) => {
      box(c, 36 + i * 120, 630, 108, 96, 24, '#1a2622');
      text(c, words, 90 + i * 120, 680, 30, '#d1fae5', 700, 'center');
    });
  });

/** A visitor's phone with the "send your details" form. */
export const formFace = (sent: boolean) =>
  phone((c) => {
    text(c, 'Share your details', 210, 128, 38, C.white, 800, 'center');
    [
      ['Name', 'Rahul Verma'],
      ['Phone', '98••• •••10'],
      ['File', 'Brochure.pdf'],
    ].forEach(([name, value], i) => {
      const y = 190 + i * 142;
      box(c, 36, y, 348, 118, 24, '#1a2622');
      text(c, name, 62, y + 34, 26, C.grey, 600);
      text(c, value, 62, y + 78, 36, C.white);
    });
    button(c, 650, 104, 'Send', sent ? 'Sent' : null);
  });

/** A catalog PDF, or a brochure. */
export const pdfFace = (title: string) =>
  draw(600, 800, (c) => {
    box(c, 0, 0, 600, 800, 30, '#f4f4f5');
    box(c, 40, 42, 130, 70, 16, '#059669');
    text(c, 'PDF', 105, 79, 42, C.white, 800, 'center');
    text(c, title, 194, 79, 50, '#18181b', 800);
    for (let i = 0; i < 3; i += 1) {
      const y = 158 + i * 204;
      box(c, 40, y, 520, 178, 22, C.white, '#d4d4d8');
      box(c, 64, y + 24, 170, 130, 16, '#0b0f0e');
      box(c, 90, y + 50, 90, 14, 7, C.green);
      box(c, 262, y + 44, 240, 24, 12, '#3f3f46');
      box(c, 262, y + 92, 180, 16, 8, '#d4d4d8');
    }
  });

/** A list panel's frame: a title and a count. */
function list(c: Ctx, title: string, count: number) {
  box(c, 2, 2, 556, 736, 40, C.panel, 'rgba(52,211,153,0.7)', 5);
  text(c, title, 44, 76, 50, C.white, 800);
  disc(c, 486, 74, 38, C.green);
  text(c, String(count), 486, 77, 44, C.ink, 800, 'center');
}

/** The visitor's quote with 0 to 3 products in it. */
export const quoteFace = (count: number) =>
  draw(560, 740, (c) => {
    list(c, 'Your quote', count);
    ['NFC card', 'Wallet card', 'Entry pass'].forEach((name, i) => {
      const y = 144 + i * 138;
      const on = i < count;
      box(c, 40, y, 480, 116, 24, on ? C.lit : C.row, on ? C.green : C.line);
      if (!on) return;
      tick(c, 92, y + 57, 18, C.green, 9);
      text(c, name, 134, y + 60, 40, C.white);
    });
    const ready = count === 3;
    box(c, 40, 580, 480, 112, 34, ready ? C.green : '#1c2623');
    text(c, 'Send on WhatsApp', 280, 638, 40, ready ? C.ink : '#71717a', 800, 'center');
  });

/** The owner's leads inbox, before and after the new lead. */
export const inboxFace = (fresh: boolean) =>
  draw(560, 740, (c) => {
    const rows = [...(fresh ? [['RV', 'Rahul Verma', 'Just now · 1 file']] : []), ['PN', 'Priya Nair', '2h ago'], ['AM', 'Arjun Mehta', 'Yesterday']];
    list(c, 'Leads', rows.length);
    rows.forEach(([initials, name, when], i) => {
      const y = 148 + i * 186;
      const on = fresh && i === 0;
      box(c, 40, y, 480, 160, 26, on ? C.lit : C.row, on ? C.green : C.line, on ? 5 : 3);
      disc(c, 112, y + 80, 46, on ? C.green : '#3f3f46');
      text(c, initials, 112, y + 83, 38, on ? C.ink : C.white, 800, 'center');
      text(c, name, 180, y + 58, 40, C.white);
      text(c, when, 180, y + 106, 29, on ? C.mint : C.grey, 600);
    });
  });

/** The payment terminal, waiting for a card or paid. */
export const terminalFace = (paid: boolean) =>
  draw(460, 760, (c) => {
    box(c, 0, 0, 460, 760, 44, '#161c1e');
    box(c, 30, 34, 400, 320, 28, paid ? C.deep : '#06130f', C.green, 5);
    text(c, '₹250', 230, 142, 96, C.white, 800, 'center');
    if (paid) {
      tick(c, 156, 266, 22, C.white, 11);
      text(c, 'Paid', 202, 270, 58, C.white, 800);
    } else {
      text(c, 'Tap card', 230, 270, 48, C.mint, 700, 'center');
    }
    for (let i = 0; i < 12; i += 1) box(c, 40 + (i % 3) * 132, 392 + Math.floor(i / 3) * 86, 116, 68, 18, i === 11 ? '#059669' : '#2a3235');
  });

/** The receipt, with a torn lower edge. */
export const receiptFace = () =>
  draw(420, 640, (c) => {
    c.fillStyle = '#fafafa';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(420, 0);
    for (let i = 0; i <= 14; i += 1) c.lineTo(420 - i * 30, i % 2 ? 640 : 620);
    c.closePath();
    c.fill();
    text(c, 'Velox Pay', 210, 70, 46, '#059669', 800, 'center');
    [
      ['Paid', '₹250'],
      ['Balance', '₹1,750'],
    ].forEach(([name, value], i) => {
      text(c, name, 36, 170 + i * 82, 38, '#52525b', 600);
      text(c, value, 384, 170 + i * 82, 42, '#18181b', 800, 'right');
    });
    disc(c, 210, 442, 82, '#d1fae5');
    tick(c, 210, 442, 38, '#047857', 17);
  });

/** One kind of data on its way into the vault. */
export const cubeFace = (count: string, name: string) =>
  draw(300, 300, (c) => {
    box(c, 4, 4, 292, 292, 44, '#0f2a21', C.green, 8);
    text(c, count, 150, 124, 100, C.white, 800, 'center');
    text(c, name, 150, 216, 46, C.mint, 700, 'center');
  });

/** The shield on the vault's door. */
export const shieldFace = () =>
  draw(420, 420, (c) => {
    disc(c, 210, 210, 206, '#10201b');
    c.beginPath();
    c.moveTo(210, 84);
    c.lineTo(308, 122);
    c.lineTo(308, 212);
    c.quadraticCurveTo(300, 300, 210, 344);
    c.quadraticCurveTo(120, 300, 112, 212);
    c.lineTo(112, 122);
    c.closePath();
    c.fillStyle = C.deep;
    c.fill();
    c.strokeStyle = C.green;
    c.lineWidth = 12;
    c.stroke();
    tick(c, 210, 212, 46, C.white, 20);
  });

/** The founders in the search row. The third is the owner, the match. */
export const FOUNDERS: ReadonlyArray<readonly [initials: string, name: string, business: string]> = [
  ['VR', 'Vikram Rao', 'Rao Constructions'],
  ['AI', 'Ananya Iyer', 'Iyer Textiles'],
  [OWNER.initials, OWNER.name, OWNER.business],
  ['PN', 'Priya Nair', 'Nair Exports'],
];

export const founderFace = ([initials, name, business]: (typeof FOUNDERS)[number], on: boolean) =>
  draw(360, 560, (c) => {
    box(c, 4, 4, 352, 552, 40, on ? '#0f3a2c' : '#151b1a', on ? C.green : '#333c3a', on ? 9 : 4);
    disc(c, 180, 178, 100, on ? C.green : '#3f4745');
    text(c, initials, 180, 182, 84, on ? C.ink : C.white, 800, 'center');
    text(c, name, 180, 366, 50, C.white, 800, 'center');
    text(c, business, 180, 430, 34, on ? C.mint : C.grey, 600, 'center');
  });
