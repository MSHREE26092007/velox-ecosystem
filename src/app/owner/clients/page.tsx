import Link from 'next/link';
import { ArrowUpRight, CreditCard, Inbox, Nfc, Search } from 'lucide-react';
import { ApproveClientButtons } from '@/components/owner/ApproveClientButtons';
import { CopyPortalLinkButton } from '@/components/owner/CopyPortalLinkButton';
import { BackButton } from '@/components/site/BackButton';
import { getCustomerPortalUrl } from '@/lib/ecosystem';
import { formatDate, formatDay } from '@/lib/format';
import { hasCardRecord, listCardClients, matchesClient, type CardClient } from '@/lib/platform/card-clients';
import { countPendingCardRequests } from '@/lib/platform/card-requests';
import { requireCardOwner } from '@/lib/platform/session';
import { formatRupees, ORDER_STATUS_LABEL } from '@/lib/validators/shop';
import { formatCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Card clients | Velox owner console', robots: { index: false } };

const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-zinc-800';
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400';
const PAGE_SIZE = 25;

function ClientRow({ client }: { client: CardClient }) {
  const { member, purchases, assignments } = client;
  const latest = purchases[0];
  const isPending = member?.provisioning_state === 'waiting_for_owner';
  const needsCustomerDb = isPending && member.database_owner === 'customer';
  const canReviewInline = isPending && member.database_mode === 'shared';

  return (
    <li className={`rounded-2xl border p-5 ${isPending ? 'border-amber-500/40 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900/70'}`}>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 space-y-1 break-words">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-white">{member?.full_name ?? latest.contact_name}</h2>
            {isPending ? (
              <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                {needsCustomerDb ? 'Needs database' : 'Awaiting approval'}
              </span>
            ) : member?.provisioning_state === 'suspended' ? (
              <span className="rounded-full border border-zinc-600 bg-zinc-800 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                Paused
              </span>
            ) : null}
          </div>
          {member ? (
            <>
              <p className="text-sm text-zinc-300">{[member.business_name, member.owner_email, member.phone].filter(Boolean).join(' · ')}</p>
              <p className="text-xs text-zinc-400">
                /c/{member.slug}
                {member.card_model ? ` · ${member.card_model}` : ''}
                {member.card_given_on ? ` · Given ${formatDay(member.card_given_on)}` : ''}
              </p>
              {member.card_uid || assignments.length ? (
                <p className="break-all font-mono text-xs text-emerald-300">
                  {[member.card_uid, ...assignments.map((card) => formatCardCode(card.code) + (card.disabled_at ? ' (off)' : ''))].filter(Boolean).join(' · ')}
                </p>
              ) : (
                <p className="text-xs text-zinc-400">
                  {isPending ? 'Approve this submission before writing an NFC card.' : 'No linked chip or code'}
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-amber-200">{latest.user_id ? 'Buyer has no profile yet' : 'Buyer account unavailable'}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col">
          {member?.provisioning_state === 'active' ? (
            <>
              <Link prefetch={false} className={primary} href={`/owner/clients/${member.id}`}>Manage card <ArrowUpRight className="h-4 w-4" /></Link>
              <Link className={secondary} href={`/admin/encode?client=${member.id}`}><Nfc className="h-4 w-4 text-emerald-400" />Read / Write NFC</Link>
            </>
          ) : isPending && !needsCustomerDb ? (
            <>
              {canReviewInline ? (
                <Link prefetch={false} className={secondary} href={`/owner/clients/${member.id}`}>Review details <ArrowUpRight className="h-4 w-4" /></Link>
              ) : (
                <Link className={secondary} href={`/owner/t/${member.id}`}>View workspace</Link>
              )}
            </>
          ) : member ? (
            <Link className={secondary} href={`/owner/t/${member.id}`}>{member.provisioning_state === 'suspended' ? 'Review paused card' : needsCustomerDb ? 'Connect database' : 'Finish setup'}</Link>
          ) : latest.user_id ? (
            <Link prefetch={false} className={primary} href={`/owner/clients/new?order=${latest.id}`}>Create profile</Link>
          ) : null}
        </div>
      </div>

      {isPending && !needsCustomerDb ? (
        <div className="mt-4 border-t border-amber-500/20 pt-4">
          <ApproveClientButtons tenantId={member.id} name={member.full_name} slug={member.slug} canApprove compact />
        </div>
      ) : null}

      {purchases.length ? (
        <ul className="mt-4 divide-y divide-zinc-800 border-t border-zinc-800 text-sm">
          {purchases.map((order) => (
            <li key={order.id} className="space-y-1 break-words pt-3 [&:not(:last-child)]:pb-3">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-bold text-white">{order.order_number}</span>
                <span className="text-emerald-300">{ORDER_STATUS_LABEL[order.status]}</span>
                <span className="text-zinc-400">{formatDate(order.paid_at)} · {formatRupees(order.total)}</span>
              </p>
              <p>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</p>
              <p className="text-xs text-zinc-400">{[order.contact_name, order.contact_phone, order.contact_email].filter(Boolean).join(' · ')}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-zinc-400">
          {isPending
            ? 'Submitted through the website · Waiting for your approval'
            : hasCardRecord(client)
              ? 'Card on file · No confirmed shop order'
              : 'Member · No confirmed shop order'}
        </p>
      )}
    </li>
  );
}

export default async function CardClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string; page?: string }> }) {
  await requireCardOwner('/owner/clients');
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 120) : '';
  const [clients, pendingRequests] = await Promise.all([
    listCardClients(),
    countPendingCardRequests().catch(() => 0),
  ]);
  const portalUrl = getCustomerPortalUrl();
  const pendingRows = clients.filter((c) => c.member?.provisioning_state === 'waiting_for_owner');
  const views = [
    { id: 'pending', label: 'Pending approval', rows: pendingRows },
    { id: 'buyers', label: 'Shop buyers', rows: clients.filter((c) => c.purchases.length) },
    { id: 'issued', label: 'Cards on file', rows: clients.filter(hasCardRecord) },
    { id: 'all', label: 'All accounts', rows: clients },
  ];
  const defaultView = pendingRows.length > 0 ? views[0] : views[1];
  const view = views.find((item) => item.id === params.view) ?? defaultView;
  const rows = view.rows.filter((client) => matchesClient(client, query));
  const lastPage = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(lastPage, Math.max(1, Math.floor(Number(params.page)) || 1));
  const href = (tab: string, n = 1) => `/owner/clients?view=${tab}&q=${encodeURIComponent(query)}&page=${n}`;

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner" />
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Velox owner console</p>
          <h1 className="mt-1 text-3xl font-bold text-white">Card clients</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Every customer submission arrives under Customer requests or Pending approval. Review their details, approve them, and then read or write their NFC card.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/encode" className={primary}><Nfc className="h-4 w-4" />Read / Write NFC card</Link>
            <Link href="/owner/requests" className={secondary}>
              <Inbox className="h-4 w-4 text-amber-300" />
              Customer requests{pendingRequests > 0 ? ` (${pendingRequests})` : ''}
            </Link>
            <Link href="/owner/shop" className={secondary}>Review orders</Link>
            <Link href="/owner/cards" className={secondary}><CreditCard className="h-4 w-4 text-emerald-400" />Pre-written cards</Link>
            <CopyPortalLinkButton url={portalUrl} label="Share request form" />
          </div>
        </header>
        <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Client lists">
          {views.map((item) => (
            <Link key={item.id} href={href(item.id)} aria-current={view === item ? 'page' : undefined}
              className={`rounded-2xl border p-3 text-sm font-semibold sm:p-4 ${
                view === item
                  ? item.id === 'pending' && item.rows.length > 0
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-emerald-500 bg-emerald-500/10 text-emerald-300'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
              }`}>
              <span className="block text-2xl font-bold tabular-nums">{item.rows.length}</span>
              {item.label}
            </Link>
          ))}
        </nav>
        <form action="/owner/clients" className="flex gap-2">
          <input type="hidden" name="view" value={view.id} />
          <input type="search" aria-label="Find a client" defaultValue={query} maxLength={120} name="q" placeholder="Name, email, phone, order or card"
            className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm outline-none focus:border-emerald-500" />
          <button className={primary}><Search className="h-4 w-4" />Search</button>
        </form>
        <ul className="space-y-3">
          {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((client) => (
            <ClientRow key={client.member?.id ?? client.purchases[0].id} client={client} />
          ))}
        </ul>
        {!rows.length ? (
          <div className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center text-sm text-zinc-400">
            <p>
              {query
                ? 'No matching clients in this list.'
                : view.id === 'pending'
                  ? 'No customer submissions waiting for approval right now.'
                  : view.id === 'buyers'
                    ? 'No confirmed shop purchases yet.'
                    : 'No cards here yet.'}
            </p>
            <Link href="/owner/clients?view=all" className="mt-2 inline-block font-semibold text-emerald-300">Browse all accounts</Link>
          </div>
        ) : null}
        {lastPage > 1 ? (
          <nav className="flex items-center justify-center gap-4 text-sm" aria-label="Client pages">
            {page > 1 ? <Link href={href(view.id, page - 1)} className={secondary}>Previous</Link> : null}
            Page {page} of {lastPage}
            {page < lastPage ? <Link href={href(view.id, page + 1)} className={secondary}>Next</Link> : null}
          </nav>
        ) : null}
      </div>
    </main>
  );
}
