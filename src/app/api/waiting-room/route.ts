import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getTodayIstDay, notifyTenant } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get('slug') ?? '';
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const day = getTodayIstDay();
  const { data } = await getControlPlaneAdmin()
    .from('waiting_room_entries')
    .select('queue_number, visitor_name, status, called_at')
    .eq('tenant_id', card.tenant.id)
    .eq('day_ist', day)
    .in('status', ['waiting', 'called', 'serving'])
    .order('queue_number', { ascending: true });

  const entries = data ?? [];
  const serving = entries.find((e) => e.status === 'serving' || e.status === 'called') ?? null;
  const waitingCount = entries.filter((e) => e.status === 'waiting').length;
  return NextResponse.json({ ok: true, day, serving, waitingCount, queue: entries.slice(0, 20) });
}

const joinSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  visitorName: z.string().trim().min(2).max(100),
  visitorPhone: z.string().trim().max(30).optional(),
  topic: z.string().trim().max(160).optional(),
});

export async function POST(req: Request) {
  const parsed = joinSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Enter your name to join the waiting room.' }, { status: 400 });
  try {
    await enforceRateLimit('waitroom', 10, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  const admin = getControlPlaneAdmin();
  const day = getTodayIstDay();
  const { count } = await admin
    .from('waiting_room_entries')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', card.tenant.id)
    .eq('day_ist', day);
  const queueNumber = (count ?? 0) + 1;

  const { error } = await admin.from('waiting_room_entries').insert({
    tenant_id: card.tenant.id,
    queue_number: queueNumber,
    visitor_name: parsed.data.visitorName,
    visitor_phone: parsed.data.visitorPhone || null,
    topic: parsed.data.topic || null,
    day_ist: day,
    status: 'waiting',
  });
  if (error) return NextResponse.json({ ok: false, error: 'Could not join queue.' }, { status: 500 });

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'waiting_room',
    title: `Queue #${String(queueNumber).padStart(2, '0')}: ${parsed.data.visitorName}`,
    body: parsed.data.topic || 'Waiting in your digital room.',
    href: '/dashboard?tab=ops',
  });
  return NextResponse.json({ ok: true, queueNumber });
}
