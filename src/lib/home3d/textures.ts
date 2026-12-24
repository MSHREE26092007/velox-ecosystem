// Every texture of the 3D scene, drawn on canvases at run time, so nothing is downloaded.
import { CanvasTexture, SRGBColorSpace } from 'three';
import {
  BADGE_SIZE,
  drawAvatarBadge,
  drawCatalogTile,
  drawLeadCard,
  drawScreen,
  LEAD_HEIGHT,
  LEAD_WIDTH,
  OWNER,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  TILE_HEIGHT,
  TILE_WIDTH,
  type ScreenId,
} from './screens';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function surface(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas unavailable');
  return [canvas, context];
}

function texture(canvas: HTMLCanvasElement, srgb = true): CanvasTexture {
  const result = new CanvasTexture(canvas);
  if (srgb) result.colorSpace = SRGBColorSpace;
  return result;
}

function contactless(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, width: number): void {
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(x - size * 0.5, y, size * (0.22 + i * 0.22), -Math.PI * 0.26, Math.PI * 0.26);
    ctx.stroke();
  }
}

/** One phone screen as a texture. */
export function screenTexture(id: ScreenId, anisotropy: number): CanvasTexture {
  const [canvas, ctx] = surface(SCREEN_WIDTH, SCREEN_HEIGHT);
  drawScreen(ctx, id);
  const result = texture(canvas);
  result.anisotropy = anisotropy;
  return result;
}

/** The front of the Velox card: matte black, a silver wordmark and a contactless symbol. */
export function cardFaceTexture(anisotropy: number): CanvasTexture {
  const w = 1024;
  const h = 646;
  const [canvas, ctx] = surface(w, h);
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#17171a');
  base.addColorStop(0.6, '#0b0b0d');
  base.addColorStop(1, '#0a1f19');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // a fine matte grain
  const grain = ctx.getImageData(0, 0, w, h);
  let seed = 7;
  for (let i = 0; i < grain.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    const n = ((seed / 2147483647) - 0.5) * 10;
    grain.data[i] += n;
    grain.data[i + 1] += n;
    grain.data[i + 2] += n;
  }
  ctx.putImageData(grain, 0, 0);
  // the silver wordmark
  const silver = ctx.createLinearGradient(0, 70, 0, 190);
  silver.addColorStop(0, '#f4f4f5');
  silver.addColorStop(0.5, '#a1a1aa');
  silver.addColorStop(1, '#e4e4e7');
  ctx.fillStyle = silver;
  ctx.font = `800 118px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '18px';
  ctx.fillText('VELOX', 76, 182);
  ctx.fillStyle = '#34d399';
  ctx.font = `700 34px ${FONT}`;
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '12px';
  ctx.fillText('CONNECT', 80, 240);
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  // the contactless symbol
  ctx.strokeStyle = silver;
  const arcs = ctx.createLinearGradient(820, 180, 960, 420);
  arcs.addColorStop(0, '#e4e4e7');
  arcs.addColorStop(1, '#6ee7b7');
  ctx.strokeStyle = arcs;
  contactless(ctx, 900, 300, 150, 16);
  // the holder's name and title
  ctx.fillStyle = '#e4e4e7';
  ctx.font = `600 42px ${FONT}`;
  ctx.fillText(OWNER.name, 80, 556);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText(`${OWNER.role} · ${OWNER.business}, ${OWNER.city}`, 80, 600);
  const result = texture(canvas);
  result.anisotropy = anisotropy;
  return result;
}

/** The small Velox mark on the back of the phone, white on black (used as an emissive map). */
export function backMarkTexture(): CanvasTexture {
  const w = 512;
  const h = 1064;
  const [canvas, ctx] = surface(w, h);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#ffffff';
  contactless(ctx, w / 2 + 30, 470, 130, 13);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 46px ${FONT}`;
  ctx.textAlign = 'center';
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '10px';
  ctx.fillText('VELOX', w / 2 + 5, 600);
  return texture(canvas);
}

