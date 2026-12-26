import Link from 'next/link';
import { Handshake } from 'lucide-react';
import { IntroActionButtons } from '@/components/site/IntroActionButtons';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Business Introduction | Velox Connect' };

export default async function IntroPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { data: intro } = await getControlPlaneAdmin()
    .from('business_introductions')
    .select('*, tenants(full_name, business_name, slug)')
    .eq('token', token)
    .maybeSingle();

  if (!intro) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Introduction not found</h1>
          <Link href="/" className="mt-4 inline-block text-xs text-emerald-300 underline">Back to Velox Connect</Link>
        </div>
      </main>
    );
  }

  const host = (Array.isArray(intro.tenants) ? intro.tenants[0] : intro.tenants) as { full_name?: string; business_name?: string; slug?: string } | null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-zinc-100">
      <div className="w-full max-w-lg rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <Handshake className="h-7 w-7 text-emerald-400" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Double Opt-In Introduction</p>
            <h1 className="text-xl font-extrabold text-white">Warm Intro via {host?.full_name ?? 'Velox Member'}</h1>
          </div>
        </div>
        <p className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4 text-sm text-zinc-200">
          {intro.context_note as string}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
            <p className="font-bold text-white">{intro.party_a_name as string}</p>
            <p className="uppercase text-cyan-300">Status: {intro.party_a_status as string}</p>
            {intro.party_a_status === 'pending' ? <IntroActionButtons token={token} party="a" /> : null}
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
            <p className="font-bold text-white">{intro.party_b_name as string}</p>
            <p className="uppercase text-cyan-300">Status: {intro.party_b_status as string}</p>
            {intro.party_b_status === 'pending' ? <IntroActionButtons token={token} party="b" /> : null}
          </div>
        </div>
        {intro.party_a_status === 'accepted' && intro.party_b_status === 'accepted' ? (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            Both parties accepted! You can now connect directly: {[intro.party_a_email, intro.party_b_email].filter(Boolean).join(' ↔ ') || 'Contact the introducer to start the thread.'}
          </div>
        ) : null}
      </div>
    </main>
  );
}
