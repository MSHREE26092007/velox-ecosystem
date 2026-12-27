// The phone screens of the home page story, painted on a 600 × 1300 canvas. The still phone shows them directly
// and the 3D phone uses them as its screen texture. Pure: only a type import, so the module has no runtime imports.
import type { FeatureId } from '../home/features';

export type ScreenId = 'idle' | 'profile' | FeatureId;

export const SCREEN_WIDTH = 600;
export const SCREEN_HEIGHT = 1300;

const W = SCREEN_WIDTH;
const H = SCREEN_HEIGHT;
export const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const C = {
  bg: '#09090b',
  panel: '#18181b',
  panel2: '#27272a',
  line: '#3f3f46',
  text: '#fafafa',
  soft: '#d4d4d8',
  muted: '#a1a1aa',
  dim: '#71717a',
  faint: '#52525b',
  green: '#10b981',
  green4: '#34d399',
  green3: '#6ee7b7',
  green6: '#059669',
  green7: '#047857',
  green9: '#064e3b',
  green95: '#022c22',
};

type Ctx = CanvasRenderingContext2D;

/** The card holder shown on the phone's screens and on the Velox cards in the 3D scene. */
export const OWNER = { name: 'M. Shree', initials: 'MS', role: 'Founder', business: 'Velox Connect', city: 'Chennai' } as const;

// ---------------------------------------------------------------- drawing helpers

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillBox(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeBox(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, stroke: string, width: number): void {
  roundRect(ctx, x + width / 2, y + width / 2, w - width, h - width, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function setFont(ctx: Ctx, size: number, weight: number): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

/** Writes one line of text, shrinking it until it fits `maxWidth`. Returns the width used. */
function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  color: string,
  align: CanvasTextAlign = 'left',
  maxWidth = W - 96,
): number {
  let fontSize = size;
  setFont(ctx, fontSize, weight);
  let width = ctx.measureText(value).width;
  while (width > maxWidth && fontSize > 12) {
    fontSize -= 1;
    setFont(ctx, fontSize, weight);
    width = ctx.measureText(value).width;
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
  return width;
}

function circle(ctx: Ctx, cx: number, cy: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function pen(ctx: Ctx, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function glow(ctx: Ctx, cx: number, cy: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function avatar(ctx: Ctx, cx: number, cy: number, r: number, initials: string, from: string, to: string): void {
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, from);
  g.addColorStop(1, to);
  circle(ctx, cx, cy, r, g);
  text(ctx, initials, cx, cy + r * 0.27, r * 0.78, 700, '#ffffff', 'center', r * 1.7);
}

// ---------------------------------------------------------------- icons (drawn around a centre, `s` is the size)

function iconContactless(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx - s * 0.42, cy, s * (0.3 + i * 0.24), -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
  }
}

function iconCheck(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.32, cy + s * 0.02);
  ctx.lineTo(cx - s * 0.08, cy + s * 0.26);
  ctx.lineTo(cx + s * 0.34, cy - s * 0.22);
  ctx.stroke();
}

function iconPhone(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  // A handset in a 24 × 24 box: earpiece top left, mouthpiece bottom right.
  const k = s / 24;
  ctx.save();
  ctx.translate(cx - 12 * k, cy - 12 * k);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.moveTo(6.6, 2.6);
  ctx.bezierCurveTo(5, 2.6, 3, 4.2, 3, 6.4);
  ctx.bezierCurveTo(3.4, 14.4, 9.6, 20.6, 17.6, 21);
  ctx.bezierCurveTo(19.8, 21, 21.4, 19, 21.4, 17.4);
  ctx.lineTo(21.4, 15.6);
  ctx.lineTo(16.6, 13.8);
  ctx.lineTo(14.4, 16);
  ctx.bezierCurveTo(11.6, 14.6, 9.4, 12.4, 8, 9.6);
  ctx.lineTo(10.2, 7.4);
  ctx.lineTo(8.4, 2.6);
  ctx.closePath();
  ctx.lineWidth = width / k;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

function iconMail(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  roundRect(ctx, cx - s * 0.4, cy - s * 0.28, s * 0.8, s * 0.56, s * 0.08);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.36, cy - s * 0.22);
  ctx.lineTo(cx, cy + s * 0.06);
  ctx.lineTo(cx + s * 0.36, cy - s * 0.22);
  ctx.stroke();
}

function iconChat(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.02, s * 0.36, Math.PI * 0.78, Math.PI * 2.62);
  ctx.lineTo(cx - s * 0.4, cy + s * 0.38);
  ctx.closePath();
  ctx.stroke();
  for (const dx of [-0.15, 0, 0.15]) circle(ctx, cx + dx * s, cy - s * 0.02, width * 0.75, color);
}

function iconGlobe(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, s * 0.16, s * 0.38, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.38, cy);
  ctx.lineTo(cx + s * 0.38, cy);
  ctx.stroke();
}

function iconUserPlus(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx - s * 0.1, cy - s * 0.14, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - s * 0.1, cy + s * 0.42, s * 0.32, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.3, cy - s * 0.2);
  ctx.lineTo(cx + s * 0.3, cy + s * 0.04);
  ctx.moveTo(cx + s * 0.18, cy - s * 0.08);
  ctx.lineTo(cx + s * 0.42, cy - s * 0.08);
  ctx.stroke();
}

function iconPin(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.1, s * 0.26, Math.PI * 0.82, Math.PI * 2.18);
  ctx.lineTo(cx, cy + s * 0.42);
  ctx.closePath();
  ctx.stroke();
  circle(ctx, cx, cy - s * 0.1, s * 0.08, color);
}

function shieldPath(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.4, cy - s * 0.34);
  ctx.lineTo(cx + s * 0.4, cy - s * 0.02);
  ctx.quadraticCurveTo(cx + s * 0.38, cy + s * 0.34, cx, cy + s * 0.52);
  ctx.quadraticCurveTo(cx - s * 0.38, cy + s * 0.34, cx - s * 0.4, cy - s * 0.02);
  ctx.lineTo(cx - s * 0.4, cy - s * 0.34);
  ctx.closePath();
}

function iconSearch(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx - s * 0.06, cy - s * 0.06, s * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.15, cy + s * 0.15);
  ctx.lineTo(cx + s * 0.38, cy + s * 0.38);
  ctx.stroke();
}

function iconDownload(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.36);
  ctx.lineTo(cx, cy + s * 0.12);
  ctx.moveTo(cx - s * 0.18, cy - s * 0.06);
  ctx.lineTo(cx, cy + s * 0.12);
  ctx.lineTo(cx + s * 0.18, cy - s * 0.06);
  ctx.moveTo(cx - s * 0.36, cy + s * 0.2);
  ctx.lineTo(cx - s * 0.36, cy + s * 0.34);
  ctx.lineTo(cx + s * 0.36, cy + s * 0.34);
  ctx.lineTo(cx + s * 0.36, cy + s * 0.2);
  ctx.stroke();
}

