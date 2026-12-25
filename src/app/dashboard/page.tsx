import Link from 'next/link';
import type { ReactNode } from 'react';
import { CreditCard, DoorOpen, Download, ExternalLink, LogOut, Nfc, ShieldCheck, ShoppingBag, Users } from 'lucide-react';
import { signOutAction } from '@/app/auth/actions';
import { CardStatsPanel } from '@/components/dashboard/CardStatsPanel';
import { DirectoryOptIn } from '@/components/dashboard/DirectoryOptIn';
import { MyCardsPanel } from '@/components/dashboard/MyCardsPanel';
import { ProductManager } from '@/components/dashboard/ProductManager';
import { ProfileEditor } from '@/components/dashboard/ProfileEditor';
import { ReceivedCatalogsList } from '@/components/dashboard/ReceivedCatalogsList';
import { SavedContactsList } from '@/components/dashboard/SavedContactsList';
import { TapModeSwitcher } from '@/components/dashboard/TapModeSwitcher';
import { WalletManager } from '@/components/dashboard/WalletManager';
import { WorkspaceSearch } from '@/components/dashboard/WorkspaceSearch';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { canEditCard } from '@/lib/platform/card-access';
import { listMemberCards } from '@/lib/platform/card-codes';
import { loadCardStats } from '@/lib/platform/card-stats';
import { countPendingApprovals, getDirectoryListing } from '@/lib/platform/control-plane';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requireActiveTenant, showAdminTools, showCardTools } from '@/lib/platform/session';
import { countOpenOrders } from '@/lib/platform/shop';
import { countNewSupportMessages } from '@/lib/platform/support-inbox';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadLeads, loadProducts, loadProfile, loadSavedContacts, loadWalletLedger } from '@/lib/platform/workspace';
import { buildQrCardUrl, buildVeloxCardUrl } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard | Velox Connect' };

