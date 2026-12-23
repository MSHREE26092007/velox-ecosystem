// Every texture of the 3D scene, drawn on canvases at run time, so nothing is downloaded.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { drawScreen, SCREEN_HEIGHT, SCREEN_WIDTH, type ScreenId } from './screens';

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
  // the holder's name
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText('Kavya Reddy', 80, 560);
  ctx.fillStyle = '#52525b';
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText('Reddy Interiors', 80, 600);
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
