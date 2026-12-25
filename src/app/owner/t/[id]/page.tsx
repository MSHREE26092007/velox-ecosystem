import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { CardDetailsForm } from '@/components/owner/CardDetailsForm';
import { CustomerDatabasePanel, UsageCheckButton } from '@/components/owner/CustomerDatabasePanel';
import { StateBadge } from '@/components/owner/StateBadge';
import { SupportLogList } from '@/components/owner/SupportLogList';
import { SupportSearch } from '@/components/owner/SupportSearch';
import { TenantActions } from '@/components/owner/TenantActions';
import { UsageMeter } from '@/components/owner/UsageMeter';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatBytes, formatDateTime, formatDay } from '@/lib/format';
import { getTenantById } from '@/lib/platform/control-plane';
import { FREE_PLAN_DATABASE_BYTES, FREE_PLAN_FILE_BYTES } from '@/lib/platform/customer-db';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { MAX_AUTOMATIC_ATTEMPTS } from '@/lib/platform/provisioning';
import { requirePlatformAdmin, showCardTools } from '@/lib/platform/session';
import { recentSupportAccess, tenantStats } from '@/lib/platform/support';
import { loadTenantMigrations } from '@/lib/platform/tenant-schema';
import { isCustomerOwned, isSharedTenant } from '@/lib/platform/tenant-db';
import { BackButton } from '@/components/site/BackButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Member | Velox owner console' };

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return `${formatDateTime(iso)} IST`;
}

function plural(count: number | null, noun: string): string {
  if (count === null) return `? ${noun}s`;
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-0.5 py-2 sm:grid-cols-3 sm:gap-3">
      <dt className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</dt>
      <dd className="break-words text-sm text-zinc-200 sm:col-span-2">{children}</dd>
    </div>
  );
}

