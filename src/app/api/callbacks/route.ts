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
  phone: z.string().trim().min(7).max(30),
  preferredTime: z.string().trim().max(80).optional(),
  topic: z.string().trim().max(240).optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Provide your name and phone number.' }, { status: 400 });
  try {
    await enforceRateLimit('callback', 10, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const { error } = await getControlPlaneAdmin().from('callback_requests').insert({
    tenant_id: card.tenant.id,
    visitor_name: parsed.data.visitorName,
    phone: parsed.data.phone,
    preferred_time: parsed.data.preferredTime || null,
    topic: parsed.data.topic || null,
  });
  if (error) return NextResponse.json({ ok: false, error: 'Could not save callback request.' }, { status: 500 });

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'callback',
    title: `Callback requested by ${parsed.data.visitorName}`,
    body: `${parsed.data.phone}${parsed.data.preferredTime ? ` · ${parsed.data.preferredTime}` : ''}`,
    href: '/dashboard?tab=ops',
  });
  return NextResponse.json({ ok: true, thankYouUrl: `/thanks/${card.tenant.slug}?name=${encodeURIComponent(parsed.data.visitorName)}&action=callback` });
}
