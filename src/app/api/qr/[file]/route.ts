import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { buildQrCardUrl } from '@/lib/validators/velox';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SLUG_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const ALLOWED_SIZES = new Set([128, 192, 256, 288, 320, 512]);

function resolveSize(raw: string | null): number {
  if (!raw) return 288;
  const parsed = Number.parseInt(raw, 10);
  return ALLOWED_SIZES.has(parsed) ? parsed : 288;
}

/**
 * Public PNG QR endpoint designed for email signatures (Gmail, Outlook, Apple Mail).
 * Email clients strip base64 data URIs and block SVG images, so signatures reference
 * this absolute HTTPS PNG endpoint directly.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ file: string }> }
) {
  const { file } = await context.params;
  const normalized = (file ?? '').trim().toLowerCase().replace(/\.png$/, '');

  if (normalized.length < 2 || normalized.length > 32 || !SLUG_RE.test(normalized)) {
    return NextResponse.json({ error: 'Invalid card slug.' }, { status: 400 });
  }

  if (!getControlPlaneEnv()) {
    return NextResponse.json({ error: 'Service temporarily unavailable.' }, { status: 503 });
  }

  const { data: tenant, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select('slug')
    .eq('slug', normalized)
    .eq('provisioning_state', 'active')
    .maybeSingle();

  if (error) {
    console.error('[velox] qr image lookup failed:', error.message);
    return NextResponse.json({ error: 'Could not look up card.' }, { status: 500 });
  }

  if (!tenant) {
    return NextResponse.json({ error: 'Card not found.' }, { status: 404 });
  }

  const size = resolveSize(new URL(request.url).searchParams.get('size'));
  const targetUrl = buildQrCardUrl(tenant.slug);

  const pngBuffer = await QRCode.toBuffer(targetUrl, {
    type: 'png',
    width: size,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#09090B',
      light: '#FFFFFF',
    },
  });

  return new NextResponse(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(pngBuffer.byteLength),
      'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
