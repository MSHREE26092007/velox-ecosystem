import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidCoords, roundCoord } from '@/lib/location/geo';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { loadMeetingNotesForTenant, MEETING_NOTE_COLS } from '@/lib/platform/meeting-notes';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')
  .optional()
  .nullable()
  .or(z.literal(''));

const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  cardSlug: z.string().trim().max(80).optional().nullable().or(z.literal('')),
  contactName: z.string().trim().min(1, 'Enter a person or meeting title.').max(120),
  eventName: z.string().trim().max(120).optional().nullable().or(z.literal('')),
  locationLabel: z.string().trim().max(140).optional().nullable().or(z.literal('')),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  noteBody: z.string().max(8000).default(''),
  meetingDate: isoDate,
  followUpDate: isoDate,
  followUpDone: z.boolean().optional(),
  isPinned: z.boolean().optional(),
});

async function requireActiveMember() {
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 }) };
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return { error: NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 }) };
  }
  return { tenant };
}

export async function GET(req: Request) {
  const auth = await requireActiveMember();
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const slug = url.searchParams.get('slug')?.trim().toLowerCase() || undefined;
  const notes = await loadMeetingNotesForTenant(auth.tenant.id, { cardSlug: slug });
  return NextResponse.json({ ok: true, notes });
}

export async function POST(req: Request) {
  const auth = await requireActiveMember();
  if ('error' in auth) return auth.error;

  try {
    await enforceRateLimit('meeting-note-save', 120, 60_000);
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429 });
    }
    throw err;
  }

  const parsed = upsertSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid meeting note.' },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const hasLat = typeof d.lat === 'number';
  const hasLng = typeof d.lng === 'number';
  if (hasLat !== hasLng || (hasLat && hasLng && !isValidCoords(d.lat, d.lng))) {
    return NextResponse.json({ ok: false, error: 'Provide valid latitude and longitude together.' }, { status: 400 });
  }

  const admin = getControlPlaneAdmin();
  const cleanSlug = d.cardSlug ? d.cardSlug.trim().toLowerCase() : null;
  const nowIso = new Date().toISOString();

  if (d.id) {
    const patch: Record<string, unknown> = {
      contact_name: d.contactName,
      event_name: d.eventName ? d.eventName.trim() : null,
      location_label: d.locationLabel ? d.locationLabel.trim() : null,
      note_body: d.noteBody,
      meeting_date: d.meetingDate || null,
      follow_up_date: d.followUpDate || null,
      updated_at: nowIso,
    };
    if (hasLat && hasLng && d.lat != null && d.lng != null) {
      patch.lat = roundCoord(d.lat);
      patch.lng = roundCoord(d.lng);
    }
    if (typeof d.followUpDone === 'boolean') patch.follow_up_done = d.followUpDone;
    if (typeof d.isPinned === 'boolean') patch.is_pinned = d.isPinned;

    const { data: updated, error } = await admin
      .from('meeting_notes')
      .update(patch)
      .eq('id', d.id)
      .eq('author_tenant_id', auth.tenant.id)
      .select(MEETING_NOTE_COLS)
      .maybeSingle();

    if (error) {
      console.error('[velox] meeting_notes update failed:', error);
      return NextResponse.json({ ok: false, error: 'Could not save note.' }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Note not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, savedAt: nowIso, note: updated });
  }

  let cardTenantId: string | null = null;
  if (cleanSlug) {
    const { data: t } = await admin
      .from('tenants')
      .select('id')
      .eq('slug', cleanSlug)
      .maybeSingle();
    cardTenantId = t ? String(t.id) : null;
  }

  const { data: inserted, error } = await admin
    .from('meeting_notes')
    .insert({
      author_tenant_id: auth.tenant.id,
      card_tenant_id: cardTenantId,
      card_slug: cleanSlug,
      contact_name: d.contactName,
      event_name: d.eventName ? d.eventName.trim() : null,
      location_label: d.locationLabel ? d.locationLabel.trim() : null,
      lat: hasLat && d.lat != null ? roundCoord(d.lat) : null,
      lng: hasLng && d.lng != null ? roundCoord(d.lng) : null,
      note_body: d.noteBody,
      meeting_date: d.meetingDate || null,
      follow_up_date: d.followUpDate || null,
      follow_up_done: Boolean(d.followUpDone),
      is_pinned: Boolean(d.isPinned),
      updated_at: nowIso,
    })
    .select(MEETING_NOTE_COLS)
    .single();

  if (error || !inserted) {
    console.error('[velox] meeting_notes insert failed:', error);
    return NextResponse.json({ ok: false, error: 'Could not create note.' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, savedAt: nowIso, note: inserted });
}

export async function DELETE(req: Request) {
  const auth = await requireActiveMember();
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Valid note ID required.' }, { status: 400 });
  }

  const { error } = await getControlPlaneAdmin()
    .from('meeting_notes')
    .delete()
    .eq('id', id)
    .eq('author_tenant_id', auth.tenant.id);

  if (error) {
    return NextResponse.json({ ok: false, error: 'Could not delete note.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
