import Link from 'next/link';
import { ArrowRight, Lock, MapPin, Nfc, Search, Users } from 'lucide-react';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { searchDirectory } from '@/lib/platform/control-plane';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { loadNfcSecurityPolicy } from '@/lib/platform/tap-gate';
import type { DirectoryListing } from '@/types/platform';
import { BackButton } from '@/components/site/BackButton';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Founder directory | Velox Connect',
  description: 'Find founders and business owners on Velox Connect and open their digital card.',
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function FounderCard({ founder }: { founder: DirectoryListing }) {
  const role = [founder.job_title, founder.business_name].filter(Boolean).join(' · ');
  return (
    <Link
      href={`/c/${founder.slug}`}
      className="group flex flex-col rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-5 transition hover:border-emerald-500/40 hover:bg-zinc-900"
    >
      <div className="flex items-start gap-3">
        {founder.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={founder.avatar_url}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-12 w-12 shrink-0 rounded-2xl border border-zinc-800 object-cover"
          />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-sm font-bold text-emerald-300">
            {initials(founder.full_name)}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="break-words text-base font-bold text-white group-hover:text-emerald-300">{founder.full_name}</h2>
          {role ? <p className="break-words text-xs text-zinc-400">{role}</p> : null}
        </div>
      </div>

      {founder.industry || founder.city ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-zinc-400">
          {founder.industry ? <span className="font-semibold text-zinc-300">{founder.industry.replace(/,(?!\s)/g, ', ')}</span> : null}
          {founder.city ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0" />
              {founder.city.replace(/,(?!\s)/g, ', ')}
            </span>
          ) : null}
        </p>
      ) : null}

      {founder.bio ? <p className="mt-2 line-clamp-3 break-words text-xs leading-relaxed text-zinc-400">{founder.bio}</p> : null}

      {founder.tags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {founder.tags.slice(0, 6).map((tag) => (
            <span key={tag} className="rounded-full border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-300">
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-xs font-bold text-emerald-400">
        View card
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}

export default async function DirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const policy = await loadNfcSecurityPolicy();
  if (policy.globalNfcTapOnly) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100">
        <div className="mx-auto max-w-3xl px-4 py-12 text-center">
          <BackButton href="/" className="mb-8 inline-flex" />
          <div className="mx-auto space-y-4 rounded-[2rem] border border-amber-400/40 bg-zinc-900/90 p-8 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
              <Lock className="h-7 w-7" />
            </div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
              <Nfc className="h-3.5 w-3.5" /> Velox Connect • Protected Network
            </p>
            <h1 className="text-2xl font-extrabold text-white">Profiles Are NFC-Tap-Only</h1>
            <p className="mx-auto max-w-md text-sm text-zinc-400">
              For member privacy, individual cards are hidden from direct browser browsing and unlock only when you tap a physical Velox NFC card.
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2 text-xs font-bold">
              <Link href="/" className="rounded-xl bg-emerald-500 px-4 py-2.5 text-zinc-950 hover:bg-emerald-400">
                Velox Home
              </Link>
              <Link href="/request" className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-amber-200 hover:bg-amber-500/20">
                Order Your Card
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { q = '' } = await searchParams;
  const query = q.trim().slice(0, 120);

  let founders: DirectoryListing[] = [];
  let failed = false;
  try {
    founders = await searchDirectory(query, 60);
  } catch (error) {
    console.error('[directory] search failed', error);
    failed = true;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/70 pb-4">
          <div className="flex items-center gap-3">
            <BackButton href="/" />
            <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Nfc className="h-4 w-4" />
              </span>
              Velox Connect
            </Link>
          </div>
          <Link
            href="/request"
            className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Request card
          </Link>
        </header>

        <section className="mt-8">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Users className="h-3.5 w-3.5" />
            Founder directory
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Meet founders and business owners
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
            Members who chose to be listed. Search by name, business, industry, city or what they do, then open their card to
            save their contact or send your catalog.
          </p>

          <form action="/directory" className="mt-5 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
              <input
                name="q"
                aria-label="Search founders"
                type="search"
                defaultValue={query}
                placeholder="e.g. packaging Ahmedabad, fintech, textiles"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-emerald-500/70"
              />
            </div>
            <button type="submit" className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400">
              Search
            </button>
          </form>
        </section>

        <section className="mt-6">
          {failed ? (
            <p className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
              The directory is not available right now. Please try again in a minute.
            </p>
          ) : founders.length === 0 ? (
            <p className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-center text-sm text-zinc-400">
              {query ? `No founders match “${query}”.` : 'No founders are listed yet.'}
            </p>
          ) : (
            <>
              <p className="mb-3 text-xs text-zinc-500">
                {founders.length} {founders.length === 1 ? 'founder' : 'founders'}
                {query ? ` matching “${query}”` : ''}
              </p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {founders.map((founder) => (
                  <FounderCard key={founder.tenant_id} founder={founder} />
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
