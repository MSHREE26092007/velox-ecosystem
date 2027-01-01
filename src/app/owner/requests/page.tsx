import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, Clock, Inbox, Nfc, XCircle } from 'lucide-react';
import { CardRequestActions } from '@/components/owner/CardRequestActions';
import { CopyPortalLinkButton } from '@/components/owner/CopyPortalLinkButton';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { getRequestFormUrl } from '@/lib/ecosystem';
import { formatDate } from '@/lib/format';
import { listCardRequests } from '@/lib/platform/card-requests';
import { requireCardOwner } from '@/lib/platform/session';
import type { CardRequestStatus } from '@/lib/validators/card-request';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Old form requests | Velox owner console', robots: { index: false } };

const TABS: Array<{ id: CardRequestStatus; label: string }> = [
  { id: 'pending', label: 'Pending review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

export default async function CustomerRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireCardOwner('/owner/requests');
  const params = await searchParams;
  const [pending, approved, rejected] = await Promise.all([
    listCardRequests('pending', 100),
    listCardRequests('approved', 100),
    listCardRequests('rejected', 100),
  ]);

  const activeStatus: CardRequestStatus =
    TABS.find((tab) => tab.id === params.status)?.id ?? (pending.length > 0 ? 'pending' : 'approved');
  const byStatus: Record<CardRequestStatus, typeof pending> = {
    pending,
    approved,
    rejected,
  };
  const rows = byStatus[activeStatus];
  const requestFormUrl = getRequestFormUrl();

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackButton href="/owner" />
          <div className="flex flex-wrap items-center gap-2">
            <CopyPortalLinkButton url={requestFormUrl} label="Copy customer form link" />
            <Link
              href="/admin/encode"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <Nfc className="h-3.5 w-3.5" />
              NFC Studio
            </Link>
          </div>
        </div>

        <header className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 backdrop-blur-sm sm:p-6">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Inbox className="h-3.5 w-3.5" />
            Before accounts were needed
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-white sm:text-3xl">
            Requests from the old form
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-zinc-400">
            These came through the separate form site, without an account. New requests arrive under{' '}
            <Link href="/owner/clients?view=pending" className="font-semibold text-emerald-300 underline underline-offset-2">
              Pending approval
            </Link>
            .
          </p>
        </header>

        <nav className="grid grid-cols-3 gap-2.5" aria-label="Request status">
          {TABS.map((tab) => {
            const count = byStatus[tab.id].length;
            const active = activeStatus === tab.id;
            return (
              <Link
                key={tab.id}
                href={`/owner/requests?status=${tab.id}`}
                aria-current={active ? 'page' : undefined}
                className={`rounded-2xl border p-3.5 text-sm font-semibold transition backdrop-blur-sm ${
                  active
                    ? tab.id === 'pending' && count > 0
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <span className="block">{tab.label}</span>
                <span className="mt-1 block font-mono text-xl font-bold text-white">{count}</span>
              </Link>
            );
          })}
        </nav>

        {rows.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
            {activeStatus === 'pending'
              ? 'Nothing from the old form is waiting.'
              : `No ${activeStatus} requests yet.`}
          </div>
        ) : (
          <ul className="space-y-3">
            {rows.map((req) => (
              <li
                key={req.id}
                className={`rounded-3xl border p-5 backdrop-blur-sm ${
                  req.status === 'pending'
                    ? 'border-amber-500/35 bg-zinc-900/80'
                    : 'border-zinc-800 bg-zinc-900/70'
                }`}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                        {req.reference_code}
                      </span>
                      <h2 className="text-lg font-bold text-white">{req.full_name}</h2>
                      {req.status === 'pending' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                          <Clock className="h-3 w-3" /> Pending
                        </span>
                      ) : req.status === 'approved' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                          <CheckCircle2 className="h-3 w-3" /> Approved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-200">
                          <XCircle className="h-3 w-3" /> Rejected
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-zinc-300">
                      {[req.business_name, req.job_title, req.location].filter(Boolean).join(' · ') || 'No business details'}
                    </p>
                    <p className="break-words text-xs text-zinc-400">
                      {req.owner_email} · {req.phone} · Requested{' '}
                      <span className="font-mono text-zinc-200">/c/{req.requested_slug}</span>
                    </p>
                    <p className="text-xs text-zinc-500">
                      Submitted {formatDate(req.created_at)}
                      {req.website_url ? ' · Website 1' : ''}
                      {req.links.length > 0 ? ` · ${req.links.length} extra link(s)` : ''}
                      {req.catalog_pdf_url ? ' · Catalog attached' : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Link
                      href={`/owner/requests/${req.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                    >
                      Review details
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                    {req.status === 'approved' && req.tenant_id ? (
                      <Link
                        href={`/admin/encode?client=${req.tenant_id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                      >
                        <Nfc className="h-3.5 w-3.5" />
                        Write NFC
                      </Link>
                    ) : null}
                  </div>
                </div>

                {req.status === 'pending' ? (
                  <div className="mt-4 border-t border-zinc-800 pt-4">
                    <CardRequestActions
                      requestId={req.id}
                      name={req.full_name}
                      slug={req.requested_slug}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
