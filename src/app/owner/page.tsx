import Link from 'next/link';
import { Activity, BellRing, CreditCard, Database, Download, Inbox, MessageSquare, Search, ShoppingBag } from 'lucide-react';
import { CopyPortalLinkButton } from '@/components/owner/CopyPortalLinkButton';
import { StateBadge } from '@/components/owner/StateBadge';
import { SupportLogList } from '@/components/owner/SupportLogList';
import { SupportSearch } from '@/components/owner/SupportSearch';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getCustomerPortalUrl } from '@/lib/ecosystem';
import { formatBytes, formatDateTime, formatDay } from '@/lib/format';
import { ACTIVITY_DAYS, loadCardActivity, loadMemberAccounts } from '@/lib/platform/card-clients';
import { countPendingCardRequests } from '@/lib/platform/card-requests';
import { countTenantsByState, searchTenants } from '@/lib/platform/control-plane';
import { getAlertStatus } from '@/lib/platform/email-alerts';
import { getControlPlaneEnv, getTenantDatabaseMode, missingPlatformSettings } from '@/lib/platform/env';
import { missingPlatformSettingsNow } from '@/lib/platform/platform-settings';
import { requirePlatformAdmin, showCardTools } from '@/lib/platform/session';
import { countOpenOrders } from '@/lib/platform/shop';
import { recentSupportAccess } from '@/lib/platform/support';
import { countNewSupportMessages } from '@/lib/platform/support-inbox';
import type { ProvisioningState, TenantRecord } from '@/types/platform';
import { BackButton } from '@/components/site/BackButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Owner console | Velox Connect' };

const SUMMARY: Array<{ label: string; states: ProvisioningState[] }> = [
  { label: 'Active', states: ['active'] },
  { label: 'Pending founder', states: ['waiting_for_owner'] },
  { label: 'Setting up', states: ['pending', 'creating_project', 'waiting_for_project', 'applying_schema', 'storing_keys', 'seeding'] },
  { label: 'Failed', states: ['failed'] },
  { label: 'Paused', states: ['suspended'] },
];

function formatDate(iso: string) {
  return `${formatDateTime(iso)} IST`;
}

/** `at` is undefined when the sign-ins could not be loaded, and null when nobody has signed in yet. */
function LastSignIn({ at }: { at: string | null | undefined }) {
  if (at === undefined) return <>—</>;
  return at ? <>{formatDate(at)}</> : <span className="text-amber-200">Not signed in yet</span>;
}

function DatabaseCell({ tenant }: { tenant: TenantRecord }) {
  const files = tenant.usage_file_bytes === null ? null : `${formatBytes(tenant.usage_file_bytes)} files`;
  if (tenant.database_mode === 'shared') {
    return (
      <>
        <p className="text-zinc-300">Shared</p>
        {files ? <p className="text-[11px] text-zinc-500">{files}</p> : null}
      </>
    );
  }
  const own = tenant.database_owner === 'customer';
  if (!tenant.project_ref) {
    return <p className={own ? 'font-semibold text-amber-300' : 'text-zinc-500'}>{own ? 'Needs their database' : '—'}</p>;
  }
  const usage = [tenant.usage_database_bytes === null ? null : `${formatBytes(tenant.usage_database_bytes)} data`, files].filter(Boolean).join(' · ');
  return (
    <>
      <p className="font-mono text-zinc-300">{tenant.project_ref}</p>
      <p className="text-[11px] text-zinc-500">{[own ? 'Their own account' : 'Velox account', usage].filter(Boolean).join(' · ')}</p>
      {tenant.database_check_error ? <p className="mt-0.5 max-w-xs text-[11px] text-red-300">{tenant.database_check_error}</p> : null}
    </>
  );
}