function iconFile(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.26, cy - s * 0.38);
  ctx.lineTo(cx + s * 0.1, cy - s * 0.38);
  ctx.lineTo(cx + s * 0.28, cy - s * 0.2);
  ctx.lineTo(cx + s * 0.28, cy + s * 0.38);
  ctx.lineTo(cx - s * 0.26, cy + s * 0.38);
  ctx.closePath();
  ctx.stroke();
}

// ---------------------------------------------------------------- phone chrome

function statusBar(ctx: Ctx, lockScreen: boolean): void {
  if (!lockScreen) text(ctx, '10:30', 66, 58, 26, 600, C.text);
  const right = 538;
  // battery
  strokeBox(ctx, right - 46, 38, 42, 22, 7, 'rgba(250,250,250,0.55)', 2.5);
  fillBox(ctx, right - 41, 43, 29, 12, 3, C.text);
  fillBox(ctx, right - 2, 45, 4, 8, 2, 'rgba(250,250,250,0.55)');
  // wifi
  pen(ctx, C.text, 3.5);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(right - 78, 60, 6 + i * 7, Math.PI * 1.25, Math.PI * 1.75);
    ctx.stroke();
  }
  // signal
  for (let i = 0; i < 4; i += 1) fillBox(ctx, right - 132 + i * 9, 56 - (i + 1) * 5, 6, (i + 1) * 5, 1.5, C.text);
}

function island(ctx: Ctx): void {
  fillBox(ctx, 222, 20, 156, 44, 22, '#000000');
}

function homeIndicator(ctx: Ctx): void {
  fillBox(ctx, 210, 1268, 180, 8, 4, 'rgba(250,250,250,0.55)');
}

function background(ctx: Ctx, topGlow: number): void {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  glow(ctx, W * 0.5, 0, 620, C.green7, topGlow);
}

function tabBar(ctx: Ctx, active: number): void {
  ctx.fillStyle = 'rgba(24,24,27,0.92)';
  ctx.fillRect(0, 1140, W, 160);
  ctx.fillStyle = C.panel2;
  ctx.fillRect(0, 1140, W, 2);
  const icons = [iconContactless, iconChat, iconUserPlus, iconSearch];
  icons.forEach((draw, i) => {
    const cx = 75 + i * 150;
    const color = i === active ? C.green4 : C.faint;
    draw(ctx, cx + (i === 0 ? 10 : 0), 1192, 46, color, 4);
  });
}

// ---------------------------------------------------------------- screens

