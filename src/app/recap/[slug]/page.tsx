import Link from 'next/link';
import { Award, Flame, Sparkles } from 'lucide-react';
import { loadPublicCard } from '@/lib/platform/cards';
import { loadCardStats } from '@/lib/platform/card-stats';
import { computeBadgeProgress } from '@/lib/platform/experience';
import { xpToLevel } from '@/lib/experience/gamification';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Annual Networking Recap | Velox Connect' };

export default async function RecapPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <Link href="/" className="text-sm text-amber-300 underline">Recap not found — Back Home</Link>
      </main>
    );
  }
  const [stats, badgeInfo] = await Promise.all([
    loadCardStats(card.tenant.id).catch(() => ({ today: 0, last7: 0, last30: 0, nfc30: 0, qr30: 0, daily: [] })),
    computeBadgeProgress(card.tenant.id),
  ]);
  const lvl = xpToLevel(badgeInfo.xp);
  const year = new Date().getFullYear();

  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-[#120d05] to-black px-4 py-10 text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-5 text-center">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-1 text-[10px] font-bold uppercase tracking-[0.28em] text-amber-300">
          <Sparkles className="h-3 w-3" /> {year} Networking Recap
        </p>
        <h1 className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-4xl font-extrabold text-transparent">
          {card.profile.full_name}
        </h1>
        <div className="grid gap-3 sm:grid-cols-2 text-left">
          <div className="rounded-3xl border border-amber-500/35 bg-zinc-950 p-5">
            <p className="text-xs text-zinc-400">Views (Last 30 Days)</p>
            <p className="mt-1 font-mono text-4xl font-extrabold text-amber-300">{stats.last30}</p>
            <p className="text-xs text-zinc-500">{stats.nfc30} NFC taps · {stats.qr30} QR scans</p>
          </div>
          <div className="rounded-3xl border border-amber-500/35 bg-zinc-950 p-5">
            <p className="text-xs text-zinc-400">Networking Level</p>
            <p className="mt-1 font-mono text-4xl font-extrabold text-white">LVL {lvl.level}</p>
            <p className="text-xs text-amber-300">{badgeInfo.xp} XP · <Flame className="inline h-3.5 w-3.5" /> {badgeInfo.streakDays}-day streak</p>
          </div>
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5">
            <p className="text-xs text-zinc-400">Quotes Accepted</p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-emerald-300">{String(badgeInfo.stats.acceptedQuotes)}</p>
          </div>
          <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5">
            <p className="text-xs text-zinc-400">Badges Unlocked</p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-amber-200"><Award className="mr-1 inline h-6 w-6" />{badgeInfo.badges.filter((b) => b.unlocked).length} / {badgeInfo.badges.length}</p>
          </div>
        </div>
        <div className="pt-4">
          <Link href={`/passport/${card.tenant.slug}`} className="rounded-full bg-amber-400 px-6 py-2.5 text-xs font-extrabold text-zinc-950">Open Digital Passport →</Link>
        </div>
      </div>
    </main>
  );
}
