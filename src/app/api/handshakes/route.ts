import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  slug: z.string().trim().min(1).max(80),
  visitorName: z.string().trim().min(2).max(100),
  visitorPhone: z.string().trim().max(30).optional(),
  visitorEmail: z.string().trim().email().optional().or(z.literal('')),
  note: z.string().trim().max(240).optional(),
  city: z.string().trim().max(60).optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Enter your name to offer a handshake.' }, { status: 400 });
  try {
    await enforceRateLimit('handshake', 10, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const token = randomBytes(8).toString('base64url');
  const { error } = await getControlPlaneAdmin().from('digital_handshakes').insert({
    token,
    tenant_id: card.tenant.id,
    visitor_name: parsed.data.visitorName,
    visitor_phone: parsed.data.visitorPhone || null,
    visitor_email: parsed.data.visitorEmail || null,
    visitor_note: parsed.data.note || null,
    city: parsed.data.city || null,
    owner_confirmed: false,
    visitor_confirmed: true,
  });
  if (error) return NextResponse.json({ ok: false, error: 'Could not save handshake.' }, { status: 500 });

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'handshake',
    title: `Digital handshake from ${parsed.data.visitorName}`,
    body: parsed.data.note || 'Tap to confirm and earn +30 XP.',
    href: '/dashboard?tab=arcade',
  });

  return NextResponse.json({ ok: true, token, thankYouUrl: `/thanks/${card.tenant.slug}?name=${encodeURIComponent(parsed.data.visitorName)}&action=handshake` });
}
