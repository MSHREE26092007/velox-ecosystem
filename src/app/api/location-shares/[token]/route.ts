import { NextResponse } from 'next/server';
import { isLocationActive } from '@/lib/location/geo';
import { loadLocationShareByToken } from '@/lib/platform/network';

export const dynamic = 'force-dynamic';

/** Public polling endpoint for live location shares (/loc/[token]). Never returns edit_token. */
export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const loaded = await loadLocationShareByToken(token).catch(() => null);
  if (!loaded) {
    return NextResponse.json({ ok: false, error: 'Location share not found.' }, { status: 404 });
  }
  const { share } = loaded;
  return NextResponse.json({
    ok: true,
    active: isLocationActive(share),
    lat: share.lat,
    lng: share.lng,
    accuracy_m: share.accuracy_m,
    is_live_stream: share.is_live_stream,
    last_updated_at: share.last_updated_at,
    updates_count: share.updates_count,
    arrived: share.arrived,
    heading: share.heading,
    speed_mps: share.speed_mps,
    expires_at: share.expires_at,
    is_active: share.is_active,
  });
}
