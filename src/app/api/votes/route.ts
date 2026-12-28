import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({ id: z.string().uuid() });

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid item id.' }, { status: 400 });
  try {
    await enforceRateLimit(`vote:${parsed.data.id}`, 2, 60_000);
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } });
    }
    throw err;
  }

  const admin = getControlPlaneAdmin();
  const { data: row } = await admin.from('feature_votes').select('vote_count').eq('id', parsed.data.id).single();
  if (!row) return NextResponse.json({ ok: false, error: 'Feature request not found.' }, { status: 404 });
  const nextVotes = Number(row.vote_count ?? 0) + 1;
  await admin.from('feature_votes').update({ vote_count: nextVotes }).eq('id', parsed.data.id);
  return NextResponse.json({ ok: true, voteCount: nextVotes });
}
