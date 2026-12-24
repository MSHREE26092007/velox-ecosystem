// The phone screens of the home page story, painted on a 600 × 1300 canvas. The still phone shows them directly
// and the 3D phone uses them as its screen texture. Pure: only a type import, so the module has no runtime imports.
import type { FeatureId } from '../home/features';

export type ScreenId = 'idle' | 'profile' | FeatureId;

export const SCREEN_WIDTH = 600;
export const SCREEN_HEIGHT = 1300;

const W = SCREEN_WIDTH;
const H = SCREEN_HEIGHT;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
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
  avatar(ctx, W / 2, 318, 94, 'KR', C.green4, C.green7);
  text(ctx, 'Kavya Reddy', W / 2, 490, 50, 700, C.text, 'center');
  text(ctx, 'Founder & Lead Designer', W / 2, 538, 27, 500, C.muted, 'center');
  text(ctx, 'Reddy Interiors', W / 2, 584, 29, 600, C.green4, 'center');
  setFont(ctx, 24, 500);
  const city = 'Banjara Hills, Hyderabad';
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
  text(ctx, 'Kavya Reddy · +91 98765 43210', 156, 1190, 22, 500, C.muted, 'left', 390);
}

function productTile(ctx: Ctx, y: number, name: string, price: string, art: (ctx: Ctx, cx: number, cy: number) => void): void {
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
  text(ctx, price, 72, y + 328, 26, 600, C.green4, 'left', 290);
  // the Added pill
  fillBox(ctx, 384, y + 268, 148, 60, 30, 'rgba(16,185,129,0.16)');
  strokeBox(ctx, 384, y + 268, 148, 60, 30, 'rgba(52,211,153,0.5)', 2);
  iconCheck(ctx, 418, y + 298, 26, C.green4, 4);
  text(ctx, 'Added', 474, y + 307, 24, 700, C.green3, 'center', 90);
}

function artHouse(ctx: Ctx, cx: number, cy: number): void {
  pen(ctx, C.green3, 6);
  ctx.beginPath();
  ctx.moveTo(cx - 92, cy - 8);
  ctx.lineTo(cx, cy - 84);
  ctx.lineTo(cx + 92, cy - 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 70, cy - 26);
  ctx.lineTo(cx - 70, cy + 70);
  ctx.lineTo(cx + 70, cy + 70);
  ctx.lineTo(cx + 70, cy - 26);
  ctx.stroke();
  strokeBox(ctx, cx - 20, cy + 14, 40, 56, 6, C.green4, 5);
  strokeBox(ctx, cx + 32, cy - 6, 26, 26, 4, C.green4, 4);
  strokeBox(ctx, cx - 58, cy - 6, 26, 26, 4, C.green4, 4);
}

