import Link from 'next/link';
import { Megaphone } from 'lucide-react';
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
    <main className="min-h-screen bg-black px-4 py-10 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300"><Megaphone className="h-4 w-4" /> Velox Network</p>
            <h1 className="text-3xl font-extrabold text-white">Business Opportunity Noticeboard</h1>
          </div>
          <Link href="/dashboard?tab=arcade" className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950">Post Opportunity</Link>
        </header>
        <div className="grid gap-3 md:grid-cols-2">
          {(data ?? []).length === 0 ? (
            <p className="text-sm text-zinc-400">No active notices yet — post the first opportunity from your portal.</p>
          ) : (
            (data ?? []).map((n) => {
              const t = (Array.isArray(n.tenants) ? n.tenants[0] : n.tenants) as { full_name?: string; slug?: string } | null;
              return (
                <article key={n.id as string} className="rounded-3xl border border-amber-500/30 bg-zinc-950 p-5 text-xs space-y-2">
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">{n.category as string}</span>
                  <h2 className="text-base font-bold text-white">{n.title as string}</h2>
                  <p className="text-zinc-400">{[n.city, n.value_note].filter(Boolean).join(' · ')}</p>
                  {n.contact_note ? <p className="text-zinc-300">{n.contact_note as string}</p> : null}
                  {t?.slug ? <Link href={`/c/${t.slug}`} className="inline-block font-semibold text-amber-300 underline">Posted by {t.full_name} →</Link> : null}
                </article>
              );
            })
          )}
        </div>
      </div>
    </main>
  );
}