export default async function OwnerTenantPage({ params }: { params: Promise<{ id: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  await requirePlatformAdmin('/owner');
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const tenant = await getTenantById(id);
  if (!tenant) notFound();

  const hasDatabase = tenant.provisioning_state === 'active' || tenant.provisioning_state === 'suspended';
  const [migrations, stats, accessLog, cardOwner] = await Promise.all([
    loadTenantMigrations().catch(() => []),
    hasDatabase ? tenantStats(tenant).catch(() => null) : Promise.resolve(null),
    recentSupportAccess(10, tenant.id),
    showCardTools(),
  ]);
  const shared = isSharedTenant(tenant);
  const customerOwned = isCustomerOwned(tenant);
  const latestSchema = migrations.at(-1)?.name ?? null;
  const schemaOutdated = !shared && Boolean(latestSchema && tenant.schema_version && tenant.schema_version !== latestSchema);
  const installed = migrations.findIndex((migration) => migration.name === tenant.schema_version);
  const connected = customerOwned && Boolean(tenant.project_ref && tenant.secret_key_ciphertext);
  // A connected member's own database with no known version gets every file: each one can run twice.
  const missingUpdates =
    schemaOutdated || (connected && installed === -1) ? migrations.slice(installed + 1).map((migration) => migration.name) : [];
  const databaseTitle = shared ? 'Member data' : customerOwned ? 'Member’s own database' : 'Private database';
  const lastChecked = tenant.usage_checked_at ? formatDate(tenant.usage_checked_at) : 'never';
  const fileCount = tenant.usage_file_count === null ? null : `${tenant.usage_file_count} file${tenant.usage_file_count === 1 ? '' : 's'}`;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner" />

        <header className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold text-white">{tenant.full_name}</h1>
            <p className="text-sm text-zinc-400">{[tenant.job_title, tenant.business_name].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StateBadge state={tenant.provisioning_state} />
            {cardOwner && tenant.provisioning_state === 'active' ? (
              <Link prefetch={false} href={`/owner/clients/${tenant.id}`} className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950">Manage client card</Link>
            ) : cardOwner && tenant.provisioning_state === 'waiting_for_owner' && isSharedTenant(tenant) ? (
              <Link prefetch={false} href={`/owner/clients/${tenant.id}`} className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950">Review &amp; approve</Link>
            ) : null}
          </div>
        </header>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Account</h2>
          <dl className="mt-2 divide-y divide-zinc-800">
            <Row label="Email">
              <a href={`mailto:${tenant.owner_email}`} className="text-emerald-300 hover:text-emerald-200">
                {tenant.owner_email}
              </a>
            </Row>
            <Row label="Phone">{tenant.phone ?? '—'}</Row>
            <Row label="Card">
              <Link href={`/c/${tenant.slug}`} className="inline-flex items-center gap-1 font-mono text-emerald-300 hover:text-emerald-200">
                /c/{tenant.slug}
                <ExternalLink className="h-3 w-3" />
              </Link>
            </Row>
            <Row label="NFC card UID">{tenant.card_uid ? <span className="font-mono">{tenant.card_uid}</span> : 'Not linked yet'}</Row>
            <Row label="Joined">{formatDate(tenant.created_at)}</Row>
            <Row label="Active since">{formatDate(tenant.activated_at)}</Row>
          </dl>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">{databaseTitle}</h2>
          <dl className="mt-2 divide-y divide-zinc-800">
            {shared ? (
              <Row label="Stored in">Shared Velox database (kept apart by member)</Row>
            ) : (
              <>
                <Row label="Supabase project">
                  {tenant.project_ref ? (
                    <a
                      href={`https://supabase.com/dashboard/project/${tenant.project_ref}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-emerald-300 hover:text-emerald-200"
                    >
                      {tenant.project_ref}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    'Not created yet'
                  )}
                </Row>
                {customerOwned ? (
                  <Row label="Kept in">The member’s own Supabase account</Row>
                ) : (
                  <>
                    <Row label="Project name">{tenant.project_name ?? '—'}</Row>
                    <Row label="Region">{tenant.project_region}</Row>
                  </>
                )}
                <Row label="Project status">{tenant.project_status ?? '—'}</Row>
                <Row label="Schema">
                  {tenant.schema_version ?? '—'}
                  {schemaOutdated ? <span className="ml-2 text-amber-300">(latest: {latestSchema})</span> : null}
                </Row>
              </>
            )}
            <Row label="Setup attempts">
              {tenant.provisioning_attempts}
              {tenant.provisioning_attempts >= MAX_AUTOMATIC_ATTEMPTS ? (
                <span className="ml-2 text-amber-300">(automatic retries paused)</span>
              ) : null}
            </Row>
            {tenant.provisioning_error ? (
              <Row label="Last error">
                <span className="text-red-300">{tenant.provisioning_error}</span>
              </Row>
            ) : null}
            {stats ? (
              <Row label="Contents">
                {[plural(stats.leads, 'lead'), plural(stats.products, 'product'), plural(stats.wallets, 'wallet'), plural(stats.contacts, 'saved contact')].join(' · ')}
              </Row>
            ) : null}
          </dl>
          {customerOwned ? (
            <div className="mt-4 border-t border-zinc-800 pt-4">
              <CustomerDatabasePanel
                tenantId={tenant.id}
                memberName={tenant.full_name}
                state={tenant.provisioning_state}
                connected={connected}
                projectUrl={tenant.project_url}
                missingUpdates={missingUpdates}
              />
            </div>
          ) : null}
          <div className="mt-4">
            <TenantActions
              tenantId={tenant.id}
              state={tenant.provisioning_state}
              schemaOutdated={schemaOutdated}
              shared={shared}
              customerOwned={customerOwned}
            />
          </div>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Storage use</h2>
          {customerOwned ? (
            connected ? (
              <>
                <p className="mb-4 mt-1 text-xs text-zinc-400">
                  Measured in the member’s own database. A free Supabase project includes 500 MB of database and 1 GB
                  of files. Last checked: {lastChecked}.
                </p>
                <div className="space-y-4">
                  <UsageMeter label="Database" used={tenant.usage_database_bytes} limit={FREE_PLAN_DATABASE_BYTES} detail="Card, contacts, leads, catalog and logs" />
                  <UsageMeter label="Files" used={tenant.usage_file_bytes} limit={FREE_PLAN_FILE_BYTES} detail={fileCount ?? undefined} />
                  {tenant.database_check_error ? <p className="text-xs text-red-300">{tenant.database_check_error}</p> : null}
                </div>
              </>
            ) : (
              <p className="mt-1 text-xs text-zinc-500">Shown once the member’s database is connected.</p>
            )
          ) : (
            <>
              <p className="mt-1 text-xs text-zinc-400">
                {shared
                  ? 'Photos, catalogs and documents this member uploaded. They count towards the storage of your Velox Supabase project.'
                  : 'Measured in the member’s database project in your Supabase organization.'}{' '}
                Last checked: {lastChecked}.
              </p>
              <dl className="mt-2 divide-y divide-zinc-800">
                {shared ? null : <Row label="Database">{tenant.usage_database_bytes === null ? 'Not checked yet' : formatBytes(tenant.usage_database_bytes)}</Row>}
                <Row label="Files">
                  {tenant.usage_file_bytes === null ? 'Not checked yet' : `${formatBytes(tenant.usage_file_bytes)}${fileCount ? ` in ${fileCount}` : ''}`}
                </Row>
              </dl>
              {tenant.database_check_error ? <p className="mt-2 text-xs text-red-300">{tenant.database_check_error}</p> : null}
              {hasDatabase ? (
                <div className="mt-4">
                  <UsageCheckButton tenantId={tenant.id} />
                </div>
              ) : null}
            </>
          )}
        </section>

        {cardOwner ? (
          <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
            <h2 className="text-base font-bold text-white">Card details</h2>
            <p className="mb-4 mt-1 text-xs text-zinc-400">
              Your own record of this member’s card. The member does not see it.
              {tenant.card_model || tenant.card_given_on
                ? ` Now: ${[tenant.card_model, tenant.card_given_on ? `given ${formatDay(tenant.card_given_on)}` : null].filter(Boolean).join(', ')}.`
                : ''}
            </p>
            <CardDetailsForm
              tenantId={tenant.id}
              initial={{ card_model: tenant.card_model, card_given_on: tenant.card_given_on, owner_note: tenant.owner_note }}
            />
          </section>
        ) : null}

        {hasDatabase ? (
          <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
            <h2 className="mb-4 text-base font-bold text-white">Search this member&apos;s database</h2>
            <SupportSearch tenantId={tenant.id} />
          </section>
        ) : null}

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Support access to this member</h2>
          <SupportLogList entries={accessLog} emptyText="None recorded." showMember={false} />
        </section>
      </div>
    </div>
  );
}