function drawIdle(ctx: Ctx): void {
  background(ctx, 0.5);
  glow(ctx, W * 0.5, 760, 360, C.green6, 0.28);
  // the Velox mark
  fillBox(ctx, 266, 150, 68, 68, 20, 'rgba(16,185,129,0.16)');
  iconContactless(ctx, 304, 184, 36, C.green4, 4.5);
  text(ctx, '10:30', W / 2, 400, 168, 300, C.text, 'center');
  text(ctx, 'Velox Connect', W / 2, 460, 28, 500, C.muted, 'center');
  // contactless target
  ctx.save();
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(W / 2, 760, 96 + i * 52, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(52,211,153,${0.34 - i * 0.1})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
  circle(ctx, W / 2, 760, 82, 'rgba(16,185,129,0.14)');
  iconContactless(ctx, W / 2 + 14, 760, 92, C.green3, 9);
  text(ctx, 'Hold a Velox card near', W / 2, 990, 32, 600, C.soft, 'center');
  text(ctx, 'to open their card', W / 2, 1034, 26, 400, C.dim, 'center');
  // torch and camera
  circle(ctx, 112, 1176, 46, 'rgba(250,250,250,0.1)');
  circle(ctx, 488, 1176, 46, 'rgba(250,250,250,0.1)');
  fillBox(ctx, 104, 1154, 16, 38, 5, 'rgba(250,250,250,0.75)');
  strokeBox(ctx, 468, 1160, 40, 32, 8, 'rgba(250,250,250,0.75)', 3.5);
}

function drawProfile(ctx: Ctx, footer = true): void {
  background(ctx, 0);
  // cover
  const cover = ctx.createLinearGradient(0, 0, 0, 420);
  cover.addColorStop(0, '#065f46');
  cover.addColorStop(0.55, '#053d2e');
  cover.addColorStop(1, C.bg);
  ctx.fillStyle = cover;
  ctx.fillRect(0, 0, W, 420);
  glow(ctx, 470, 110, 300, C.green4, 0.3);
  ctx.save();
  ctx.globalAlpha = 0.18;
  iconContactless(ctx, 520, 250, 160, C.green3, 6);
  ctx.restore();
  text(ctx, 'VELOX CONNECT', W / 2, 140, 20, 700, 'rgba(167,243,208,0.75)', 'center');
  // avatar with a ring
  circle(ctx, W / 2, 318, 104, C.bg);
  avatar(ctx, W / 2, 318, 94, OWNER.initials, C.green4, C.green7);
  text(ctx, OWNER.name, W / 2, 490, 50, 700, C.text, 'center');
  text(ctx, OWNER.role, W / 2, 538, 27, 500, C.muted, 'center');
  text(ctx, OWNER.business, W / 2, 584, 29, 600, C.green4, 'center');
  setFont(ctx, 24, 500);
  const city = OWNER.city;
  const cityWidth = ctx.measureText(city).width;
  iconPin(ctx, W / 2 - cityWidth / 2 - 18, 619, 30, C.dim, 3);
  text(ctx, city, W / 2 + 14, 628, 24, 500, C.dim, 'center');
  // buttons
  fillBox(ctx, 56, 668, 488, 92, 28, C.green);
  setFont(ctx, 31, 700);
  const saveWidth = ctx.measureText('Save Contact').width;
  iconUserPlus(ctx, W / 2 - (saveWidth + 58) / 2 + 22, 714, 44, C.green95, 4.5);
  text(ctx, 'Save Contact', W / 2 + 29, 725, 31, 700, C.green95, 'center', 300);
  fillBox(ctx, 56, 778, 488, 92, 28, 'rgba(24,24,27,0.9)');
  strokeBox(ctx, 56, 778, 488, 92, 28, C.line, 2.5);
  text(ctx, 'Connect Back', W / 2, 835, 29, 600, C.soft, 'center');
  // quick actions
  const actions: Array<[string, (ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number) => void]> = [
    ['Call', iconPhone],
    ['Email', iconMail],
    ['WhatsApp', iconChat],
    ['Website', iconGlobe],
  ];
  actions.forEach(([label, draw], i) => {
    const x = 56 + i * 128;
    fillBox(ctx, x, 912, 104, 104, 30, C.panel);
    strokeBox(ctx, x, 912, 104, 104, 30, C.panel2, 2);
    draw(ctx, x + 52, 964, 50, C.green4, 4.5);
    text(ctx, label, x + 52, 1056, 21, 500, C.muted, 'center', 124);
  });
  if (footer) {
    setFont(ctx, 21, 500);
    const footerWidth = ctx.measureText('Shared with one tap · No app needed').width;
    iconContactless(ctx, W / 2 - (footerWidth + 40) / 2 + 10, 1186, 26, C.faint, 3);
    text(ctx, 'Shared with one tap · No app needed', W / 2 + 20, 1194, 21, 500, C.faint, 'center', 380);
  }
}

function drawContact(ctx: Ctx): void {
  drawProfile(ctx, false);
  // the toast
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  fillBox(ctx, 36, 1098, 528, 124, 34, '#1c1c20');
  ctx.restore();
  strokeBox(ctx, 36, 1098, 528, 124, 34, 'rgba(16,185,129,0.45)', 2.5);
  circle(ctx, 104, 1160, 34, C.green);
  iconCheck(ctx, 104, 1160, 40, C.green95, 6);
  text(ctx, 'Saved to contacts', 156, 1152, 29, 700, C.text, 'left', 390);
  text(ctx, `${OWNER.name} · ${OWNER.business}`, 156, 1190, 22, 500, C.muted, 'left', 390);
}

function productTile(ctx: Ctx, y: number, name: string, line: string, art: (ctx: Ctx, cx: number, cy: number) => void): void {
  fillBox(ctx, 44, y, 512, 360, 36, C.panel);
  strokeBox(ctx, 44, y, 512, 360, 36, C.panel2, 2);
  ctx.save();
  roundRect(ctx, 56, y + 12, 488, 216, 28);
  ctx.clip();
  const g = ctx.createLinearGradient(56, y, 544, y + 228);
  g.addColorStop(0, '#0b3b2e');
  g.addColorStop(1, '#101014');
  ctx.fillStyle = g;
  ctx.fillRect(56, y + 12, 488, 216);
  glow(ctx, 300, y + 120, 220, C.green, 0.22);
  art(ctx, 300, y + 122);
  ctx.restore();
  text(ctx, name, 72, y + 284, 33, 700, C.text, 'left', 290);
  text(ctx, line, 72, y + 328, 26, 600, C.green4, 'left', 290);
  // the Added pill
  fillBox(ctx, 384, y + 268, 148, 60, 30, 'rgba(16,185,129,0.16)');
  strokeBox(ctx, 384, y + 268, 148, 60, 30, 'rgba(52,211,153,0.5)', 2);
  iconCheck(ctx, 418, y + 298, 26, C.green4, 4);
  text(ctx, 'Added', 474, y + 307, 24, 700, C.green3, 'center', 90);
}

/** A Velox NFC card: the contactless mark, a wordmark and a name line. */
function artNfcCard(ctx: Ctx, cx: number, cy: number): void {
  strokeBox(ctx, cx - 120, cy - 74, 240, 148, 16, C.green3, 5);
  fillBox(ctx, cx - 96, cy - 50, 72, 10, 5, C.green4);
  fillBox(ctx, cx - 96, cy + 30, 100, 9, 4.5, 'rgba(110,231,183,0.6)');
  fillBox(ctx, cx - 96, cy + 48, 62, 7, 3.5, 'rgba(110,231,183,0.35)');
  iconContactless(ctx, cx + 72, cy - 4, 56, C.green3, 5);
}

/** A Velox Pay wallet card: a chip, a masked number and the contactless mark. */
function artWalletCard(ctx: Ctx, cx: number, cy: number): void {
  fillBox(ctx, cx - 120, cy - 74, 240, 148, 16, 'rgba(16,185,129,0.14)');
  strokeBox(ctx, cx - 120, cy - 74, 240, 148, 16, C.green3, 5);
  text(ctx, 'PAY', cx - 96, cy - 40, 22, 800, C.green3, 'left', 80);
  fillBox(ctx, cx - 96, cy - 24, 46, 34, 7, 'rgba(110,231,183,0.45)');
  strokeBox(ctx, cx - 96, cy - 24, 46, 34, 7, C.green3, 3);
  for (let i = 0; i < 4; i += 1) circle(ctx, cx - 90 + i * 15, cy + 42, 4, C.green4);
  fillBox(ctx, cx - 22, cy + 36, 54, 12, 6, 'rgba(110,231,183,0.6)');
  iconContactless(ctx, cx + 76, cy - 18, 44, C.green3, 4.5);
}

/** An entry pass on its lanyard, with a check mark. */
function artPassCard(ctx: Ctx, cx: number, cy: number): void {
  pen(ctx, C.green4, 4);
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy - 80);
  ctx.lineTo(cx - 10, cy - 102);
  ctx.lineTo(cx + 10, cy - 102);
  ctx.lineTo(cx + 30, cy - 80);
  ctx.stroke();
  strokeBox(ctx, cx - 60, cy - 80, 120, 168, 16, C.green3, 5);
  fillBox(ctx, cx - 22, cy - 68, 44, 9, 4.5, C.green4);
  circle(ctx, cx, cy - 12, 30, 'rgba(16,185,129,0.25)');
  iconCheck(ctx, cx, cy - 12, 34, C.green3, 5);
  fillBox(ctx, cx - 40, cy + 36, 80, 10, 5, 'rgba(110,231,183,0.6)');
  fillBox(ctx, cx - 28, cy + 56, 56, 8, 4, 'rgba(110,231,183,0.35)');
}

function drawCatalog(ctx: Ctx): void {
  background(ctx, 0.35);
  pen(ctx, C.soft, 5);
  ctx.beginPath();
  ctx.moveTo(70, 112);
  ctx.lineTo(54, 128);
  ctx.lineTo(70, 144);
  ctx.stroke();
  text(ctx, 'Product catalog', 92, 142, 40, 700, C.text, 'left', 360);
  text(ctx, OWNER.business, 92, 182, 24, 600, C.green4, 'left', 360);
  // quote count
  circle(ctx, 516, 128, 32, 'rgba(16,185,129,0.18)');
  text(ctx, '2', 516, 140, 30, 800, C.green3, 'center');
  productTile(ctx, 222, 'Velox NFC card', 'Tap to share', artNfcCard);
  productTile(ctx, 606, 'Velox Pay wallet card', 'Prepaid for events', artWalletCard);
  text(ctx, 'Your quote', 56, 1048, 24, 500, C.muted);
  text(ctx, '2 items', 544, 1050, 30, 800, C.text, 'right');
  // the WhatsApp bar
  fillBox(ctx, 36, 1084, 528, 108, 34, C.green);
  iconChat(ctx, 100, 1138, 50, C.green95, 5);
  text(ctx, 'Send quote on WhatsApp · 2 items', 140, 1148, 26, 700, C.green95, 'left', 400);
}

