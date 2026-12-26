import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { processDueFollowUps } from '@/lib/integrations/messaging';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { ok: false, notConfigured: true, error: 'CRON_SECRET is not configured.', missingEnv: ['CRON_SECRET'] },
      { status: 503 }
    );
  }
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized.' }, { status: 401 });
  }

  const summary = await processDueFollowUps(30);
  return NextResponse.json({ ok: true, ...summary });
}
