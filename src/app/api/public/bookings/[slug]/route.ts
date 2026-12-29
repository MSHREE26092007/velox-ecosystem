import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getActiveTenantBySlug } from '@/lib/platform/control-plane';
import { notifyVisitorContact } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';
import {
  createPublicAppointment,
  getBookingSettings,
  getOpenBookingSlots,
  recordConsent,
} from '@/lib/platform/saas';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const tenant = await getActiveTenantBySlug(slug);
  if (!tenant) return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });
  const [settings, slots] = await Promise.all([
    getBookingSettings(tenant.id),
    getOpenBookingSlots(tenant.id, 7),
  ]);
  return NextResponse.json({
    ok: true,
    enabled: settings.enabled,
    slotMinutes: settings.slot_minutes,
    meetingNote: settings.meeting_note,
    slots,
  });
}

const bookSchema = z.object({
  visitorName: z.string().trim().min(2, 'Enter your name.').max(120),
  visitorPhone: z.string().trim().min(7, 'Enter a valid phone number.').max(24),
  visitorEmail: z.string().trim().email().optional().or(z.literal('')),
  topic: z.string().trim().max(240).optional().or(z.literal('')),
  scheduledStart: z.string().datetime(),
  consent: z.boolean().refine((v) => v, 'Please accept contact consent to book.'),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const tenant = await getActiveTenantBySlug(slug);
  if (!tenant) return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }
  const parsed = bookSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid booking details.' }, { status: 400 });
  }

  try {
    await enforceRateLimit('booking', 10, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  try {
    const appt = await createPublicAppointment({
      tenantId: tenant.id,
      visitorName: parsed.data.visitorName,
      visitorEmail: parsed.data.visitorEmail,
      visitorPhone: parsed.data.visitorPhone,
      topic: parsed.data.topic,
      scheduledStart: parsed.data.scheduledStart,
    });
    await notifyVisitorContact(tenant, {
      kind: 'booking',
      name: parsed.data.visitorName,
      detail: [
        new Date(parsed.data.scheduledStart).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }),
        parsed.data.topic,
      ]
        .filter(Boolean)
        .join(' · '),
    });
    await recordConsent({
      tenantId: tenant.id,
      subjectEmail: parsed.data.visitorEmail || null,
      subjectPhone: parsed.data.visitorPhone,
      purpose: 'appointment_booking',
    }).catch(() => undefined);
    return NextResponse.json({ ok: true, appointment: appt }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Could not book slot.' },
      { status: 409 }
    );
  }
}