function leadRow(ctx: Ctx, y: number, initials: string, name: string, detail: string, when: string): void {
  ctx.save();
  ctx.globalAlpha = 0.55;
  fillBox(ctx, 36, y, 528, 136, 30, C.panel);
  avatar(ctx, 108, y + 68, 40, initials, C.line, C.panel2);
  text(ctx, name, 170, y + 60, 29, 700, C.soft, 'left', 260);
  text(ctx, detail, 170, y + 98, 23, 500, C.dim, 'left', 260);
  text(ctx, when, 540, y + 60, 21, 500, C.dim, 'right', 120);
  ctx.restore();
}

function drawLeads(ctx: Ctx): void {
  background(ctx, 0.35);
  const width = text(ctx, 'Leads', 52, 150, 52, 800, C.text);
  fillBox(ctx, 52 + width + 18, 112, 96, 46, 23, C.green);
  text(ctx, 'New', 52 + width + 66, 144, 24, 800, C.green95, 'center');
  text(ctx, 'People you met sent their details', 52, 196, 24, 500, C.muted, 'left', 496);
  // the new lead
  ctx.save();
  ctx.shadowColor = 'rgba(16,185,129,0.35)';
  ctx.shadowBlur = 50;
  const card = ctx.createLinearGradient(0, 236, 0, 600);
  card.addColorStop(0, '#0b3b2e');
  card.addColorStop(1, '#141417');
  fillBox(ctx, 36, 236, 528, 380, 36, card);
  ctx.restore();
  strokeBox(ctx, 36, 236, 528, 380, 36, 'rgba(52,211,153,0.6)', 2.5);
  avatar(ctx, 116, 324, 50, 'RV', C.green4, C.green7);
  text(ctx, 'Rahul Verma', 186, 314, 34, 700, C.text, 'left', 250);
  text(ctx, 'Verma Builders', 186, 352, 25, 500, C.muted, 'left', 250);
  text(ctx, 'just now', 540, 314, 22, 700, C.green4, 'right', 120);
  fillBox(ctx, 66, 400, 468, 76, 22, 'rgba(9,9,11,0.55)');
  iconFile(ctx, 106, 438, 40, C.green3, 3.5);
  text(ctx, 'Brochure · Verma-Builders.pdf', 136, 447, 22, 500, C.soft, 'left', 380);
  fillBox(ctx, 66, 504, 468, 84, 26, C.green);
  iconChat(ctx, 172, 546, 40, C.green95, 4.5);
  text(ctx, 'WhatsApp reply', 318, 556, 28, 700, C.green95, 'center', 280);
  leadRow(ctx, 648, 'PN', 'Priya Nair', 'Nair Exports', '2h ago');
  leadRow(ctx, 804, 'AM', 'Arjun Mehta', 'Mehta Foods', 'Yesterday');
  tabBar(ctx, 1);
}

function drawPay(ctx: Ctx): void {
  background(ctx, 0.4);
  setFont(ctx, 38, 700);
  const titleWidth = ctx.measureText('Velox Pay').width;
  iconContactless(ctx, W / 2 - (titleWidth + 56) / 2 + 14, 152, 40, C.green4, 4.5);
  text(ctx, 'Velox Pay', W / 2 + 28, 166, 38, 700, C.text, 'center', 300);
  // the wallet card
  ctx.save();
  ctx.shadowColor = 'rgba(16,185,129,0.3)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 20;
  const card = ctx.createLinearGradient(84, 280, 516, 550);
  card.addColorStop(0, '#111114');
  card.addColorStop(0.6, '#0b0b0d');
  card.addColorStop(1, '#063b2d');
  fillBox(ctx, 84, 280, 432, 272, 30, card);
  ctx.restore();
  strokeBox(ctx, 84, 280, 432, 272, 30, 'rgba(52,211,153,0.45)', 2.5);
  text(ctx, 'VELOX PAY', 120, 338, 24, 800, C.green3);
  fillBox(ctx, 120, 382, 64, 48, 10, '#a3a3a3');
  fillBox(ctx, 124, 386, 56, 40, 8, '#d4d4d4');
  iconContactless(ctx, 470, 336, 34, C.green4, 4);
  text(ctx, '•••• 4821', 120, 518, 26, 600, C.muted);
  text(ctx, 'Wallet', 480, 518, 22, 600, C.dim, 'right');
  text(ctx, '₹250.00', W / 2, 720, 88, 800, C.text, 'center');
  circle(ctx, W / 2, 850, 62, 'rgba(16,185,129,0.18)');
  circle(ctx, W / 2, 850, 48, C.green);
  iconCheck(ctx, W / 2, 850, 52, C.green95, 7);
  text(ctx, 'Paid', W / 2, 962, 36, 700, C.green4, 'center');
  fillBox(ctx, 92, 1002, 416, 68, 34, C.panel);
  text(ctx, 'Wallet balance ₹1,750.00', W / 2, 1045, 24, 600, C.soft, 'center', 380);
  // One-tap UPI app launcher strip
  const upiApps = ['GPay', 'PhonePe', 'Paytm', 'UPI'];
  upiApps.forEach((label, i) => {
    const x = 56 + i * 124;
    fillBox(ctx, x, 1094, 114, 52, 26, i === 0 ? 'rgba(16,185,129,0.16)' : C.panel);
    strokeBox(ctx, x, 1094, 114, 52, 26, i === 0 ? 'rgba(52,211,153,0.45)' : C.panel2, 2);
    text(ctx, label, x + 57, 1128, 20, 700, i === 0 ? C.green3 : C.muted, 'center', 100);
  });
}

function drawWorkspace(ctx: Ctx): void {
  background(ctx, 0.35);
  glow(ctx, W / 2, 270, 240, C.green, 0.35);
  shieldPath(ctx, W / 2, 270, 190);
  ctx.fillStyle = 'rgba(16,185,129,0.16)';
  ctx.fill();
  pen(ctx, C.green4, 6);
  ctx.stroke();
  iconCheck(ctx, W / 2, 274, 82, C.green3, 9);
  text(ctx, 'Your private workspace', W / 2, 446, 38, 700, C.text, 'center');
  text(ctx, 'Kept apart from every other member', W / 2, 492, 25, 500, C.muted, 'center');
  const stats: Array<[string, string]> = [
    ['128', 'Leads'],
    ['342', 'Contacts'],
    ['24', 'Products'],
    ['56', 'Payments'],
  ];
  stats.forEach(([value, label], i) => {
    const x = 44 + (i % 2) * 264;
    const y = 548 + Math.floor(i / 2) * 184;
    fillBox(ctx, x, y, 248, 166, 30, C.panel);
    strokeBox(ctx, x, y, 248, 166, 30, C.panel2, 2);
    text(ctx, value, x + 32, y + 86, 56, 800, C.text, 'left', 200);
    text(ctx, label, x + 32, y + 132, 24, 500, C.muted, 'left', 200);
  });
  fillBox(ctx, 44, 940, 512, 92, 28, 'rgba(16,185,129,0.1)');
  strokeBox(ctx, 44, 940, 512, 92, 28, 'rgba(52,211,153,0.55)', 2.5);
  iconDownload(ctx, 156, 986, 40, C.green4, 4.5);
  text(ctx, 'Download a full copy', 326, 996, 28, 700, C.green3, 'center', 320);
  tabBar(ctx, 0);
}

