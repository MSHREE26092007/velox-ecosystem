import { NextResponse } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { data } = await getControlPlaneAdmin()
    .from('gamification_profiles')
    .select('xp, streak_days, tenants(full_name, business_name, slug)')
    .eq('opt_in_leaderboard', true)
    .order('xp', { ascending: false })
    .limit(25);

  const leaders = (data ?? []).map((r, idx) => {
    const t = (Array.isArray(r.tenants) ? r.tenants[0] : r.tenants) as { full_name?: string; business_name?: string; slug?: string } | null;
    return {
      rank: idx + 1,
      name: t?.full_name ?? 'Member',
      business: t?.business_name ?? null,
      slug: t?.slug ?? '',
      xp: Number(r.xp),
      streakDays: Number(r.streak_days),
    };
  });
  return NextResponse.json({ ok: true, leaders });
}
