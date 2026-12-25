'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { ownerDeepSearchAction, ownerTenantSearchAction } from '@/app/owner/actions';
import { Notice, PrimaryButton } from '@/components/ui/form';
import { formatDateTime } from '@/lib/format';
import type { DeepSearchHit, SupportSearchResult } from '@/lib/platform/support';

function ResultList({ result }: { result: SupportSearchResult }) {
  const rows: Array<{ key: string; label: string; detail: string }> = [
    ...result.leads.map((lead) => ({
      key: `lead-${lead.id}`,
      label: `Lead · ${lead.customer_name}${lead.company_name ? ` (${lead.company_name})` : ''}`,
      detail: [lead.customer_phone, lead.customer_email, lead.notes].filter(Boolean).join(' · '),
    })),
    ...result.saved_contacts.map((contact) => ({
      key: `contact-${contact.id}`,
      label: `Saved contact · ${contact.full_name}${contact.business_name ? ` (${contact.business_name})` : ''}`,
      detail: [contact.phone, contact.email, contact.slug ? `/c/${contact.slug}` : null].filter(Boolean).join(' · '),
    })),
    ...result.products.map((product) => ({
      key: `product-${product.id}`,
      label: `Product · ${product.name}`,
      detail: [product.sku, `₹${Number(product.price).toLocaleString('en-IN')}`].filter(Boolean).join(' · '),
    })),
    ...result.wallets.map((wallet) => ({
      key: `wallet-${wallet.id}`,
      label: `Wallet · ${wallet.holder_name}`,
      detail: `${wallet.card_uid} · ₹${Number(wallet.balance).toFixed(2)} · ${wallet.status}`,
    })),
    ...result.transactions.map((tx) => ({
      key: `tx-${tx.id}`,
      label: `Payment · ${tx.type} ₹${Number(tx.amount).toFixed(2)}`,
      detail: [tx.wallets?.holder_name, tx.wallets?.card_uid, tx.note, `${formatDateTime(tx.created_at)} IST`]
        .filter(Boolean)
        .join(' · '),
    })),
  ];
  if (rows.length === 0) return <p className="text-xs text-zinc-500">No matches.</p>;
  return (
    <ul className="space-y-1.5">
      {rows.map((row) => (
        <li key={row.key} className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs">
          <p className="break-words font-semibold text-white">{row.label}</p>
          {row.detail ? <p className="mt-0.5 break-words text-zinc-400">{row.detail}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function SupportSearch({ tenantId }: { tenantId?: string }) {
  const [query, setQuery] = useState('');
  const [single, setSingle] = useState<SupportSearchResult | null>(null);
  const [hits, setHits] = useState<DeepSearchHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <div>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          startTransition(async () => {
            if (tenantId) {
              const result = await ownerTenantSearchAction(tenantId, query);
              if (result.ok) setSingle(result.data);
              else setError(result.error);
            } else {
              const result = await ownerDeepSearchAction(query);
              if (result.ok) setHits(result.data);
              else setError(result.error);
            }
            // Searches are logged; show the new entry in the access log on this page.
            router.refresh();
          });
        }}
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
          <input
            aria-label={tenantId ? 'Search this workspace' : 'Search all workspaces'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tenantId ? 'Lead, phone, wallet UID, product…' : 'Phone, email, name or card UID across all members'}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-3 text-sm text-zinc-100 outline-none focus:border-emerald-500/70"
          />
        </div>
        <PrimaryButton type="submit" pending={pending}>
          {tenantId ? 'Search this workspace' : 'Search all workspaces'}
        </PrimaryButton>
      </form>
      <p className="mt-2 text-[11px] text-zinc-500">Searches inside member workspaces are recorded in the support access log.</p>

      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {single ? (
        <div className="mt-4">
          <ResultList result={single} />
        </div>
      ) : null}

      {hits ? (
        <div className="mt-4 space-y-4">
          {hits.length === 0 ? <p className="text-xs text-zinc-500">No member database matched.</p> : null}
          {hits.map((hit) => (
            <div key={hit.tenant.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/owner/t/${hit.tenant.id}`} className="text-sm font-bold text-white hover:text-emerald-300">
                  {hit.tenant.full_name}
                  {hit.tenant.business_name ? <span className="font-normal text-zinc-400"> · {hit.tenant.business_name}</span> : null}
                </Link>
                <span className="font-mono text-[11px] text-zinc-500">/c/{hit.tenant.slug}</span>
              </div>
              <div className="mt-2">
                {hit.error ? <Notice tone="error">Could not search this workspace: {hit.error}</Notice> : null}
                {hit.result ? <ResultList result={hit.result} /> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
