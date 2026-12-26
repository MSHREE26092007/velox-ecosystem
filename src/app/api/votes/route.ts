import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { enforceRateLimit } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({ id: z.string().uuid() });

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Invalid item id.' }, { status: 400 });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  await enforceRateLimit(`vote:${ip}:${parsed.data.id}`, 2, 60);

  const admin = getControlPlaneAdmin();
  const { data: row } = await admin.from('feature_votes').select('vote_count').eq('id', parsed.data.id).single();
  if (!row) return NextResponse.json({ ok: false, error: 'Feature request not found.' }, { status: 404 });
  const nextVotes = Number(row.vote_count ?? 0) + 1;
  await admin.from('feature_votes').update({ vote_count: nextVotes }).eq('id', parsed.data.id);
  return NextResponse.json({ ok: true, voteCount: nextVotes });
}
