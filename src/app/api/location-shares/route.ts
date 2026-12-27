import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  buildWhatsAppLocationShareUrl,
  computeExpiryIso,
  isValidCoords,
  roundCoord,
} from '@/lib/location/geo';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import { loadLocationSharesForTenant } from '@/lib/platform/network';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, getMyTenant, getSessionUser } from '@/lib/platform/session';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  targetSlug: z.string().trim().min(1).max(80).optional(),
  senderName: z.string().trim().min(1, 'Enter your name.').max(120),
  senderPhone: z.string().trim().max(30).optional().or(z.literal('')),
  senderEmail: z.string().trim().email('Enter a valid email.').optional().or(z.literal('')),
  label: z.string().trim().min(1).max(100).default('Current Location'),
  note: z.string().trim().max(300).optional().or(z.literal('')),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  accuracyM: z.number().finite().min(0).max(50000).optional().nullable(),
  expiry: z.enum(['15m', '1h', '4h', '24h', 'until_stopped']).default('1h'),
  publicOnCard: z.boolean().optional().default(false),
  isLiveStream: z.boolean().optional().default(false),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  action: z.literal('stop'),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  }
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }
  const data = await loadLocationSharesForTenant(tenant.id);
  return NextResponse.json({ ok: true, ...data });
}

export async function POST(req: Request) {
  try {
    await enforceRateLimit('loc-share', 20, 60_000);
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429 });
    }
    throw err;
  }

  const raw = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success || !isValidCoords(parsed.data.lat, parsed.data.lng)) {
    return NextResponse.json(
      { ok: false, error: parsed.success ? 'Invalid coordinates.' : parsed.error.issues[0]?.message ?? 'Invalid location payload.' },
      { status: 400 },
    );
  }

  const sessionUser = await getSessionUser().catch(() => null);
  const senderTenant = sessionUser ? await getMyTenant().catch(() => null) : null;
  const activeSenderTenant = senderTenant && senderTenant.provisioning_state === 'active' ? senderTenant : null;

  const publicOnCard = Boolean(parsed.data.publicOnCard);
  if (publicOnCard && !activeSenderTenant) {
    return NextResponse.json(
      { ok: false, error: 'Sign in to publish your live location on your card.' },
      { status: 401 },
    );
  }

  let targetTenantId: string | null = null;
  let targetName: string | null = null;
  if (parsed.data.targetSlug) {
    const card = await loadPublicCard(parsed.data.targetSlug);
    if (card.status !== 'ok') {
      return NextResponse.json({ ok: false, error: 'Recipient card not found.' }, { status: 404 });
    }
    targetTenantId = card.tenant.id;
    targetName = card.profile.full_name;
  }

  const admin = getControlPlaneAdmin();
  if (publicOnCard && activeSenderTenant) {
    await admin
      .from('location_shares')
      .update({ is_active: false })
      .eq('sender_tenant_id', activeSenderTenant.id)
      .eq('is_public_on_card', true)
      .eq('is_active', true);
  }

  const lat = roundCoord(parsed.data.lat);
  const lng = roundCoord(parsed.data.lng);
  const token = randomBytes(10).toString('base64url');
  const editToken = randomBytes(14).toString('base64url');
  const expiresAt = computeExpiryIso(parsed.data.expiry);
  const isLiveStream = Boolean(parsed.data.isLiveStream);

  const { data: inserted, error } = await admin
    .from('location_shares')
    .insert({
      token,
      edit_token: editToken,
      target_tenant_id: targetTenantId,
      sender_tenant_id: activeSenderTenant?.id ?? null,
      sender_name: parsed.data.senderName,
      sender_phone: parsed.data.senderPhone || null,
      sender_email: parsed.data.senderEmail || null,
      label: parsed.data.label,
      note: parsed.data.note || null,
      lat,
      lng,
      accuracy_m: parsed.data.accuracyM ? Math.round(parsed.data.accuracyM) : null,
      is_public_on_card: publicOnCard,
      is_active: true,
      is_live_stream: isLiveStream,
      last_updated_at: new Date().toISOString(),
      updates_count: 1,
      arrived: false,
      expires_at: expiresAt,
    })
    .select(
      'id, token, target_tenant_id, sender_tenant_id, sender_name, sender_phone, sender_email, label, note, lat, lng, accuracy_m, is_public_on_card, is_active, expires_at, is_live_stream, last_updated_at, updates_count, arrived, heading, speed_mps, created_at',
    )
    .single();

  if (error || !inserted) {
    console.error('[velox] location_shares insert failed:', error);
    return NextResponse.json({ ok: false, error: 'Could not save location share.' }, { status: 500 });
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || VELOX_SITE_ORIGIN;
  const shareUrl = `${origin.replace(/\/$/, '')}/loc/${token}`;
  const mapsUrl = buildGoogleMapsUrl(lat, lng);
  const appleMapsUrl = buildAppleMapsUrl(lat, lng, parsed.data.label);
  const whatsappUrl = buildWhatsAppLocationShareUrl({
    senderName: parsed.data.senderName,
    label: parsed.data.label,
    shareUrl,
    mapsUrl,
    note: parsed.data.note || null,
  });

  if (targetTenantId && targetTenantId !== activeSenderTenant?.id) {
    await notifyTenant({
      tenantId: targetTenantId,
      kind: 'location',
      title: isLiveStream
        ? `Live GPS tracking started by ${parsed.data.senderName}`
        : `Location shared by ${parsed.data.senderName}`,
      body: parsed.data.note ? `${parsed.data.label}: ${parsed.data.note}` : parsed.data.label,
      href: '/dashboard?tab=locations',
    });
  }

  return NextResponse.json({
    ok: true,
    token,
    editToken,
    shareUrl,
    mapsUrl,
    appleMapsUrl,
    whatsappUrl,
    expiresAt,
    targetName,
    share: inserted,
  });
}

export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  }
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Valid share ID required.' }, { status: 400 });
  }

  const admin = getControlPlaneAdmin();
  const { data: existing } = await admin
    .from('location_shares')
    .select('id, sender_tenant_id, target_tenant_id')
    .eq('id', parsed.data.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Location share not found.' }, { status: 404 });
  }
  if (existing.sender_tenant_id !== tenant.id && existing.target_tenant_id !== tenant.id) {
    return NextResponse.json({ ok: false, error: 'Not allowed to stop this location share.' }, { status: 403 });
  }

  const { error } = await admin
    .from('location_shares')
    .update({ is_active: false })
    .eq('id', parsed.data.id);
  if (error) {
    return NextResponse.json({ ok: false, error: 'Could not stop share.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