function artKitchen(ctx: Ctx, cx: number, cy: number): void {
  pen(ctx, C.green3, 5);
  // upper cabinets
  for (let i = 0; i < 3; i += 1) strokeBox(ctx, cx - 150 + i * 102, cy - 88, 94, 56, 6, C.green3, 4.5);
  // pendant lamp
  ctx.beginPath();
  ctx.moveTo(cx + 150, cy - 110);
  ctx.lineTo(cx + 150, cy - 70);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 150, cy - 50, 22, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(110,231,183,0.35)';
  ctx.fill();
  ctx.stroke();
  // counter and lower cabinets
  fillBox(ctx, cx - 170, cy + 4, 340, 12, 4, C.green4);
  for (let i = 0; i < 4; i += 1) {
    strokeBox(ctx, cx - 160 + i * 82, cy + 24, 74, 66, 6, C.green3, 4.5);
    fillBox(ctx, cx - 132 + i * 82, cy + 40, 18, 5, 2, C.green3);
  }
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
  text(ctx, 'Reddy Interiors', 92, 182, 24, 600, C.green4, 'left', 360);
  // quote count
  circle(ctx, 516, 128, 32, 'rgba(16,185,129,0.18)');
  text(ctx, '2', 516, 140, 30, 800, C.green3, 'center');
  productTile(ctx, 222, 'Home visit', '₹1,500 / visit', artHouse);
  productTile(ctx, 606, 'Modular kitchen', '₹45,000 / project', artKitchen);
  text(ctx, 'Quote total', 56, 1048, 24, 500, C.muted);
  text(ctx, '₹46,500', 544, 1050, 30, 800, C.text, 'right');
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
  fillBox(ctx, 92, 1012, 416, 76, 38, C.panel);
  text(ctx, 'Wallet balance ₹1,750.00', W / 2, 1060, 25, 600, C.soft, 'center', 380);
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
  text(ctx, 'Founder directory', 52, 150, 42, 800, C.text);
  fillBox(ctx, 36, 196, 528, 96, 30, C.panel);
  strokeBox(ctx, 36, 196, 528, 96, 30, 'rgba(52,211,153,0.7)', 2.5);
  iconSearch(ctx, 92, 244, 44, C.green4, 4.5);
  const typed = text(ctx, 'Hyderabad', 132, 255, 31, 600, C.text, 'left', 360);
  fillBox(ctx, 136 + typed, 222, 3, 44, 1.5, C.green4);
  text(ctx, '3 founders', 52, 352, 24, 600, C.muted);
  resultRow(ctx, 380, 'KR', 'Kavya Reddy', 'Reddy Interiors', true);
  resultRow(ctx, 548, 'VR', 'Vikram Rao', 'Rao Constructions', false);
  resultRow(ctx, 716, 'AI', 'Ananya Iyer', 'Iyer Textiles', false);
  tabBar(ctx, 3);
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
  }
  statusBar(ctx, id === 'idle');
  island(ctx);
  homeIndicator(ctx);
  ctx.restore();
}

// ---------------------------------------------------------------- pieces that float beside the 3D phone

function artLounge(ctx: Ctx, cx: number, cy: number): void {
  pen(ctx, C.green3, 5);
  // a sofa: back, seat, arms and legs
  strokeBox(ctx, cx - 120, cy - 52, 240, 64, 18, C.green3, 5);
  strokeBox(ctx, cx - 140, cy + 2, 280, 42, 14, C.green3, 5);
  strokeBox(ctx, cx - 158, cy - 20, 34, 72, 12, C.green4, 5);
  strokeBox(ctx, cx + 124, cy - 20, 34, 72, 12, C.green4, 5);
  ctx.beginPath();
  ctx.moveTo(cx - 118, cy + 52);
  ctx.lineTo(cx - 122, cy + 70);
  ctx.moveTo(cx + 118, cy + 52);
  ctx.lineTo(cx + 122, cy + 70);
  ctx.stroke();
  // a floor lamp
  ctx.beginPath();
  ctx.moveTo(cx + 196, cy + 70);
  ctx.lineTo(cx + 196, cy - 64);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + 170, cy - 64);
  ctx.lineTo(cx + 222, cy - 64);
  ctx.lineTo(cx + 210, cy - 98);
  ctx.lineTo(cx + 182, cy - 98);
  ctx.closePath();
  ctx.fillStyle = 'rgba(110,231,183,0.35)';
  ctx.fill();
  ctx.stroke();
}

export const TILE_WIDTH = 420;
export const TILE_HEIGHT = 520;
const TILES: Array<[string, string, (ctx: Ctx, cx: number, cy: number) => void]> = [
  ['Home visit', '₹1,500 / visit', artHouse],
  ['Modular kitchen', '₹45,000 / project', artKitchen],
  ['Living room design', '₹8,000 / room', artLounge],
];

/** A product from the catalog, as a 420 × 520 tile. */
export function drawCatalogTile(ctx: Ctx, index: number): void {
  const [name, price, art] = TILES[Math.abs(Math.trunc(index)) % TILES.length];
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
  text(ctx, price, 34, 432, 27, 600, C.green4, 'left', 230);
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
