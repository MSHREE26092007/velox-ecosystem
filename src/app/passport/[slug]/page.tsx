import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { BusinessGlobe3D } from '@/components/experience/BusinessGlobe3D';
import { MeetingSouvenirCard } from '@/components/experience/MeetingSouvenirCard';
import { SignatureAnimation } from '@/components/experience/SignatureAnimation';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { loadPublicCard } from '@/lib/platform/cards';
import { computeBadgeProgress, loadPublicCardExperience } from '@/lib/platform/experience';
import { buildVeloxCardUrl } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Digital Business Passport | Velox Connect' };

export default async function PassportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <Link href="/" className="text-sm text-amber-300 underline">Passport not found — Back Home</Link>
      </main>
    );
  }
  const [exp, badgeInfo] = await Promise.all([
    loadPublicCardExperience(card.tenant.id),
    computeBadgeProgress(card.tenant.id),
  ]);
  const legacy = Boolean(exp.meta?.legacy_mode);
  const passportNo = `VLX-${card.tenant.id.slice(0, 8).toUpperCase()}`;
  const cardUrl = buildVeloxCardUrl(card.tenant.slug);
  const unlocked = badgeInfo.badges.filter((b) => b.unlocked);

  return (
    <main className="min-h-screen bg-gradient-to-b from-black via-zinc-950 to-black px-4 py-8 text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-6">
        <article className="rounded-[2.25rem] border border-amber-400/50 bg-gradient-to-br from-zinc-950 via-[#141008] to-black p-6 shadow-[0_0_80px_rgba(245,158,11,0.12)] sm:p-8 space-y-6">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-amber-500/30 pb-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-amber-300">
                {legacy ? 'Archival Business Legacy Dossier' : 'Velox Digital Business Passport'}
              </p>
              <h1 className="mt-1 bg-gradient-to-r from-amber-200 to-yellow-500 bg-clip-text text-3xl font-extrabold text-transparent">
                {card.profile.business_name || card.profile.full_name}
              </h1>
              <p className="mt-1 text-sm text-zinc-300">{card.profile.full_name}{card.profile.job_title ? ` · ${card.profile.job_title}` : ''}</p>
            </div>
            <div className="text-right font-mono text-xs">
              <p className="text-amber-300">{passportNo}</p>
              <p className="text-zinc-400">{badgeInfo.xp} XP · {unlocked.length} badges</p>
              {exp.meta?.verification_status === 'verified' ? (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                  <ShieldCheck className="h-3 w-3" /> Verified
                </p>
              ) : null}
            </div>
          </header>

          {exp.meta?.legacy_statement ? (
            <blockquote className="rounded-2xl border border-amber-500/30 bg-black/60 p-4 text-sm italic text-amber-100">
              &ldquo;{String(exp.meta.legacy_statement)}&rdquo;
              {exp.meta.successor_name ? <footer className="mt-2 not-italic text-xs text-zinc-400">Steward / Successor: {String(exp.meta.successor_name)}</footer> : null}
            </blockquote>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-2xl border border-zinc-800 bg-black/60 p-3"><p className="text-zinc-500">Founded</p><p className="font-mono font-bold text-amber-200">{String(exp.meta?.founded_on ?? '—')}</p></div>
            <div className="rounded-2xl border border-zinc-800 bg-black/60 p-3"><p className="text-zinc-500">GSTIN</p><p className="font-mono font-bold text-white">{card.profile.gst_number || 'Not listed'}</p></div>
            <div className="rounded-2xl border border-zinc-800 bg-black/60 p-3"><p className="text-zinc-500">Base City</p><p className="font-bold text-white">{card.profile.location || 'India'}</p></div>
          </div>

          {unlocked.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">Achievement Stamps</p>
              <div className="flex flex-wrap gap-2 text-xs">
                {unlocked.map((b) => (
                  <Link key={b.id} href={`/certificate/${card.tenant.id}/${b.id}`} className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-1 font-semibold text-amber-200 hover:bg-amber-500/20">
                    {b.title}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-col items-center gap-4 border-t border-amber-500/20 pt-5 sm:flex-row sm:justify-between">
            <QrCodePanel value={cardUrl} size={130} showDownloads={false} caption={`velox-connect /c/${card.tenant.slug}`} />
            <div className="flex flex-col items-center gap-3">
              <SignatureAnimation text={(exp.meta?.signature_text as string | null) || card.profile.full_name} style={(exp.meta?.signature_style as 'script' | 'crest' | 'monogram' | undefined) ?? 'script'} />
              <MeetingSouvenirCard ownerName={card.profile.full_name} businessName={card.profile.business_name} cardUrl={cardUrl} />
            </div>
          </div>
        </article>

        <BusinessGlobe3D pins={exp.globePins} />
        <p className="text-center text-xs"><Link href={`/c/${card.tenant.slug}`} className="text-amber-300 underline">← Return to card</Link></p>
      </div>
    </main>
  );
}