function resultRow(ctx: Ctx, y: number, initials: string, name: string, business: string, highlight: boolean): void {
  fillBox(ctx, 36, y, 528, 148, 32, highlight ? '#0f2a22' : C.panel);
  strokeBox(ctx, 36, y, 528, 148, 32, highlight ? 'rgba(52,211,153,0.5)' : C.panel2, 2);
  avatar(ctx, 112, y + 74, 46, initials, highlight ? C.green4 : '#52525b', highlight ? C.green7 : '#27272a');
  text(ctx, name, 182, y + 66, 31, 700, C.text, 'left', 330);
  text(ctx, business, 182, y + 106, 24, 500, highlight ? C.green4 : C.muted, 'left', 330);
}

function drawSearch(ctx: Ctx): void {
  background(ctx, 0.35);
  text(ctx, 'A–Z Connections', 52, 150, 42, 800, C.text);
  fillBox(ctx, 36, 196, 528, 96, 30, C.panel);
  strokeBox(ctx, 36, 196, 528, 96, 30, 'rgba(52,211,153,0.7)', 2.5);
  iconSearch(ctx, 92, 244, 44, C.green4, 4.5);
  const typed = text(ctx, OWNER.city, 132, 255, 31, 600, C.text, 'left', 360);
  fillBox(ctx, 136 + typed, 222, 3, 44, 1.5, C.green4);
  const groups = ['All', 'Friends', 'Clients', 'Founders'];
  groups.forEach((label, i) => {
    const x = 36 + i * 134;
    fillBox(ctx, x, 314, 124, 48, 24, i === 2 ? 'rgba(16,185,129,0.2)' : C.panel);
    strokeBox(ctx, x, 314, 124, 48, 24, i === 2 ? 'rgba(52,211,153,0.55)' : C.panel2, 2);
    text(ctx, label, x + 62, 345, 20, 700, i === 2 ? C.green3 : C.muted, 'center', 110);
  });
  resultRow(ctx, 392, OWNER.initials, OWNER.name, OWNER.business, true);
  resultRow(ctx, 560, 'VR', 'Vikram Rao', 'Rao Constructions', false);
  resultRow(ctx, 728, 'AI', 'Ananya Iyer', 'Iyer Textiles', false);
  tabBar(ctx, 3);
}

// ---------------------------------------------------------------- additional icons for new feature screens

function iconLock(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.14, s * 0.2, Math.PI, 0);
  ctx.stroke();
  roundRect(ctx, cx - s * 0.3, cy - s * 0.1, s * 0.6, s * 0.48, s * 0.1);
  ctx.stroke();
  circle(ctx, cx, cy + s * 0.14, s * 0.055, color);
}

function iconMic(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  roundRect(ctx, cx - s * 0.14, cy - s * 0.38, s * 0.28, s * 0.46, s * 0.14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.06, s * 0.28, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.22);
  ctx.lineTo(cx, cy + s * 0.38);
  ctx.moveTo(cx - s * 0.16, cy + s * 0.38);
  ctx.lineTo(cx + s * 0.16, cy + s * 0.38);
  ctx.stroke();
}

function iconBell(ctx: Ctx, cx: number, cy: number, s: number, color: string, width: number): void {
  pen(ctx, color, width);
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.08, s * 0.24, Math.PI, 0);
  ctx.lineTo(cx + s * 0.32, cy + s * 0.22);
  ctx.lineTo(cx - s * 0.32, cy + s * 0.22);
  ctx.closePath();
  ctx.stroke();
  circle(ctx, cx, cy + s * 0.32, s * 0.06, color);
}

function drawQrGrid(ctx: Ctx, x: number, y: number, size: number, fg: string, bg: string): void {
  fillBox(ctx, x, y, size, size, 18, bg);
  const cells = 11;
  const pad = size * 0.1;
  const step = (size - pad * 2) / cells;
  const dot = step * 0.82;
  ctx.fillStyle = fg;
  // Finder squares in three corners + crisp deterministic data pattern.
  const isFinder = (r: number, c: number) => (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const fill = isFinder(r, c)
        ? r === 0 || r === 2 || r === cells - 1 || r === cells - 3 || c === 0 || c === 2 || c === cells - 1 || c === cells - 3 || (r === 1 && c === 1) || (r === 1 && c === cells - 2) || (r === cells - 2 && c === 1)
        : (r * 7 + c * 13 + r * c) % 3 !== 0;
      if (fill) {
        roundRect(ctx, x + pad + c * step, y + pad + r * step, dot, dot, 2);
        ctx.fill();
      }
    }
  }
}

// ---------------------------------------------------------------- six new feature screens

function drawLocation(ctx: Ctx): void {
  background(ctx, 0.3);
  // Subtle map grid panel
  ctx.save();
  roundRect(ctx, 36, 118, 528, 720, 38);
  ctx.clip();
  ctx.fillStyle = '#0d1916';
  ctx.fillRect(36, 118, 528, 720);
  ctx.strokeStyle = 'rgba(52,211,153,0.14)';
  ctx.lineWidth = 2;
  for (let gx = 36; gx <= 564; gx += 66) {
    ctx.beginPath();
    ctx.moveTo(gx, 118);
    ctx.lineTo(gx, 838);
    ctx.stroke();
  }
  for (let gy = 118; gy <= 838; gy += 66) {
    ctx.beginPath();
    ctx.moveTo(36, gy);
    ctx.lineTo(564, gy);
    ctx.stroke();
  }
  // Curved route path between start and destination
  glow(ctx, 410, 340, 200, C.green, 0.25);
  pen(ctx, C.green4, 9);
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(150, 680);
  ctx.bezierCurveTo(180, 460, 310, 520, 412, 344);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start pin
  circle(ctx, 150, 680, 32, 'rgba(52,211,153,0.2)');
  circle(ctx, 150, 680, 14, C.green3);
  // Destination beacon
  circle(ctx, 412, 344, 62, 'rgba(16,185,129,0.14)');
  circle(ctx, 412, 344, 38, 'rgba(16,185,129,0.28)');
  circle(ctx, 412, 344, 24, C.green);
  iconPin(ctx, 412, 342, 28, C.green95, 3.5);
  // Live badge top-left inside map
  fillBox(ctx, 64, 150, 226, 52, 26, 'rgba(9,9,11,0.88)');
  strokeBox(ctx, 64, 150, 226, 52, 26, 'rgba(52,211,153,0.55)', 2);
  circle(ctx, 94, 176, 8, C.green4);
  text(ctx, 'LIVE GPS ACTIVE', 114, 184, 20, 700, C.green3, 'left', 165);
  ctx.restore();
  strokeBox(ctx, 36, 118, 528, 720, 38, 'rgba(52,211,153,0.35)', 2.5);

  // Bottom arrival card
  fillBox(ctx, 36, 864, 528, 248, 36, C.panel);
  strokeBox(ctx, 36, 864, 528, 248, 36, 'rgba(52,211,153,0.45)', 2.5);
  text(ctx, 'Client Route · Multi-Stop', 68, 922, 26, 700, C.green4);
  text(ctx, 'T. Nagar Studio', 68, 974, 38, 800, C.text);
  text(ctx, '3.4 km · ETA 12 min · Live ping', 68, 1018, 24, 500, C.muted);
  fillBox(ctx, 68, 1042, 220, 48, 24, C.green);
  text(ctx, 'Open Maps', 178, 1074, 23, 700, C.green95, 'center');
  fillBox(ctx, 304, 1042, 228, 48, 24, 'rgba(16,185,129,0.16)');
  strokeBox(ctx, 304, 1042, 228, 48, 24, 'rgba(52,211,153,0.5)', 2);
  iconCheck(ctx, 338, 1066, 24, C.green3, 4);
  text(ctx, 'Arrived', 428, 1074, 23, 700, C.green3, 'center');
  tabBar(ctx, 2);
}

