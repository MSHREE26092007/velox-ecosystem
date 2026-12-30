import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get('ticket') ?? '').trim().toUpperCase();
  if (!code) return NextResponse.json({ ok: false, error: 'Provide ticket code.' }, { status: 400 });
  const { data } = await getControlPlaneAdmin()
    .from('service_requests')
    .select('ticket_code, subject, category, priority, status, resolution_note, updated_at')
    .eq('ticket_code', code)
    .maybeSingle();
  if (!data) return NextResponse.json({ ok: false, error: 'Ticket not found.' }, { status: 404 });
  return NextResponse.json({ ok: true, ticket: data });
}

const postSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  requesterName: z.string().trim().min(2).max(100),
  requesterContact: z.string().trim().min(5).max(120),
  category: z.string().trim().max(40).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent']).optional(),
  subject: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(1500),
});

export async function POST(req: Request) {
  const parsed = postSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Complete all service ticket fields.' }, { status: 400 });
  try {
    await enforceRateLimit('ticket', 10, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const ticketCode = `SRV-${randomBytes(3).toString('hex').toUpperCase()}`;
  const { error } = await getControlPlaneAdmin().from('service_requests').insert({
    ticket_code: ticketCode,
    tenant_id: card.tenant.id,
    requester_name: parsed.data.requesterName,
    requester_contact: parsed.data.requesterContact,
    category: parsed.data.category || 'general',
    priority: parsed.data.priority ?? 'normal',
    subject: parsed.data.subject,
    description: parsed.data.description,
  });
  if (error) return NextResponse.json({ ok: false, error: 'Could not create ticket.' }, { status: 500 });

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'service_ticket',
    title: `${ticketCode}: ${parsed.data.subject}`,
    body: `${parsed.data.requesterName} (${parsed.data.priority ?? 'normal'})`,
    href: '/dashboard?tab=ops',
  });
  return NextResponse.json({ ok: true, ticketCode });
}
