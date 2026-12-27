import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isLocationActive, isValidCoords, roundCoord } from '@/lib/location/geo';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

const pingSchema = z.object({
  editToken: z.string().trim().min(8).max(100).optional(),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  accuracyM: z.number().finite().min(0).max(50000).optional().nullable(),
  heading: z.number().finite().min(0).max(360).optional().nullable(),
  speedMps: z.number().finite().min(0).max(200).optional().nullable(),
  arrived: z.boolean().optional(),
  stop: z.boolean().optional(),
});

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Streams a continuous GPS update for an active live location share (requires editToken or owning sender session). */
export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    await enforceRateLimit('loc-ping', 120, 60_000);
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429 });
    }
    throw err;
  }

  const { token } = await context.params;
  const parsed = pingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !isValidCoords(parsed.data.lat, parsed.data.lng)) {
    return NextResponse.json({ ok: false, error: 'Invalid location ping payload.' }, { status: 400 });
  }

  const admin = getControlPlaneAdmin();
  const { data: row } = await admin
    .from('location_shares')
    .select('id, sender_tenant_id, edit_token, is_active, expires_at, updates_count')
    .eq('token', token.trim())
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ ok: false, error: 'Location share not found.' }, { status: 404 });
  }

  let authorized = false;
  if (parsed.data.editToken && row.edit_token && safeEqual(parsed.data.editToken, String(row.edit_token))) {
    authorized = true;
  } else {
    const user = await getSessionUser().catch(() => null);
    const tenant = user ? await getMyTenant().catch(() => null) : null;
    if (tenant && row.sender_tenant_id && tenant.id === row.sender_tenant_id) {
      authorized = true;
    }
  }
  if (!authorized) {
    return NextResponse.json({ ok: false, error: 'Not authorized to update this location.' }, { status: 403 });
  }
  if (!isLocationActive({ is_active: Boolean(row.is_active), expires_at: row.expires_at ? String(row.expires_at) : null })) {
    return NextResponse.json({ ok: false, error: 'This location share has ended.' }, { status: 410 });
  }

  const nowIso = new Date().toISOString();
  const nextCount = Number(row.updates_count ?? 1) + 1;
  const { error } = await admin
    .from('location_shares')
    .update({
      lat: roundCoord(parsed.data.lat),
      lng: roundCoord(parsed.data.lng),
      accuracy_m: parsed.data.accuracyM != null ? Math.round(parsed.data.accuracyM) : null,
      heading: parsed.data.heading ?? null,
      speed_mps: parsed.data.speedMps ?? null,
      arrived: Boolean(parsed.data.arrived),
      is_active: parsed.data.stop ? false : true,
      is_live_stream: parsed.data.stop ? false : true,
      last_updated_at: nowIso,
      updates_count: nextCount,
    })
    .eq('id', row.id);

  if (error) {
    return NextResponse.json({ ok: false, error: 'Could not update location.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, last_updated_at: nowIso, updates_count: nextCount });
}
