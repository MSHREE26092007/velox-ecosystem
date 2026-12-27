import Link from 'next/link';
import { Megaphone } from 'lucide-react';
import { BackButton } from '@/components/site/BackButton';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Opportunity Noticeboard | Velox Connect' };

export default async function OpportunitiesPage() {
  const { data } = await getControlPlaneAdmin()
    .from('opportunity_notices')
    .select('id, title, category, city, value_note, contact_note, created_at, tenants(full_name, slug)')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(50);

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/" />
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link href="/network" className="rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-zinc-300 hover:border-amber-400/50 hover:text-white">
              Velox Network
            </Link>
            <ThemeToggle />
          </div>
        </div>
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 sm:p-6">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300">
              <Megaphone className="h-4 w-4" /> Velox Network
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">Business Opportunity Noticeboard</h1>
            <p className="mt-1 text-xs text-zinc-400">Live partnerships, distributor calls, bulk requirements, and founder collaborations.</p>
          </div>
          <Link href="/dashboard?tab=arcade" className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-300">
            Post Opportunity
          </Link>
        </header>
        {(data ?? []).length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/50 p-10 text-center">
            <Megaphone className="mx-auto h-9 w-9 text-amber-300/70" />
            <h2 className="mt-3 text-base font-bold text-white">No active notices yet</h2>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-400">
              Be the first Velox founder to post a requirement, partnership lead, or dealer opening.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/dashboard?tab=arcade" className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400">
                Open portal to post
              </Link>
              <Link href="/request" className="rounded-xl border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-amber-400/50">
                Request a Velox card
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {(data ?? []).map((n) => {
              const t = (Array.isArray(n.tenants) ? n.tenants[0] : n.tenants) as { full_name?: string; slug?: string } | null;
              return (
                <article key={n.id as string} className="space-y-2 rounded-3xl border border-amber-500/30 bg-zinc-900/80 p-5 text-xs">
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">{n.category as string}</span>
                  <h2 className="text-base font-bold text-white">{n.title as string}</h2>
                  <p className="text-zinc-400">{[n.city, n.value_note].filter(Boolean).join(' · ')}</p>
                  {n.contact_note ? <p className="text-zinc-300">{n.contact_note as string}</p> : null}
                  {t?.slug ? <Link href={`/c/${t.slug}`} className="inline-block font-semibold text-amber-300 underline">Posted by {t.full_name} →</Link> : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