function drawNetwork(ctx: Ctx): void {
  background(ctx, 0.35);
  text(ctx, 'Velox Network', 52, 148, 42, 800, C.text);
  // Bell badge
  fillBox(ctx, 480, 106, 72, 64, 20, C.panel);
  strokeBox(ctx, 480, 106, 72, 64, 20, C.panel2, 2);
  iconBell(ctx, 516, 138, 36, C.green4, 3.5);
  circle(ctx, 534, 122, 11, '#f59e0b');
  text(ctx, '3', 534, 128, 15, 800, '#09090b', 'center');

  // Post 1
  fillBox(ctx, 36, 196, 528, 360, 34, C.panel);
  strokeBox(ctx, 36, 196, 528, 360, 34, 'rgba(52,211,153,0.45)', 2.5);
  avatar(ctx, 104, 266, 38, OWNER.initials, C.green4, C.green7);
  text(ctx, OWNER.name, 160, 260, 28, 700, C.text);
  text(ctx, 'Velox Connect · 2m ago', 160, 292, 20, 500, C.muted);
  fillBox(ctx, 408, 240, 130, 42, 21, 'rgba(245,158,11,0.16)');
  text(ctx, 'SHOWCASE', 473, 268, 18, 800, '#fbbf24', 'center');
  text(ctx, 'Launched NTAG 424 CMAC &', 64, 360, 26, 600, C.soft, 'left', 470);
  text(ctx, 'Aadhaar encrypted vault today.', 64, 398, 26, 600, C.soft, 'left', 470);
  fillBox(ctx, 64, 434, 472, 92, 22, '#0d1916');
  strokeBox(ctx, 64, 434, 472, 92, 22, 'rgba(52,211,153,0.28)', 2);
  text(ctx, '❤ 48   💬 12   ✉ Direct Message', 300, 488, 24, 600, C.green3, 'center', 430);

  // Post 2
  fillBox(ctx, 36, 580, 528, 250, 34, C.panel);
  strokeBox(ctx, 36, 580, 528, 250, 34, C.panel2, 2);
  avatar(ctx, 104, 648, 38, 'PN', '#f59e0b', '#b45309');
  text(ctx, 'Priya Nair', 160, 642, 28, 700, C.text);
  text(ctx, 'Nair Exports · Checked in @ Chennai', 160, 674, 20, 500, C.muted);
  fillBox(ctx, 64, 718, 142, 42, 21, 'rgba(16,185,129,0.16)');
  text(ctx, 'HIRING', 135, 746, 19, 800, C.green4, 'center');
  text(ctx, 'Looking for B2B NFC distributors', 64, 802, 24, 500, C.soft);

  // DM bar
  fillBox(ctx, 36, 862, 528, 104, 30, '#0f2a22');
  strokeBox(ctx, 36, 862, 528, 104, 30, 'rgba(52,211,153,0.55)', 2.5);
  iconChat(ctx, 98, 914, 42, C.green3, 4);
  text(ctx, 'New DM · Rahul Verma', 142, 906, 26, 700, C.text);
  text(ctx, 'Tap to send catalog & live pin', 142, 940, 20, 500, C.green3);
  tabBar(ctx, 1);
}

function drawNotes(ctx: Ctx): void {
  background(ctx, 0.35);
  text(ctx, 'Meeting Notes', 52, 148, 42, 800, C.text);
  fillBox(ctx, 364, 108, 200, 48, 24, 'rgba(16,185,129,0.16)');
  strokeBox(ctx, 364, 108, 200, 48, 24, 'rgba(52,211,153,0.5)', 2);
  iconCheck(ctx, 396, 132, 22, C.green3, 4);
  text(ctx, 'Supabase', 480, 140, 22, 700, C.green3, 'center');

  // Linked contact card
  fillBox(ctx, 36, 188, 528, 108, 28, C.panel);
  strokeBox(ctx, 36, 188, 528, 108, 28, C.panel2, 2);
  avatar(ctx, 98, 242, 34, 'RV', C.green4, C.green7);
  text(ctx, 'Rahul Verma', 150, 236, 29, 700, C.text);
  text(ctx, 'Verma Builders · Tapped today', 150, 268, 21, 500, C.muted);

  // Voice mic centerpiece
  glow(ctx, W / 2, 470, 190, C.green, 0.3);
  circle(ctx, W / 2, 470, 88, 'rgba(16,185,129,0.18)');
  circle(ctx, W / 2, 470, 66, C.green);
  iconMic(ctx, W / 2, 470, 68, C.green95, 6);
  // Waveform bars on both sides
  const bars = [26, 48, 72, 42, 60, 28];
  bars.forEach((h, i) => {
    fillBox(ctx, 64 + i * 22, 470 - h / 2, 12, h, 6, i % 2 === 0 ? C.green4 : '#fbbf24');
    fillBox(ctx, 412 + i * 22, 470 - h / 2, 12, h, 6, i % 2 === 0 ? '#fbbf24' : C.green4);
  });

  // Language chips
  const langs = ['EN-IN', 'தமிழ்', 'हिन्दी', 'తెలుగు'];
  langs.forEach((l, i) => {
    const x = 44 + i * 130;
    fillBox(ctx, x, 594, 118, 48, 24, i === 0 ? C.green : C.panel);
    strokeBox(ctx, x, 594, 118, 48, 24, i === 0 ? C.green : C.panel2, 2);
    text(ctx, l, x + 59, 626, 22, 700, i === 0 ? C.green95 : C.soft, 'center');
  });

  // Transcribed note panel
  fillBox(ctx, 36, 678, 528, 290, 34, C.panel);
  strokeBox(ctx, 36, 678, 528, 290, 34, 'rgba(52,211,153,0.45)', 2.5);
  text(ctx, 'LIVE TRANSCRIPTION', 68, 730, 19, 800, C.green4);
  text(ctx, '“Send 250 matte black NFC cards', 68, 788, 27, 600, C.text, 'left', 464);
  text(ctx, 'quotation by Monday morning.', 68, 828, 27, 600, C.text, 'left', 464);
  text(ctx, 'Follow up on GST invoice.”', 68, 868, 27, 600, C.text, 'left', 464);
  text(ctx, 'Auto-saved privately · Encrypted', 68, 932, 21, 500, C.green3);
  tabBar(ctx, 2);
}

