import Link from 'next/link';
import type { ReactNode } from 'react';
import { CreditCard, DoorOpen, Download, ExternalLink, FileEdit, LogOut, Mail, Monitor, Printer, ShieldCheck, ShoppingBag, Sparkles, Users } from 'lucide-react';
import { signOutAction } from '@/app/auth/actions';
import { ArcadeGrowthPanel } from '@/components/dashboard/ArcadeGrowthPanel';
import { BookingManager } from '@/components/dashboard/BookingManager';
import { CardStatsPanel } from '@/components/dashboard/CardStatsPanel';
import { CrmPipelinePanel } from '@/components/dashboard/CrmPipelinePanel';
import { CustomerCardSummary } from '@/components/dashboard/CustomerCardSummary';
import { DashboardLockButton } from '@/components/dashboard/DashboardLockButton';
import { DashboardNfcLockScreen } from '@/components/dashboard/DashboardNfcLockScreen';
import { DirectoryOptIn } from '@/components/dashboard/DirectoryOptIn';
import { DocumentsManager } from '@/components/dashboard/DocumentsManager';
import { EmailSignaturePanel } from '@/components/dashboard/EmailSignaturePanel';
import { GrowthAiPanel } from '@/components/dashboard/GrowthAiPanel';
import { IdentityStudioPanel } from '@/components/dashboard/IdentityStudioPanel';
import { IdVaultPanel } from '@/components/dashboard/IdVaultPanel';
import { LocationSharesPanel } from '@/components/dashboard/LocationSharesPanel';
import { MeetingBackgroundPanel } from '@/components/dashboard/MeetingBackgroundPanel';
import { MeetingNotesPanel } from '@/components/dashboard/MeetingNotesPanel';
import { MyCardsPanel } from '@/components/dashboard/MyCardsPanel';
import { NetworkingEventsPanel } from '@/components/dashboard/NetworkingEventsPanel';
import { NetworkingHubPanel } from '@/components/dashboard/NetworkingHubPanel';
import { OpsWorkspacePanel } from '@/components/dashboard/OpsWorkspacePanel';
import { PrivacyCenter } from '@/components/dashboard/PrivacyCenter';
import { ProductManager } from '@/components/dashboard/ProductManager';
import { ReceivedCatalogsList } from '@/components/dashboard/ReceivedCatalogsList';
import { SavedContactsList } from '@/components/dashboard/SavedContactsList';
import { SecurityTrustPanel } from '@/components/dashboard/SecurityTrustPanel';
import { WalletManager } from '@/components/dashboard/WalletManager';
import { WorkspaceSearch } from '@/components/dashboard/WorkspaceSearch';
import { PasskeySecurityPanel } from '@/components/security/PasskeySecurityPanel';
import { NotificationBell } from '@/components/site/NotificationBell';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { getIntegrationStatuses } from '@/lib/integrations/status';
import { listMemberCards } from '@/lib/platform/card-codes';
import { loadCardStats } from '@/lib/platform/card-stats';
import { loadUnifiedConnections } from '@/lib/platform/connections';
import { getControlPlaneAdmin, getDirectoryListing, isPlatformAdmin } from '@/lib/platform/control-plane';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import {
  computeBadgeProgress,
  loadProfileExperienceMeta,
  loadTenantArcadeData,
  loadTenantOpsData,
} from '@/lib/platform/experience';
import { loadNetworkingHubData, loadRevenueAttribution } from '@/lib/platform/features50';
import { listNetworkingEventsWithMatches, loadGrowthSummary } from '@/lib/platform/growth';
import { listOwnerIdVaultData } from '@/lib/platform/id-vault';
import { loadMeetingNotesForTenant } from '@/lib/platform/meeting-notes';
import { loadLocationSharesForTenant } from '@/lib/platform/network';
import {
  getBookingSettings,
  listAppointments,
  listSalesDocuments,
  listSmartLinks,
  listTenantPrivacyData,
  loadCrmMap,
} from '@/lib/platform/saas';
import { requireActiveTenant } from '@/lib/platform/session';
import { countOpenOrders } from '@/lib/platform/shop';
import { evaluateDashboardUnlock } from '@/lib/platform/tap-gate';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadLeads, loadProducts, loadProfile, loadWalletLedger } from '@/lib/platform/workspace';
import { buildQrCardUrl, buildVeloxCardUrl, VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Customer Portal | Velox Connect' };

const TABS = [
  { id: 'card', label: 'My Card' },
  { id: 'signature', label: 'Email Signature' },
  { id: 'background', label: 'Meeting Background' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'leads', label: 'Leads & CRM' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'quotes', label: 'Quotes & GST' },
  { id: 'ops', label: 'Ops & Queue' },
  { id: 'identity', label: 'Identity Studio' },
  { id: 'arcade', label: 'XP & Club' },
  { id: 'growth', label: 'Growth & AI' },
  { id: 'network', label: 'Network' },
  { id: 'events', label: 'Events' },
  { id: 'trust', label: 'Trust & Docs' },
  { id: 'vault', label: 'ID Vault' },
  { id: 'privacy', label: 'Privacy & Links' },
  { id: 'contacts', label: 'Connections (A–Z)' },
  { id: 'notes', label: 'Meeting Notes' },
  { id: 'locations', label: 'Live Location' },
  { id: 'wallets', label: 'Wallets' },
  { id: 'search', label: 'Search' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default async function VendorDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { user, tenant } = await requireActiveTenant('/dashboard');
  const [dashLock, isAdmin] = await Promise.all([
    evaluateDashboardUnlock({ tenantId: tenant.id, userId: user.id }),
    isPlatformAdmin(user.id).catch(() => false),
  ]);
  if (!dashLock.unlocked) {
    return (
      <DashboardNfcLockScreen
        memberName={tenant.full_name}
        slug={tenant.slug}
        unlockMinutes={dashLock.ttlMinutes}
        hasCardCode={dashLock.cardCodes.length > 0}
        isAdmin={isAdmin}
      />
    );
  }
  const { tab: rawTab } = await searchParams;
  const openOrders = isAdmin ? await countOpenOrders().catch(() => 0) : 0;
  const tab: TabId = TABS.some((item) => item.id === rawTab) ? (rawTab as TabId) : 'card';

  const db = getTenantDb(tenant);
  const ownerId = tenant.owner_user_id;
  const profile =
    tab === 'card' || tab === 'signature' || tab === 'background'
      ? await loadProfile(db, ownerId).catch((error) => {
          console.error('[velox] dashboard profile unavailable:', error);
          return undefined;
        })
      : undefined;

  let content: ReactNode = null;
  if (tab === 'card' && !profile) {
    content = (
      <section role="alert" className="space-y-3 rounded-3xl border border-amber-500/40 bg-zinc-900 p-6">
        <h2 className="text-lg font-bold text-white">{profile === null ? 'Card profile missing' : 'Card viewer unavailable'}</h2>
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
    const qrUrl = buildQrCardUrl(tenant.slug);
    content = (
      <div className="space-y-6">
        {stats ? <CardStatsPanel stats={stats} /> : null}
        {cards ? <MyCardsPanel cards={cards} direct={Boolean(tenant.card_uid)} /> : (
          <p className="text-sm text-amber-200">Linked cards are unavailable. <Link href="/contact" className="underline">Contact support</Link></p>
        )}
        <CustomerCardSummary profile={profile} />
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
          <h2 className="text-base font-bold text-white">Share with a QR code</h2>
          <p className="mt-1 text-xs text-zinc-400">
            For people whose phone has no NFC: show this on your screen, or print it on flyers and stalls. Scans are counted
            in Card activity.
          </p>
          <div className="mt-4 flex flex-col items-center gap-3">
            <QrCodePanel value={qrUrl} filenamePrefix={`velox-qr-${tenant.slug}`} size={200} caption={qrUrl} />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/dashboard/standee"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300"
              >
                <Printer className="h-4 w-4" /> Print-Ready QR Standee (A5 / A4)
              </Link>
              <Link
                href="/dashboard?tab=signature"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20"
              >
                <Mail className="h-4 w-4" /> Email Signature
              </Link>
              <Link
                href="/dashboard?tab=background"
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
              >
                <Monitor className="h-4 w-4 text-emerald-400" /> Meeting Background
              </Link>
            </div>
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
  } else if (tab === 'signature') {
    content = (
      <EmailSignaturePanel
        slug={tenant.slug}
        siteOrigin={VELOX_SITE_ORIGIN}
        cardUrl={buildVeloxCardUrl(tenant.slug)}
        defaults={{
          fullName: profile?.full_name || tenant.full_name || '',
          role: profile?.job_title || tenant.job_title || '',
          business: profile?.business_name || tenant.business_name || '',
          phone: profile?.phone || tenant.phone || '',
          email: profile?.email || tenant.owner_email || '',
        }}
      />
    );
  } else if (tab === 'background') {
    content = (
      <MeetingBackgroundPanel
        slug={tenant.slug}
        cardUrl={buildVeloxCardUrl(tenant.slug)}
        qrUrl={buildQrCardUrl(tenant.slug)}
        defaults={{
          fullName: profile?.full_name || tenant.full_name || '',
          role: profile?.job_title || tenant.job_title || '',
          business: profile?.business_name || tenant.business_name || '',
        }}
      />
    );
  } else if (tab === 'catalog') {
    content = <ProductManager initialProducts={await loadProducts(db, ownerId)} />;
  } else if (tab === 'leads') {
    const [leads, crmMap] = await Promise.all([loadLeads(db, ownerId), loadCrmMap(tenant.id).catch(() => ({}))]);
    content = (
      <div className="space-y-6">
        <CrmPipelinePanel leads={leads} initialCrm={crmMap} />
        <ReceivedCatalogsList
          vendorName={tenant.business_name || tenant.full_name}
          initialConnections={leads}
        />
      </div>
    );
  } else if (tab === 'bookings') {
    const [settings, appointments] = await Promise.all([
      getBookingSettings(tenant.id),
      listAppointments(tenant.id).catch(() => []),
    ]);
    content = <BookingManager initialSettings={settings} initialAppointments={appointments} slug={tenant.slug} />;
  } else if (tab === 'quotes') {
    const [docs, rev] = await Promise.all([
      listSalesDocuments(tenant.id).catch(() => []),
      loadRevenueAttribution(tenant.id).catch(() => null),
    ]);
    content = (
      <div className="space-y-6">
        {rev ? (
          <section className="grid gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4"><p className="text-zinc-400">Invoiced Revenue</p><p className="mt-1 font-mono text-lg font-extrabold text-emerald-300">₹{rev.invoicedTotal.toLocaleString('en-IN')}</p></div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4"><p className="text-zinc-400">Open Quotes</p><p className="mt-1 font-mono text-lg font-extrabold text-cyan-300">₹{rev.quotedTotal.toLocaleString('en-IN')}</p></div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4"><p className="text-zinc-400">Online Paid</p><p className="mt-1 font-mono text-lg font-extrabold text-amber-300">₹{rev.onlinePaidTotal.toLocaleString('en-IN')}</p></div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4"><p className="text-zinc-400">Attribution (NFC / QR)</p><p className="mt-1 font-mono text-lg font-extrabold text-white">{rev.nfcTaps} / {rev.qrScans}</p></div>
          </section>
        ) : null}
        <DocumentsManager initialDocs={docs} />
      </div>
    );
  } else if (tab === 'ops') {
    const ops = await loadTenantOpsData(tenant.id);
    content = (
      <OpsWorkspacePanel
        slug={tenant.slug}
        siteOrigin={VELOX_SITE_ORIGIN}
        initial={ops as Parameters<typeof OpsWorkspacePanel>[0]['initial']}
      />
    );
  } else if (tab === 'identity') {
    const [meta, badgeInfo, apprecRes] = await Promise.all([
      loadProfileExperienceMeta(tenant.id),
      computeBadgeProgress(tenant.id),
      getControlPlaneAdmin()
        .from('appreciation_notes')
        .select('id, author_name, author_company, message, status')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);
    content = (
      <IdentityStudioPanel
        slug={tenant.slug}
        xp={badgeInfo.xp}
        meta={meta as Record<string, unknown> | null}
        pendingAppreciations={(apprecRes.data ?? []) as Array<{ id: string; author_name: string; author_company: string | null; message: string; status: string }>}
      />
    );
  } else if (tab === 'arcade') {
    const arcade = await loadTenantArcadeData(tenant.id);
    content = (
      <ArcadeGrowthPanel
        tenantId={tenant.id}
        businessName={tenant.business_name || tenant.full_name}
        initial={arcade as Parameters<typeof ArcadeGrowthPanel>[0]['initial']}
      />
    );
  } else if (tab === 'growth') {
    const statuses = getIntegrationStatuses();
    const summary = await loadGrowthSummary(tenant.id, tenant.slug);
    content = (
      <GrowthAiPanel
        slug={tenant.slug}
        siteOrigin={VELOX_SITE_ORIGIN}
        aiConfigured={Boolean(statuses.find((s) => s.id === 'ai')?.configured)}
        gstConfigured={Boolean(statuses.find((s) => s.id === 'gst')?.configured)}
        indiaMartConfigured={Boolean(statuses.find((s) => s.id === 'indiamart')?.configured)}
        initial={summary}
      />
    );
  } else if (tab === 'network') {
    const hub = await loadNetworkingHubData(tenant.id);
    content = <NetworkingHubPanel siteOrigin={VELOX_SITE_ORIGIN} initial={hub} />;
  } else if (tab === 'events') {
    const events = await listNetworkingEventsWithMatches(tenant.id).catch(() => []);
    content = <NetworkingEventsPanel initialEvents={events} />;
  } else if (tab === 'trust') {
    const admin = getControlPlaneAdmin();
    const [creds, docs] = await Promise.all([
      admin.from('professional_credentials').select('id, title, issuer, credential_code, status, signer_key_id').eq('tenant_id', tenant.id).order('created_at', { ascending: false }),
      admin.from('secure_documents').select('id, token, title, sha256_hex, download_count, max_downloads, expires_at').eq('tenant_id', tenant.id).order('created_at', { ascending: false }),
    ]);
    content = (
      <SecurityTrustPanel
        siteOrigin={VELOX_SITE_ORIGIN}
        credentials={(creds.data ?? []) as Array<{ id: string; title: string; issuer: string; credential_code: string | null; status: string; signer_key_id: string | null }>}
        documents={(docs.data ?? []) as Array<{ id: string; token: string; title: string; sha256_hex: string | null; download_count: number; max_downloads: number | null; expires_at: string | null }>}
      />
    );
  } else if (tab === 'vault') {
    const vault = await listOwnerIdVaultData(tenant.id).catch(() => ({ documents: [], requests: [] }));
    content = (
      <div className="space-y-6">
        <PasskeySecurityPanel heading="Biometric Vault Lock (Face ID / Fingerprint)" />
        <IdVaultPanel
          ownerName={tenant.full_name}
          initialDocuments={vault.documents}
          initialRequests={vault.requests}
        />
      </div>
    );
  } else if (tab === 'privacy') {
    const [smartLinks, privacyData] = await Promise.all([
      listSmartLinks(tenant.id).catch(() => []),
      listTenantPrivacyData(tenant.id).catch(() => ({ consents: [], deletions: [], verifications: [] })),
    ]);
    content = (
      <PrivacyCenter
        initialLinks={smartLinks}
        consents={privacyData.consents}
        deletions={privacyData.deletions}
        verifications={privacyData.verifications}
        businessNameDefault={tenant.business_name || tenant.full_name}
        siteOrigin={VELOX_SITE_ORIGIN}
      />
    );
  } else if (tab === 'contacts') {
    content = <SavedContactsList initialContacts={await loadUnifiedConnections(tenant)} />;
  } else if (tab === 'notes') {
    const notes = await loadMeetingNotesForTenant(tenant.id).catch(() => []);
    content = <MeetingNotesPanel initialNotes={notes} />;
  } else if (tab === 'locations') {
    const locData = await loadLocationSharesForTenant(tenant.id).catch(() => ({ received: [], sent: [] }));
    content = (
      <LocationSharesPanel
        ownerName={tenant.full_name}
        slug={tenant.slug}
        siteOrigin={VELOX_SITE_ORIGIN}
        initialReceived={locData.received}
        initialSent={locData.sent}
      />
    );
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
              Velox Connect • Customer Portal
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
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Owner console
                {openOrders ? <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">{openOrders} to do</span> : null}
              </Link>
            ) : null}
            <Link
              href="/request"
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
            >
              <FileEdit className="h-4 w-4 shrink-0" />
              Request card
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <ShoppingBag className="h-4 w-4 shrink-0 text-emerald-400" />
              Buy cards
            </Link>
            <Link
              href="/directory"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <Users className="h-4 w-4 shrink-0 text-emerald-400" />
              Directory
            </Link>
            <Link
              href="/network"
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              Velox Network
            </Link>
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
            {dashLock.lockRequired ? <DashboardLockButton expiresAtUnix={dashLock.expiresAtUnix} /> : null}
            <NotificationBell />
            <ThemeToggle />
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

        {dashLock.reason === 'no_card_bound' ? (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <strong>NFC Tap-to-Unlock ready:</strong> Once the Velox team links your physical NFC card UID to your account, opening your dashboard will require tapping your own card.
          </div>
        ) : null}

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
