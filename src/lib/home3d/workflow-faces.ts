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

// ---------------------------------------------------------------- six new workflow faces

/** Small map tile showing a dotted route curve and live GPS status. */
export const mapFace = (arrived: boolean) =>
  draw(480, 360, (c) => {
    box(c, 4, 4, 472, 352, 32, '#0d1916', arrived ? C.green : 'rgba(52,211,153,0.45)', 5);
    c.strokeStyle = 'rgba(52,211,153,0.16)';
    c.lineWidth = 2;
    for (let x = 60; x < 480; x += 60) {
      c.beginPath();
      c.moveTo(x, 12);
      c.lineTo(x, 348);
      c.stroke();
    }
    for (let y = 60; y < 360; y += 60) {
      c.beginPath();
      c.moveTo(12, y);
      c.lineTo(468, y);
      c.stroke();
    }
    c.beginPath();
    c.setLineDash([12, 10]);
    c.strokeStyle = C.green;
    c.lineWidth = 7;
    c.moveTo(86, 268);
    c.bezierCurveTo(150, 120, 290, 220, 392, 104);
    c.stroke();
    c.setLineDash([]);
    disc(c, 86, 268, 16, C.mint);
    disc(c, 392, 104, 24, arrived ? C.green : '#f59e0b');
    box(c, 28, 26, 210, 48, 24, arrived ? C.deep : '#141a18', C.green, 3);
    text(c, arrived ? 'Arrived ✓' : 'Live GPS', 133, 51, 24, C.white, 800, 'center');
  });

/** Small destination status slab for the live location workflow. */
export const destinationFace = (arrived: boolean) =>
  draw(400, 500, (c) => {
    box(c, 4, 4, 392, 492, 36, C.panel, arrived ? C.green : C.line, arrived ? 6 : 4);
    disc(c, 200, 130, 56, arrived ? C.green : '#1a2622');
    if (arrived) {
      tick(c, 200, 130, 26, C.ink, 12);
    } else {
      disc(c, 200, 130, 22, '#f59e0b');
    }
    text(c, 'T. Nagar', 200, 246, 44, C.white, 800, 'center');
    text(c, 'Multi-stop route', 200, 296, 26, C.grey, 600, 'center');
    box(c, 40, 360, 320, 86, 26, arrived ? C.green : '#1a2622');
    text(c, arrived ? 'Arrived' : 'Tracking...', 200, 404, 32, arrived ? C.ink : C.mint, 800, 'center');
  });

/** Compact founder phone face for the Velox Network feed and DM exchange. */
export const networkPhoneFace = (initials: string, role: string, tag: string, lit: boolean) =>
  phone((c) => {
    disc(c, 100, 126, 44, lit ? C.green : '#27302d');
    text(c, initials, 100, 129, 36, lit ? C.ink : C.white, 800, 'center');
    text(c, role, 162, 114, 30, C.white, 800);
    text(c, tag, 162, 150, 22, lit ? C.mint : '#fbbf24', 700);
    box(c, 36, 210, 348, 220, 26, lit ? C.lit : '#141a18', lit ? C.green : C.line, 4);
    box(c, 62, 246, 240, 22, 11, C.white);
    box(c, 62, 292, 290, 18, 9, C.grey);
    box(c, 62, 330, 210, 18, 9, C.grey);
    box(c, 62, 372, 126, 36, 18, lit ? C.green : '#27302d');
    text(c, lit ? 'Liked ♥' : 'Like', 125, 391, 20, lit ? C.ink : C.white, 800, 'center');
    box(c, 36, 470, 348, 120, 24, '#1a2622');
    text(c, 'Direct Message', 210, 514, 26, C.mint, 700, 'center');
    text(c, lit ? 'Reply received' : 'Tap to message', 210, 554, 24, C.white, 600, 'center');
  });

/** Flying post spark or DM bubble for the network workflow. */
export const sparkBadgeFace = (label: string, accent: string, ink: string) =>
  draw(320, 120, (c) => {
    box(c, 6, 6, 308, 108, 54, accent);
    text(c, label, 160, 62, 38, ink, 800, 'center');
  });

/** Voice-typed meeting note sheet that flies into the Supabase vault. */
export const noteSheetFace = () =>
  draw(360, 440, (c) => {
    box(c, 6, 6, 348, 428, 30, '#f4f4f5', C.green, 6);
    box(c, 36, 38, 146, 46, 23, '#059669');
    text(c, 'VOICE NOTE', 109, 62, 20, C.white, 800, 'center');
    text(c, 'EN-IN · தமிழ்', 202, 62, 20, '#047857', 700);
    [280, 250, 220, 265, 190].forEach((w, i) => {
      box(c, 36, 126 + i * 52, w, 24, 12, i === 0 ? '#18181b' : '#52525b');
    });
  });

