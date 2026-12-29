import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  slug: z.string().trim().min(1).max(80),
  authorName: z.string().trim().min(2).max(100),
  authorCompany: z.string().trim().max(100).optional(),
  message: z.string().trim().min(4).max(400),
  rating: z.coerce.number().int().min(1).max(5).default(5),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Please share your name and appreciation message.' }, { status: 400 });
  try {
    await enforceRateLimit('apprec', 6, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const { error } = await getControlPlaneAdmin().from('appreciation_notes').insert({
    tenant_id: card.tenant.id,
    author_name: parsed.data.authorName,
    author_company: parsed.data.authorCompany || null,
    message: parsed.data.message,
    rating: parsed.data.rating,
    status: 'pending',
  });
  if (error) return NextResponse.json({ ok: false, error: 'Could not send your note. Please try again.' }, { status: 500 });

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'appreciation',
    title: `New appreciation note from ${parsed.data.authorName}`,
    body: 'Approve in Identity tab to display on your card.',
    href: '/dashboard?tab=identity',
  });
  return NextResponse.json({ ok: true, message: 'Thank you! Your appreciation note is awaiting owner approval.' });
}