export default async function OwnerConsolePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  await requirePlatformAdmin('/owner');
  const { q = '' } = await searchParams;
  const query = q.trim().slice(0, 120);

  const [tenants, counts, accessLog, newMessages, openOrders, cardOwner, pendingRequests, activity, accounts, alerts] = await Promise.all([
    searchTenants(query, 100),
    countTenantsByState(),
    recentSupportAccess(10),
    countNewSupportMessages().catch((error) => {
      console.error('[velox] counting support messages failed:', error);
      return 0;
    }),
    countOpenOrders().catch((error) => {
      console.error('[velox] counting orders failed:', error);
      return 0;
    }),
    showCardTools(),
    countPendingCardRequests().catch((error) => {
      console.error('[velox] counting card requests failed:', error);
      return 0;
    }),
    loadCardActivity().catch((error) => {
      console.error('[velox] loading card activity failed:', error);
      return null;
    }),
    loadMemberAccounts().catch((error) => {
      console.error('[velox] loading sign-ins failed:', error);
      return null;
    }),
    getAlertStatus().catch((error) => {
      console.error('[velox] loading the email alert settings failed:', error);
      return null;
    }),
  ]);
  const pendingApprovals = counts.waiting_for_owner ?? 0;
  const portalUrl = getCustomerPortalUrl();
  const missing = await missingPlatformSettingsNow();
  const customerMode = getTenantDatabaseMode() === 'customer';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <BackButton href="/" />
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Velox owner console</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Members &amp; their workspaces</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Every customer submission syncs here for your approval. Only you can approve cards and read or write NFC chips.
          </p>
          <nav className="mt-4 flex flex-wrap gap-2" aria-label="Owner tools">
            {cardOwner ? (
              <>
                <Link href="/owner/requests" className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300">
                  <Inbox className="h-4 w-4" />
                  Customer requests
                  {pendingRequests > 0 ? (
                    <span className="rounded-full bg-zinc-950 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">{pendingRequests} new</span>
                  ) : null}
                </Link>
                <Link href="/owner/clients" className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400">
                  <CreditCard className="h-4 w-4" />
                  Card clients
                  {pendingApprovals > 0 ? (
                    <span className="rounded-full bg-zinc-950 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">{pendingApprovals} pending</span>
                  ) : null}
                </Link>
                <Link href="/admin/encode" className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20">
                  Read / Write NFC
                </Link>
                <Link href="/owner/cards" className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                  Pre-written cards
                </Link>
                <Link href="/owner/saas" className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20">
                  SaaS &amp; Webhooks
                </Link>
                <Link href="/owner/security" className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20">
                  Security &amp; Passkeys
                </Link>
                <Link href="/owner/hardware" className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20">
                  Hardware &amp; E-ink
                </Link>
                <Link href="/owner/integrations" className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                  Integrations
                </Link>
                <Link href="/owner/experience" className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
                  Experience
                </Link>
                <CopyPortalLinkButton url={portalUrl} label="Share request site" />
              </>
            ) : null}
            <Link
              href="/owner/shop"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <ShoppingBag className="h-4 w-4 text-emerald-400" />
              Card shop &amp; orders
              {openOrders ? (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">{openOrders} to do</span>
              ) : null}
            </Link>
            <Link
              href="/owner/support"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <MessageSquare className="h-4 w-4 text-emerald-400" />
              Support inbox
              {newMessages ? (
                <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">{newMessages} new</span>
              ) : null}
            </Link>
            <Link
              href="/owner/alerts"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              <BellRing className="h-4 w-4 text-emerald-400" />
              Email alerts
              {alerts ? (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold text-zinc-950 ${alerts.state === 'on' && !alerts.problem ? 'bg-emerald-500' : 'bg-amber-400'}`}>
                  {alerts.problem ? 'check' : { on: 'on', off: 'paused', 'not-set-up': 'set up' }[alerts.state]}
                </span>
              ) : null}
            </Link>
          </nav>
        </header>

        {missing.length > 0 ? (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100">
            <p className="font-bold text-amber-300">Platform settings still missing</p>
            <p className="mt-1">
              New members cannot get a database until these are set: <code className="text-white">{missing.join(', ')}</code>
            </p>
            {missing.includes('SUPABASE_ACCESS_TOKEN') ? (
              <p className="mt-2">
                <Link href="/setup" className="font-semibold text-white underline underline-offset-2">
                  Connect Supabase
                </Link>{' '}
                to add the access token from the site, without changing the hosting settings.
              </p>
            ) : null}
          </div>
        ) : null}

        {customerMode ? (
          <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-base font-bold text-white">
                  <Database className="h-4 w-4 text-emerald-400" />
                  Members keep their data in their own database
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
                  New members wait under “Need a database” until you connect a Supabase project from their own account.
                  Open the member, follow the four steps there, and paste the project URL and keys. This console keeps only
                  the member list, card details and storage use.
                </p>
              </div>
              <a
                href="/owner/customer-db/setup-sql"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                Download setup SQL
              </a>
            </div>
          </section>
        ) : null}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SUMMARY.map((item) => (
            <div key={item.label} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
              <p className="text-[11px] uppercase tracking-wider text-zinc-500">{item.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {item.states.reduce((sum, state) => sum + (counts[state] ?? 0), 0)}
              </p>
            </div>
          ))}
        </section>

        <section aria-labelledby="card-activity-heading" className="rounded-3xl border border-emerald-500/30 bg-zinc-900/70 p-5 sm:p-6">
          <h2 id="card-activity-heading" className="flex items-center gap-2 text-base font-bold text-white">
            <Activity className="h-4 w-4 text-emerald-400" />
            Activity on every card
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            The last {ACTIVITY_DAYS} days. Visitors’ names and messages stay on each member’s own dashboard.
          </p>
          {activity ? (
            <>
              <dl className="mt-4 grid grid-cols-3 gap-3">
                {([['Card views', activity.totals.views], ['NFC taps', activity.totals.taps], ['Visitor messages', activity.totals.messages]] as const).map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4">
                    <dt className="text-[11px] text-zinc-400">{label}</dt>
                    <dd className="mt-1 font-mono text-2xl font-bold text-white">{value.toLocaleString('en-IN')}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-3 divide-y divide-zinc-800">
                {activity.cards.slice(0, 20).map((card) => (
                  <li key={card.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-xs">
                    <div className="min-w-0">
                      <Link href={`/owner/t/${card.id}`} className="font-semibold text-white hover:text-emerald-300">{card.full_name}</Link>
                      <p className="break-words text-zinc-400">{card.kinds.join(' · ') || 'No messages yet'}</p>
                    </div>
                    <p className="text-zinc-400">
                      {card.views} {card.views === 1 ? 'view' : 'views'} · {card.taps} {card.taps === 1 ? 'tap' : 'taps'} · last on {formatDay(card.lastDay)}
                    </p>
                  </li>
                ))}
              </ul>
              {activity.cards.length > 20 ? <p className="mt-2 text-xs text-zinc-400">Showing the 20 most recent of {activity.cards.length} active cards.</p> : null}
              {activity.cards.length === 0 ? <p className="mt-3 text-xs text-zinc-400">No card has been opened yet. Views and taps show here as they happen.</p> : null}
            </>
          ) : (
            <p className="mt-3 text-xs text-amber-200">Card activity could not be loaded. Reload the page to try again.</p>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Find a member</h2>
          <form className="mt-3 flex flex-col gap-2 sm:flex-row" action="/owner">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
              <input
                name="q"
                aria-label="Find a member"
                defaultValue={query}
                placeholder="Name, business, email, phone, card address, card UID, card model or project ref"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-emerald-500/70"
              />
            </div>
            <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400">
              Search
            </button>
          </form>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="text-[11px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Member</th>
                  <th className="py-2 pr-3 font-semibold">Card</th>
                  <th className="py-2 pr-3 font-semibold">Database</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Last sign-in</th>
                  <th className="py-2 font-semibold">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {tenants.map((tenant) => (
                  <tr key={tenant.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <Link href={`/owner/t/${tenant.id}`} className="font-semibold text-white hover:text-emerald-300">
                        {tenant.full_name}
                      </Link>
                      <p className="text-zinc-500">{[tenant.business_name, tenant.owner_email].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-mono text-zinc-300">/c/{tenant.slug}</p>
                      {accounts ? (
                        accounts.linkedCards.has(tenant.id) ? (
                          <p className="text-[11px] font-semibold text-emerald-300">Card linked</p>
                        ) : (
                          <p className="text-[11px] text-amber-200">No card linked yet</p>
                        )
                      ) : null}
                      {tenant.card_model || tenant.card_given_on ? (
                        <p className="text-[11px] text-zinc-500">
                          {[tenant.card_model, tenant.card_given_on ? `given ${formatDay(tenant.card_given_on)}` : null].filter(Boolean).join(' · ')}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3">
                      <DatabaseCell tenant={tenant} />
                    </td>
                    <td className="py-2.5 pr-3">
                      <StateBadge state={tenant.provisioning_state} />
                      {tenant.provisioning_error ? (
                        <p className="mt-1 max-w-xs break-words text-[11px] text-red-300">{tenant.provisioning_error}</p>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 text-zinc-400">
                      <LastSignIn at={accounts?.lastSignIn.get(tenant.owner_user_id)} />
                    </td>
                    <td className="py-2.5 text-zinc-400">{formatDate(tenant.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tenants.length === 0 ? <p className="py-6 text-center text-xs text-zinc-500">No members match.</p> : null}
          </div>
          {accounts && !query && accounts.withoutCard.length > 0 ? (
            <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
              <h3 className="text-sm font-bold text-amber-200">Signed up, but no card details yet ({accounts.withoutCard.length})</h3>
              <ul className="mt-2 space-y-1.5 text-xs text-zinc-300">
                {accounts.withoutCard.slice(0, 20).map((account) => (
                  <li key={account.id} className="flex flex-wrap justify-between gap-x-4">
                    <span className="min-w-0 break-all">{[account.name, account.email].filter(Boolean).join(' · ') || 'No email'}</span>
                    <span className="text-zinc-400">joined {formatDate(account.joined)}</span>
                  </li>
                ))}
              </ul>
              {accounts.withoutCard.length > 20 ? <p className="mt-2 text-xs text-zinc-400">Showing the 20 newest.</p> : null}
            </div>
          ) : null}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Search inside every member workspace</h2>
          <p className="mb-4 mt-1 text-xs text-zinc-400">
            For support questions like “which member received a lead from this phone number?”.
          </p>
          <SupportSearch />
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Support access log</h2>
          <SupportLogList entries={accessLog} emptyText="No support access recorded yet." />
        </section>
      </div>
    </div>
  );
}