/** Supabase cloud vault face showing saved status. */
export const cloudSavedFace = (saved: boolean) =>
  draw(400, 480, (c) => {
    box(c, 6, 6, 388, 468, 36, C.panel, saved ? C.green : C.line, saved ? 6 : 4);
    disc(c, 200, 150, 66, saved ? C.green : '#1a2622');
    if (saved) {
      tick(c, 200, 150, 28, C.ink, 13);
    } else {
      text(c, 'DB', 200, 154, 44, C.mint, 800, 'center');
    }
    text(c, 'Supabase', 200, 268, 44, C.white, 800, 'center');
    text(c, saved ? 'Note auto-saved' : 'Waiting for note', 200, 326, 26, saved ? C.mint : C.grey, 600, 'center');
    box(c, 52, 376, 296, 56, 28, saved ? C.deep : '#1a2622');
    text(c, saved ? 'PRIVATE SYNC' : 'READY', 200, 405, 22, C.white, 800, 'center');
  });

/** Encrypted Government ID card tile (Aadhaar / PAN / GST). */
export const idDocFace = (label: string, unlocked: boolean) =>
  draw(420, 260, (c) => {
    box(c, 4, 4, 412, 252, 28, unlocked ? '#0f3a2c' : '#141a18', unlocked ? C.green : '#fbbf24', 6);
    text(c, label, 36, 68, 38, C.white, 800);
    text(c, unlocked ? 'APPROVED · 10M LINK' : 'AES-256 LOCKED', 36, 118, 22, unlocked ? C.mint : '#fbbf24', 700);
    box(c, 36, 166, 210, 24, 12, unlocked ? C.green : '#3f4745');
    box(c, 36, 204, 140, 18, 9, '#27302d');
    box(c, 300, 158, 86, 64, 14, unlocked ? C.deep : '#2b2110', unlocked ? C.green : '#fbbf24', 3);
    text(c, unlocked ? 'OPEN' : 'LOCK', 343, 191, 20, unlocked ? C.white : '#fbbf24', 800, 'center');
  });

/** Security shield face for NFC-Tap-Only Gate & NTAG 216 password lock. */
export const securityShieldFace = (locked: boolean) =>
  draw(420, 460, (c) => {
    box(c, 4, 4, 412, 452, 40, C.panel, locked ? C.green : '#3f4745', 6);
    c.beginPath();
    c.moveTo(210, 62);
    c.lineTo(318, 102);
    c.lineTo(318, 206);
    c.quadraticCurveTo(310, 294, 210, 342);
    c.quadraticCurveTo(110, 294, 102, 206);
    c.lineTo(102, 102);
    c.closePath();
    c.fillStyle = locked ? C.deep : '#1f2937';
    c.fill();
    c.strokeStyle = locked ? C.green : '#a1a1aa';
    c.lineWidth = 10;
    c.stroke();
    if (locked) {
      tick(c, 210, 198, 42, C.white, 16);
    } else {
      text(c, 'KEY', 210, 202, 42, '#fbbf24', 800, 'center');
    }
    text(c, locked ? 'LOCKED & VERIFIED' : 'TAP TO LOCK', 210, 396, 26, locked ? C.mint : C.grey, 800, 'center');
  });

/** Red rogue URL block cube face that bounces off the shield. */
export const spoofFace = () =>
  draw(280, 160, (c) => {
    box(c, 4, 4, 272, 152, 26, '#2a1215', '#f87171', 6);
    text(c, 'DIRECT URL', 140, 58, 28, '#fca5a5', 800, 'center');
    text(c, 'BLOCKED ✕', 140, 108, 30, '#ef4444', 800, 'center');
  });

/** Upright print-ready QR Standee face. */
export const standeeFace = () =>
  draw(400, 580, (c) => {
    box(c, 4, 4, 392, 572, 30, '#0d1412', '#fbbf24', 8);
    text(c, 'VELOX CONNECT', 200, 58, 22, '#fbbf24', 800, 'center');
    text(c, OWNER.name, 200, 106, 38, C.white, 800, 'center');
    box(c, 74, 150, 252, 252, 22, '#fafafa');
    const cells = 7;
    const step = 200 / cells;
    c.fillStyle = '#09090b';
    for (let r = 0; r < cells; r += 1) {
      for (let col = 0; col < cells; col += 1) {
        if ((r < 2 && col < 2) || (r < 2 && col >= 5) || (r >= 5 && col < 2) || (r * 5 + col * 3) % 2 === 0) {
          c.fillRect(100 + col * step, 176 + r * step, step * 0.82, step * 0.82);
        }
      }
    }
    box(c, 58, 434, 284, 54, 27, C.deep, C.green, 3);
    text(c, 'A5 · A4 STANDEE', 200, 463, 22, C.white, 800, 'center');
    text(c, 'GPay · PhonePe · Paytm', 200, 526, 20, '#fbbf24', 700, 'center');
  });

/** Passport XP achievement badge face. */
export const xpBadgeFace = (active: boolean) =>
  draw(340, 220, (c) => {
    box(c, 4, 4, 332, 212, 34, active ? '#1c180c' : C.panel, active ? '#fbbf24' : C.line, active ? 7 : 4);
    text(c, 'PASSPORT', 170, 58, 22, active ? '#fbbf24' : C.grey, 800, 'center');
    text(c, '1,250 XP', 170, 118, 52, C.white, 800, 'center');
    text(c, 'Pioneer Badge', 170, 174, 24, active ? C.mint : C.grey, 700, 'center');
  });

