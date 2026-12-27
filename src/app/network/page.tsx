import Link from 'next/link';
import { ArrowLeft, Nfc, ShieldCheck } from 'lucide-react';
import { MiniLinkedInFeed } from '@/components/network/MiniLinkedInFeed';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { NETWORK_POST_TYPES } from '@/lib/location/geo';
import {
  loadNetworkFeed,
  loadNetworkMemberProfiles,
  loadNetworkStats,
  loadSuggestedMembers,
  type NetworkFilter,
} from '@/lib/platform/network';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Velox Network — Mini LinkedIn | Velox Connect',
  description: 'Posts, hiring updates, showcases, and live GPS check-ins from Velox NFC card founders.',
};

export default async function NetworkPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; author?: string }>;
}) {
  const { filter: rawFilter, author } = await searchParams;
  const allowedFilters: string[] = ['all', 'following', ...NETWORK_POST_TYPES];
  const filter: NetworkFilter = rawFilter && allowedFilters.includes(rawFilter)
    ? (rawFilter as NetworkFilter)
    : 'all';

  const user = await getSessionUser().catch(() => null);
  const tenant = user ? await getMyTenant().catch(() => null) : null;
  const activeTenant = tenant && tenant.provisioning_state === 'active' ? tenant : null;

  const [posts, suggested, viewerProfiles, stats] = await Promise.all([
    loadNetworkFeed({
      viewerTenantId: activeTenant?.id ?? null,
      filter: filter === 'following' && !activeTenant ? 'all' : filter,
      authorSlug: author ?? null,
      limit: 30,
    }).catch(() => []),
    loadSuggestedMembers(activeTenant?.id ?? null, 8).catch(() => []),
    activeTenant ? loadNetworkMemberProfiles([activeTenant.id]).catch(() => new Map()) : Promise.resolve(new Map()),
    activeTenant ? loadNetworkStats(activeTenant.id).catch(() => null) : Promise.resolve(null),
  ]);

  const viewer = activeTenant
    ? viewerProfiles.get(activeTenant.id) ?? {
        tenantId: activeTenant.id,
        slug: activeTenant.slug,
        fullName: activeTenant.full_name,
        businessName: activeTenant.business_name ?? null,
        jobTitle: activeTenant.job_title ?? null,
        industry: null,
        city: null,
        bio: null,
        avatarUrl: null,
      }
    : null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                <Nfc className="h-5 w-5" />
              </span>
              Velox Network
            </Link>
            <span className="hidden rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 sm:inline-flex">
              Mini LinkedIn
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link href="/directory" className="hidden rounded-xl px-3 py-2 text-zinc-300 hover:text-white sm:inline-flex">
              Directory
            </Link>
            <ThemeToggle />
            {activeTenant ? (
              <Link href="/dashboard" className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-bold text-zinc-950 hover:bg-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" /> Dashboard
              </Link>
            ) : (
              <Link href="/login?next=/network" className="rounded-xl border border-zinc-700 px-3.5 py-2 text-zinc-200 hover:border-amber-400">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="px-4 py-6 sm:px-6 lg:px-8">
        {author ? (
          <div className="mx-auto mb-4 flex max-w-6xl items-center gap-2 text-xs text-zinc-400">
            <Link href="/network" className="inline-flex items-center gap-1 text-emerald-300 hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" /> All posts
            </Link>
            <span>· Showing posts by @{author}</span>
          </div>
        ) : null}
        <MiniLinkedInFeed
          viewer={viewer}
          stats={stats}
          activeFilter={filter}
          initialPosts={posts}
          suggestedMembers={suggested}
        />
      </div>
    </div>
  );
}