const TABS = [
  { id: 'card', label: 'Card' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'leads', label: 'Leads' },
  { id: 'contacts', label: 'Contacts' },
  { id: 'wallets', label: 'Wallets' },
  { id: 'search', label: 'Search' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** The owner's orders to handle and new messages, so neither waits until the owner opens the console. */
async function countOwnerTasks(): Promise<number> {
  const counts = await Promise.all(
    [countOpenOrders(), countNewSupportMessages(), countPendingApprovals()].map((count) =>
      count.catch((error) => {
        console.error('[velox] counting the owner tasks failed:', error);
        return 0;
      })
    )
  );
  return counts[0] + counts[1] + counts[2];
}

export default async function VendorDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { tenant } = await requireActiveTenant('/dashboard');
  const { tab: rawTab } = await searchParams;
  const tab: TabId = TABS.some((item) => item.id === rawTab) ? (rawTab as TabId) : 'card';

  const db = getTenantDb(tenant);
  const ownerId = tenant.owner_user_id;
  const admin = showAdminTools();
  const [profile, isAdmin, ownerTasks, cardOwner] = await Promise.all([
    // Only the card editor needs the full profile. Other tabs can use the member registry.
    tab === 'card' ? loadProfile(db, ownerId).catch((error) => {
      console.error('[velox] dashboard profile unavailable:', error);
      return undefined;
    }) : undefined,
    admin,
    admin.then((enabled) => (enabled ? countOwnerTasks() : 0)),
    showCardTools(),
  ]);

  let content: ReactNode = null;
  if (tab === 'card' && !profile) {
    content = (
      <section role="alert" className="space-y-3 rounded-3xl border border-amber-500/40 bg-zinc-900 p-6">
        <h2 className="text-lg font-bold text-white">{profile === null ? 'Card profile missing' : 'Card editor unavailable'}</h2>
        <p className="text-sm text-zinc-300">
          If the problem continues,{' '}
          <Link href="/contact" className="text-emerald-300 underline">contact Velox support</Link> with your
          card address <code className="break-all text-emerald-300">/c/{tenant.slug}</code>.
        </p>
        <a href="/dashboard" className="inline-block font-semibold text-emerald-300 underline">Reload card</a>
      </section>
    );
  } else if (tab === 'card' && profile) {
    const [listing, stats, cards] = await Promise.all([
      // null means there is no listing. An unavailable listing must not be edited as if it were empty.
      getDirectoryListing(tenant.id).catch((error) => {
        console.error('[velox] directory listing unavailable:', error);
        return undefined;
      }),
      loadCardStats(tenant.id).catch((error) => {
        console.error('[velox] card stats unavailable:', error instanceof Error ? error.message : error);
        return null;
      }),
      listMemberCards(tenant.id).catch((error) => {
        console.error('[velox] member cards unavailable:', error instanceof Error ? error.message : error);
        return null;
      }),
    ]);
    const editable = await canEditCard(tenant, cards?.length, cardOwner).catch((error) => {
      console.error('[velox] checking card access failed:', error);
      return null;
    });
    const qrUrl = buildQrCardUrl(tenant.slug);
    content = (
      <div className="space-y-6">
        {stats ? <CardStatsPanel stats={stats} /> : null}
        {cards ? <MyCardsPanel cards={cards} direct={Boolean(tenant.card_uid)} /> : (
          <p className="text-sm text-amber-200">Linked cards are unavailable. <Link href="/contact" className="underline">Contact support</Link></p>
        )}
        {editable ? (
          <>
            <ProfileEditor key={profile.id} profile={profile} />
            <TapModeSwitcher key={`${profile.tap_mode}:${profile.direct_redirect_url ?? ''}`} profile={profile} />
          </>
        ) : editable === null ? (
          <p role="alert" className="text-sm text-amber-200">Card editing is temporarily unavailable. Try again later.</p>
        ) : cards ? (
          <section className="space-y-2 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
            <h2 className="font-bold text-white">Your card profile</h2>
            <p className="text-sm text-zinc-300">Only the Velox Connect founder can update your card details, tap destination, and NFC card programming.</p>
            <Link className="inline-block text-sm font-semibold text-emerald-300" href="/contact">Request a profile update</Link>
          </section>
        ) : null}
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
          <h2 className="text-base font-bold text-white">Share with a QR code</h2>
          <p className="mt-1 text-xs text-zinc-400">
            For people whose phone has no NFC: show this on your screen, or print it on flyers and stalls. Scans are counted
            in Card activity.
          </p>
          <div className="mt-4 flex justify-center">
            <QrCodePanel value={qrUrl} filenamePrefix={`velox-qr-${tenant.slug}`} size={200} caption={qrUrl} />
          </div>
        </section>
        {listing === undefined ? (
          <p className="text-sm text-amber-200">Directory settings are temporarily unavailable. Your listing is unchanged.</p>
        ) : (
          <DirectoryOptIn
            listing={listing}
            defaults={{ industry: profile.industry ?? '', city: profile.location ?? '', bio: profile.bio ?? '' }}
          />
        )}
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
          <h2 className="text-base font-bold text-white">Your data</h2>
          <p className="mt-1 text-xs text-zinc-400">
            {tenant.project_ref ? (
              <>
                Everything lives in your own private database (project{' '}
                <code className="text-zinc-300">{tenant.project_ref}</code>).
              </>
            ) : (
              'Everything in your workspace is kept apart from other members.'
            )}{' '}
            Download a full copy any time.
          </p>
          <a
            href="/dashboard/export"
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            Download my data (JSON)
          </a>
        </section>
      </div>
    );
  } else if (tab === 'catalog') {
    content = <ProductManager initialProducts={await loadProducts(db, ownerId)} />;
  } else if (tab === 'leads') {
    content = (
      <ReceivedCatalogsList
        vendorName={tenant.business_name || tenant.full_name}
        initialConnections={await loadLeads(db, ownerId)}
      />
    );
  } else if (tab === 'contacts') {
    content = <SavedContactsList initialContacts={await loadSavedContacts(db, ownerId)} />;
  } else if (tab === 'wallets') {
    const ledger = await loadWalletLedger(db);
    content = <WalletManager initialWallets={ledger.wallets} initialTransactions={ledger.transactions} />;
  } else {
    content = <WorkspaceSearch />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <header className="flex flex-col gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400 hover:text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Velox Connect
            </Link>
            <h1 className="mt-1 break-words text-2xl font-bold text-white">Welcome, {profile?.full_name ?? tenant.full_name}</h1>
            <Link
              href={`/c/${tenant.slug}`}
              className="mt-1 inline-flex max-w-full items-center gap-1.5 break-all font-mono text-xs text-zinc-400 hover:text-emerald-300"
            >
              {buildVeloxCardUrl(tenant.slug).replace('https://', '')}
              <ExternalLink className="h-3 w-3 shrink-0" />
            </Link>
          </div>

          <div className="flex flex-wrap gap-2">
            {isAdmin ? (
              <Link
                href="/owner"
                className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20"
              >
                Owner console
                {ownerTasks ? (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">{ownerTasks} to do</span>
                ) : null}
              </Link>
            ) : null}
            <Link
              href="/directory"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <Users className="h-4 w-4 shrink-0 text-emerald-400" />
              Directory
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <ShoppingBag className="h-4 w-4 shrink-0 text-emerald-400" />
              Buy cards
            </Link>
            {cardOwner ? (
              <Link
                href="/owner/clients"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
              >
                <Nfc className="h-4 w-4 shrink-0" />
                Card clients
              </Link>
            ) : null}
            <Link
              href="/checkin"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <DoorOpen className="h-4 w-4 shrink-0 text-emerald-400" />
              Entry check-in
            </Link>
            <Link
              href="/pos"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <CreditCard className="h-4 w-4 shrink-0" />
              Velox Pay POS
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 px-3.5 py-2 text-xs font-semibold text-zinc-400 hover:border-zinc-600 hover:text-white"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                Sign out
              </button>
            </form>
          </div>
        </header>

        <nav className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Dashboard sections">
          <div className="flex w-max gap-1 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-1">
            {TABS.map((item) => (
              <Link
                key={item.id}
                href={item.id === 'card' ? '/dashboard' : `/dashboard?tab=${item.id}`}
                aria-current={item.id === tab ? 'page' : undefined}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  item.id === tab ? 'bg-emerald-500 text-zinc-950' : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>

        {content}
      </div>
    </div>
  );
}
