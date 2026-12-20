import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { StateBadge } from '@/components/owner/StateBadge';
import { SupportSearch } from '@/components/owner/SupportSearch';
import { TenantActions } from '@/components/owner/TenantActions';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getTenantById } from '@/lib/platform/control-plane';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { MAX_AUTOMATIC_ATTEMPTS } from '@/lib/platform/provisioning';
import { requirePlatformAdmin } from '@/lib/platform/session';
import { recentSupportAccess, tenantStats } from '@/lib/platform/support';
import { latestTenantSchemaVersion } from '@/lib/platform/tenant-schema';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Member | Velox owner console' };

function formatDate(iso: string | null) {
  if (!iso) return '—';
  return `${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(iso))} IST`;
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
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const tenant = await getTenantById(id);
  if (!tenant) notFound();

  const hasDatabase = tenant.provisioning_state === 'active' || tenant.provisioning_state === 'suspended';
  const [latestSchema, stats, accessLog] = await Promise.all([
    latestTenantSchemaVersion().catch(() => null),
    hasDatabase ? tenantStats(tenant) : Promise.resolve(null),
    recentSupportAccess(10, tenant.id),
  ]);
  const schemaOutdated = Boolean(latestSchema && tenant.schema_version !== latestSchema);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <Link href="/owner" className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" />
          All members
        </Link>

        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold text-white">{tenant.full_name}</h1>
            <p className="text-sm text-zinc-400">{[tenant.job_title, tenant.business_name].filter(Boolean).join(' · ')}</p>
          </div>
          <StateBadge state={tenant.provisioning_state} />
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
          <h2 className="text-base font-bold text-white">Private database</h2>
          <dl className="mt-2 divide-y divide-zinc-800">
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
            <Row label="Project name">{tenant.project_name ?? '—'}</Row>
            <Row label="Region">{tenant.project_region}</Row>
            <Row label="Project status">{tenant.project_status ?? '—'}</Row>
            <Row label="Schema">
              {tenant.schema_version ?? '—'}
              {schemaOutdated ? <span className="ml-2 text-amber-300">(latest: {latestSchema})</span> : null}
            </Row>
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
          <div className="mt-4">
            <TenantActions tenantId={tenant.id} state={tenant.provisioning_state} schemaOutdated={schemaOutdated} />
          </div>
        </section>

        {hasDatabase ? (
          <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
            <h2 className="mb-4 text-base font-bold text-white">Search this member&apos;s database</h2>
            <SupportSearch tenantId={tenant.id} />
          </section>
        ) : null}

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Support access to this member</h2>
          {accessLog.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">None recorded.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs text-zinc-400">
              {accessLog.map((entry) => (
                <li key={entry.id} className="break-words">
                  <span className="font-mono text-zinc-500">{formatDate(entry.created_at)}</span> · {entry.action.replace(/_/g, ' ')}
                  {entry.query ? ` “${entry.query}”` : ''}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