function drawVault(ctx: Ctx): void {
  background(ctx, 0.32);
  text(ctx, 'ID Vault', 52, 148, 42, 800, C.text);
  fillBox(ctx, 356, 108, 208, 48, 24, 'rgba(245,158,11,0.16)');
  strokeBox(ctx, 356, 108, 208, 48, 24, 'rgba(251,191,36,0.5)', 2);
  iconLock(ctx, 386, 132, 24, '#fbbf24', 3);
  text(ctx, 'AES-256-GCM', 480, 140, 20, 800, '#fbbf24', 'center');

  const docs: Array<[string, string]> = [
    ['Aadhaar Card', '•••• •••• 4829'],
    ['PAN Card', 'ABCDE••••F'],
    ['GST Certificate', '33AAB••••1Z5'],
  ];
  docs.forEach(([title, masked], i) => {
    const y = 196 + i * 144;
    fillBox(ctx, 36, y, 528, 124, 30, C.panel);
    strokeBox(ctx, 36, y, 528, 124, 30, 'rgba(52,211,153,0.35)', 2);
    fillBox(ctx, 64, y + 28, 68, 68, 20, 'rgba(16,185,129,0.14)');
    iconLock(ctx, 98, y + 62, 34, C.green4, 4);
    text(ctx, title, 152, y + 58, 30, 700, C.text, 'left', 260);
    text(ctx, masked, 152, y + 94, 22, 600, C.muted, 'left', 260);
    fillBox(ctx, 412, y + 40, 126, 44, 22, 'rgba(245,158,11,0.15)');
    text(ctx, 'LOCKED', 475, y + 69, 18, 800, '#fbbf24', 'center');
  });

  // Visitor access approval sheet
  fillBox(ctx, 36, 654, 528, 318, 36, '#0d261e');
  strokeBox(ctx, 36, 654, 528, 318, 36, 'rgba(52,211,153,0.65)', 3);
  text(ctx, 'ACCESS REQUEST', 68, 708, 20, 800, C.green3);
  text(ctx, 'Rahul Verma wants to view', 68, 760, 30, 700, C.text, 'left', 464);
  text(ctx, 'your Aadhaar Card (10 min link)', 68, 800, 24, 500, C.muted, 'left', 464);
  fillBox(ctx, 68, 846, 224, 84, 26, C.green);
  iconCheck(ctx, 114, 888, 30, C.green95, 5);
  text(ctx, 'Approve', 194, 897, 28, 800, C.green95, 'center');
  fillBox(ctx, 308, 846, 224, 84, 26, C.panel2);
  text(ctx, 'Deny', 420, 897, 28, 700, C.soft, 'center');
  tabBar(ctx, 0);
}

function drawSecurity(ctx: Ctx): void {
  background(ctx, 0.36);
  glow(ctx, W / 2, 330, 260, C.green, 0.35);
  shieldPath(ctx, W / 2, 330, 240);
  ctx.fillStyle = 'rgba(16,185,129,0.16)';
  ctx.fill();
  pen(ctx, C.green4, 7);
  ctx.stroke();
  iconLock(ctx, W / 2, 330, 108, C.green3, 8);
  text(ctx, 'NFC-Tap-Only Gate', W / 2, 534, 42, 800, C.text, 'center');
  text(ctx, 'Direct Chrome browsing is locked', W / 2, 580, 24, 500, C.muted, 'center');

  // Blocked URL bar preview
  fillBox(ctx, 44, 622, 512, 74, 24, '#1f1215');
  strokeBox(ctx, 44, 622, 512, 74, 24, 'rgba(248,113,113,0.55)', 2);
  text(ctx, 'velox-connect.vercel.app/c/…', 72, 667, 23, 600, '#fca5a5', 'left', 340);
  fillBox(ctx, 422, 639, 118, 40, 20, 'rgba(239,68,68,0.25)');
  text(ctx, 'BLOCKED', 481, 665, 17, 800, '#fca5a5', 'center');

  // Two security lock layers
  const rows: Array<[string, string, string]> = [
    ['NTAG 424 DNA CMAC', 'Rolling cryptographic tap token', 'VERIFIED'],
    ['NTAG 216 Write Lock', 'Founder-only generated password', 'PROTECTED'],
  ];
  rows.forEach(([title, sub, pill], i) => {
    const y = 728 + i * 144;
    fillBox(ctx, 44, y, 512, 124, 30, C.panel);
    strokeBox(ctx, 44, y, 512, 124, 30, 'rgba(52,211,153,0.45)', 2);
    text(ctx, title, 74, y + 54, 28, 700, C.text, 'left', 310);
    text(ctx, sub, 74, y + 92, 21, 500, C.muted, 'left', 330);
    fillBox(ctx, 396, y + 40, 136, 44, 22, 'rgba(16,185,129,0.18)');
    text(ctx, pill, 464, y + 69, 16, 800, C.green3, 'center');
  });
  tabBar(ctx, 0);
}