/** A soft ring for the NFC waves. */
export function ringTexture(): CanvasTexture {
  const size = 256;
  const [canvas, ctx] = surface(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.72, 'rgba(255,255,255,0)');
  g.addColorStop(0.86, 'rgba(255,255,255,1)');
  g.addColorStop(0.92, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return texture(canvas, false);
}

/** A soft round dot for particles and glows. */
export function dotTexture(): CanvasTexture {
  const size = 128;
  const [canvas, ctx] = surface(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return texture(canvas, false);
}

/** A diagonal highlight for the glass of the screen. */
export function glareTexture(): CanvasTexture {
  const w = 256;
  const h = 512;
  const [canvas, ctx] = surface(w, h);
  const g = ctx.createLinearGradient(0, 0, w, h * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.14)');
  g.addColorStop(0.42, 'rgba(255,255,255,0)');
  g.addColorStop(0.62, 'rgba(255,255,255,0)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.08)');
  g.addColorStop(0.78, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return texture(canvas, false);
}

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function spacing(ctx: CanvasRenderingContext2D, value: string): void {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
}

/** The front of a Velox Pay wallet card: emerald, with a wordmark, a contactless symbol and a masked number. */
export function walletFaceTexture(anisotropy: number): CanvasTexture {
  const w = 1024;
  const h = 646;
  const [canvas, ctx] = surface(w, h);
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#0d9e72');
  base.addColorStop(0.55, '#047857');
  base.addColorStop(1, '#033d2f');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const sheen = ctx.createRadialGradient(240, 80, 10, 240, 80, 620);
  sheen.addColorStop(0, 'rgba(167,243,208,0.35)');
  sheen.addColorStop(1, 'rgba(167,243,208,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ecfdf5';
  ctx.font = `800 92px ${FONT}`;
  spacing(ctx, '14px');
  ctx.fillText('VELOX', 76, 160);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = `700 40px ${FONT}`;
  spacing(ctx, '12px');
  ctx.fillText('PAY', 80, 218);
  spacing(ctx, '0px');
  ctx.strokeStyle = 'rgba(236,253,245,0.9)';
  contactless(ctx, 900, 270, 130, 14);
  // the chip
  const chip = ctx.createLinearGradient(80, 300, 220, 400);
  chip.addColorStop(0, '#fde68a');
  chip.addColorStop(1, '#b45309');
  ctx.fillStyle = chip;
  roundedPath(ctx, 80, 300, 132, 100, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,53,15,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(80, 350);
  ctx.lineTo(212, 350);
  ctx.moveTo(146, 300);
  ctx.lineTo(146, 400);
  ctx.stroke();
  ctx.fillStyle = '#d1fae5';
  ctx.font = `600 46px ${FONT}`;
  spacing(ctx, '6px');
  ctx.fillText('\u2022\u2022\u2022\u2022 4821', 80, 520);
  spacing(ctx, '0px');
  ctx.fillStyle = 'rgba(209,250,229,0.75)';
  ctx.font = `600 30px ${FONT}`;
  ctx.fillText('Wallet', 80, 590);
  const result = texture(canvas);
  result.anisotropy = anisotropy;
  return result;
}

/** A product tile from the catalog. */
export function tileTexture(index: number, anisotropy: number): CanvasTexture {
  const [canvas, ctx] = surface(TILE_WIDTH, TILE_HEIGHT);
  drawCatalogTile(ctx, index);
  const result = texture(canvas);
  result.anisotropy = anisotropy;
  return result;
}

/** The card of a visitor whose details fly into the phone. */
export function leadTexture(anisotropy: number): CanvasTexture {
  const [canvas, ctx] = surface(LEAD_WIDTH, LEAD_HEIGHT);
  drawLeadCard(ctx);
  const result = texture(canvas);
  result.anisotropy = anisotropy;
  return result;
}

/** A founder's round initials badge. */
export function badgeTexture(initials: string, highlight: boolean): CanvasTexture {
  const [canvas, ctx] = surface(BADGE_SIZE, BADGE_SIZE);
  drawAvatarBadge(ctx, initials, highlight);
  return texture(canvas);
}
