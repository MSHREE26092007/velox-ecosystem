import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  slug: z.string().trim().min(1).max(80),
  productName: z.string().trim().min(2).max(120),
  visitorName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.email && !parsed.data.phone)) {
    return NextResponse.json({ ok: false, error: 'Provide your name and email or phone.' }, { status: 400 });
  }
  try {
    await enforceRateLimit('waitlist', 10, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const { error } = await getControlPlaneAdmin().from('product_waitlist').insert({
    tenant_id: card.tenant.id,
    product_name: parsed.data.productName,
    visitor_name: parsed.data.visitorName,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
  });
  if (error) return NextResponse.json({ ok: false, error: 'Could not add you to the waitlist. Please try again.' }, { status: 500 });

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'waitlist',
    title: `Waitlist signup: ${parsed.data.productName}`,
    body: parsed.data.visitorName,
    href: '/dashboard?tab=ops',
  });
  return NextResponse.json({ ok: true });
}