function drawStandee(ctx: Ctx): void {
  background(ctx, 0.34);
  glow(ctx, W / 2, 460, 280, '#f59e0b', 0.2);
  text(ctx, 'Standee & Passport', W / 2, 134, 38, 800, C.text, 'center');
  // Print-ready A5/A4 card standee mockup
  fillBox(ctx, 88, 182, 424, 610, 36, '#0c1210');
  strokeBox(ctx, 88, 182, 424, 610, 36, 'rgba(251,191,36,0.65)', 3);
  text(ctx, 'VELOX CONNECT', W / 2, 236, 20, 800, '#fbbf24', 'center');
  text(ctx, OWNER.name, W / 2, 284, 34, 800, C.text, 'center');
  text(ctx, 'Scan for Card & Instant UPI', W / 2, 322, 20, 500, C.muted, 'center');
  drawQrGrid(ctx, 160, 356, 280, '#09090b', '#fafafa');
  fillBox(ctx, 148, 668, 304, 52, 26, 'rgba(16,185,129,0.18)');
  strokeBox(ctx, 148, 668, 304, 52, 26, 'rgba(52,211,153,0.55)', 2);
  text(ctx, 'Print-ready A5 · A4 PDF', W / 2, 702, 22, 700, C.green3, 'center');
  text(ctx, 'GPay · PhonePe · Paytm', W / 2, 760, 20, 600, '#fbbf24', 'center');

  // Bottom badges: 3D Globe & XP
  fillBox(ctx, 44, 834, 248, 152, 30, C.panel);
  strokeBox(ctx, 44, 834, 248, 152, 30, 'rgba(52,211,153,0.45)', 2);
  iconGlobe(ctx, 168, 892, 56, C.green4, 4);
  text(ctx, '3D Globe', 168, 956, 24, 700, C.text, 'center');

  fillBox(ctx, 308, 834, 248, 152, 30, C.panel);
  strokeBox(ctx, 308, 834, 248, 152, 30, 'rgba(251,191,36,0.45)', 2);
  text(ctx, '1,250 XP', 432, 902, 36, 800, '#fbbf24', 'center');
  text(ctx, 'Passport · Pioneer', 432, 956, 22, 600, C.muted, 'center');
  tabBar(ctx, 0);
}

/** Paints the whole 600 × 1300 screen for `id`. */
export function drawScreen(ctx: Ctx, id: ScreenId): void {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  switch (id) {
    case 'idle':
      drawIdle(ctx);
      break;
    case 'profile':
      drawProfile(ctx);
      break;
    case 'contact':
      drawContact(ctx);
      break;
    case 'catalog':
      drawCatalog(ctx);
      break;
    case 'leads':
      drawLeads(ctx);
      break;
    case 'pay':
      drawPay(ctx);
      break;
    case 'workspace':
      drawWorkspace(ctx);
      break;
    case 'search':
      drawSearch(ctx);
      break;
    case 'location':
      drawLocation(ctx);
      break;
    case 'network':
      drawNetwork(ctx);
      break;
    case 'notes':
      drawNotes(ctx);
      break;
    case 'vault':
      drawVault(ctx);
      break;
    case 'security':
      drawSecurity(ctx);
      break;
    case 'standee':
      drawStandee(ctx);
      break;
  }
  statusBar(ctx, id === 'idle');
  island(ctx);
  homeIndicator(ctx);
  ctx.restore();
}

// ---------------------------------------------------------------- pieces that float beside the 3D phone

export const TILE_WIDTH = 420;
export const TILE_HEIGHT = 520;
const TILES: Array<[string, string, (ctx: Ctx, cx: number, cy: number) => void]> = [
  ['Velox NFC card', 'Tap to share', artNfcCard],
  ['Velox Pay wallet card', 'Prepaid for events', artWalletCard],
  ['Entry pass card', 'Gyms and offices', artPassCard],
];

/** A product from the catalog, as a 420 × 520 tile. */
export function drawCatalogTile(ctx: Ctx, index: number): void {
  const [name, line, art] = TILES[Math.abs(Math.trunc(index)) % TILES.length];
  ctx.save();
  ctx.clearRect(0, 0, TILE_WIDTH, TILE_HEIGHT);
  fillBox(ctx, 4, 4, TILE_WIDTH - 8, TILE_HEIGHT - 8, 40, C.panel);
  strokeBox(ctx, 4, 4, TILE_WIDTH - 8, TILE_HEIGHT - 8, 40, 'rgba(52,211,153,0.45)', 3);
  ctx.save();
  roundRect(ctx, 22, 22, TILE_WIDTH - 44, 300, 28);
  ctx.clip();
  const g = ctx.createLinearGradient(22, 22, TILE_WIDTH - 22, 322);
  g.addColorStop(0, '#0b3b2e');
  g.addColorStop(1, '#101014');
  ctx.fillStyle = g;
  ctx.fillRect(22, 22, TILE_WIDTH - 44, 300);
  glow(ctx, TILE_WIDTH / 2, 172, 190, C.green, 0.25);
  ctx.translate(TILE_WIDTH / 2, 178);
  ctx.scale(0.78, 0.78);
  art(ctx, 0, 0);
  ctx.restore();
  text(ctx, name, 34, 384, 34, 700, C.text, 'left', TILE_WIDTH - 68);
  text(ctx, line, 34, 432, 27, 600, C.green4, 'left', 230);
  fillBox(ctx, TILE_WIDTH - 156, 400, 122, 56, 28, 'rgba(16,185,129,0.16)');
  strokeBox(ctx, TILE_WIDTH - 156, 400, 122, 56, 28, 'rgba(52,211,153,0.5)', 2);
  text(ctx, 'Add', TILE_WIDTH - 95, 437, 25, 700, C.green3, 'center', 100);
  ctx.restore();
}

export const LEAD_WIDTH = 560;
export const LEAD_HEIGHT = 200;

/** The visitor whose details fly into the phone, as a 560 × 200 card. */
export function drawLeadCard(ctx: Ctx): void {
  ctx.save();
  ctx.clearRect(0, 0, LEAD_WIDTH, LEAD_HEIGHT);
  fillBox(ctx, 4, 4, LEAD_WIDTH - 8, LEAD_HEIGHT - 8, 40, C.panel);
  strokeBox(ctx, 4, 4, LEAD_WIDTH - 8, LEAD_HEIGHT - 8, 40, 'rgba(52,211,153,0.6)', 3);
  avatar(ctx, 96, LEAD_HEIGHT / 2, 52, 'RV', C.green4, C.green7);
  text(ctx, 'Rahul Verma', 172, 92, 36, 700, C.text, 'left', 230);
  text(ctx, 'Verma Builders', 172, 136, 26, 500, C.muted, 'left', 230);
  fillBox(ctx, 412, 70, 120, 56, 28, C.green);
  text(ctx, 'New', 472, 107, 26, 800, C.green95, 'center', 100);
  ctx.restore();
}

export const BADGE_SIZE = 256;

/** A founder from the directory, as a round 256 × 256 badge with their initials. */
export function drawAvatarBadge(ctx: Ctx, initials: string, highlight: boolean): void {
  ctx.save();
  ctx.clearRect(0, 0, BADGE_SIZE, BADGE_SIZE);
  const c = BADGE_SIZE / 2;
  glow(ctx, c, c, c, highlight ? C.green : '#a1a1aa', highlight ? 0.45 : 0.18);
  circle(ctx, c, c, 92, C.bg);
  avatar(ctx, c, c, 84, initials, highlight ? C.green4 : '#52525b', highlight ? C.green7 : '#27272a');
  pen(ctx, highlight ? C.green3 : 'rgba(212,212,216,0.55)', 5);
  ctx.beginPath();
  ctx.arc(c, c, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
