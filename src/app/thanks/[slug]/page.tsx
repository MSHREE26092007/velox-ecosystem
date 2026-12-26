import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { MeetingSouvenirCard } from '@/components/experience/MeetingSouvenirCard';
import { SignatureAnimation } from '@/components/experience/SignatureAnimation';
import { loadPublicCard } from '@/lib/platform/cards';
import { loadProfileExperienceMeta } from '@/lib/platform/experience';
import { buildVeloxCardUrl } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Thank You | Velox Connect' };

export default async function ThankYouPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ name?: string; action?: string }>;
}) {
  const { slug } = await params;
  const { name = '', action = 'connect' } = await searchParams;
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <div className="rounded-3xl border border-zinc-800 bg-zinc-950 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Card not found</h1>
          <Link href="/" className="mt-3 inline-block text-xs text-amber-300 underline">Go Home</Link>
        </div>
      </main>
    );
  }
  const meta = await loadProfileExperienceMeta(card.tenant.id);
  const custom = (meta?.thank_you_message as string | null) ?? null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-black via-zinc-950 to-black p-4 text-zinc-100">
      <div className="w-full max-w-lg rounded-[2rem] border border-amber-500/40 bg-zinc-950/90 p-8 text-center shadow-[0_0_60px_rgba(245,158,11,0.12)] space-y-5">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
          <Sparkles className="h-3 w-3" /> Thank You · {action}
        </p>
        <h1 className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-3xl font-extrabold text-transparent">
          {name ? `Thank you, ${name.slice(0, 50)}` : 'Thank you for connecting'}
        </h1>
        <p className="text-sm text-zinc-300">
          {custom || `Your ${action} request has been delivered to ${card.profile.full_name}. Save a meeting souvenir below.`}
        </p>
        <SignatureAnimation
          text={(meta?.signature_text as string | null) || card.profile.full_name}
          style={(meta?.signature_style as 'script' | 'crest' | 'monogram' | undefined) ?? 'script'}
        />
        <div className="flex flex-col items-center gap-3 pt-2">
          <MeetingSouvenirCard
            ownerName={card.profile.full_name}
            businessName={card.profile.business_name}
            visitorName={name.slice(0, 40) || undefined}
            cardUrl={buildVeloxCardUrl(card.tenant.slug)}
          />
          <Link href={`/c/${card.tenant.slug}`} className="text-xs text-amber-200 underline">
            ← Back to {card.profile.full_name}&apos;s card
          </Link>
        </div>
      </div>
    </main>
  );
}
