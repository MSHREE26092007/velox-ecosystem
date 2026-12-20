'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CreditCard, Inbox, Loader2, Package, Search, UserRound, Wallet } from 'lucide-react';
import { searchWorkspaceAction, type WorkspaceSearchResult } from '@/app/dashboard/actions';
import { Notice } from '@/components/ui/form';

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function Group({ title, icon: Icon, count, children }: { title: string; icon: typeof Inbox; count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <div>
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
        <Icon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        {title} <span className="font-mono text-zinc-600">{count}</span>
      </h3>
      <ul className="mt-2 space-y-2">{children}</ul>
    </div>
  );
}

const rowClass = 'rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs text-zinc-300';

export function WorkspaceSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WorkspaceSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const result = await searchWorkspaceAction(q);
        if (cancelled) return;
        if (result.ok) {
          setResults(result.data);
          setError(null);
        } else {
          setError(result.error);
        }
      } catch {
        if (!cancelled) setError('Search is unavailable right now.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const total = results
    ? results.leads.length + results.saved_contacts.length + results.products.length + results.wallets.length + results.transactions.length
    : 0;

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <h2 className="text-base font-bold text-white">Search your workspace</h2>
      <p className="text-xs text-zinc-400">Leads, saved contacts, products, wallets and payments in your own database.</p>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-500" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try a name, company, phone, product or card UID"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-10 pr-10 text-sm text-zinc-100 outline-none focus:border-emerald-500/70"
          autoFocus
        />
        {loading ? <Loader2 className="absolute right-3.5 top-3 h-4 w-4 animate-spin text-zinc-500" /> : null}
      </div>

      {error ? (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      {results && !loading && total === 0 ? (
        <p className="mt-6 text-center text-xs text-zinc-500">Nothing matches every word of “{query.trim()}”.</p>
      ) : null}

      {results ? (
        <div className="mt-5 space-y-5">
          <Group title="Leads" icon={Inbox} count={results.leads.length}>
            {results.leads.map((lead) => (
              <li key={lead.id} className={rowClass}>
                <p className="font-semibold text-white">
                  {lead.customer_name}
                  {lead.company_name ? <span className="font-normal text-zinc-400"> · {lead.company_name}</span> : null}
                </p>
                <p className="mt-0.5 break-words text-zinc-400">
                  {lead.customer_phone}
                  {lead.customer_email ? ` · ${lead.customer_email}` : ''} · {formatDate(lead.created_at)}
                </p>
                {lead.notes ? <p className="mt-1 break-words text-zinc-500">{lead.notes}</p> : null}
              </li>
            ))}
          </Group>
          <Group title="Saved contacts" icon={UserRound} count={results.saved_contacts.length}>
            {results.saved_contacts.map((contact) => (
              <li key={contact.id} className={rowClass}>
                <p className="font-semibold text-white">
                  {contact.full_name}
                  {contact.business_name ? <span className="font-normal text-zinc-400"> · {contact.business_name}</span> : null}
                </p>
                <p className="mt-0.5 break-words text-zinc-400">
                  {[contact.phone, contact.email, contact.location].filter(Boolean).join(' · ')}
                </p>
                {contact.slug ? (
                  <Link href={`/c/${contact.slug}`} className="mt-1 inline-block font-semibold text-emerald-400 hover:text-emerald-300">
                    View card
                  </Link>
                ) : null}
              </li>
            ))}
          </Group>
          <Group title="Products" icon={Package} count={results.products.length}>
            {results.products.map((product) => (
              <li key={product.id} className={`${rowClass} flex items-center justify-between gap-3`}>
                <span className="min-w-0 break-words font-semibold text-white">
                  {product.name}
                  {product.sku ? <span className="ml-2 font-mono text-[10px] text-zinc-500">{product.sku}</span> : null}
                </span>
                <span className="shrink-0 font-mono text-emerald-400">₹{Number(product.price).toLocaleString('en-IN')}</span>
              </li>
            ))}
          </Group>
          <Group title="Wallets" icon={Wallet} count={results.wallets.length}>
            {results.wallets.map((wallet) => (
              <li key={wallet.id} className={`${rowClass} flex items-center justify-between gap-3`}>
                <span className="min-w-0">
                  <span className="font-semibold text-white">{wallet.holder_name}</span>
                  <span className="ml-2 break-all font-mono text-[10px] text-zinc-500">{wallet.card_uid}</span>
                </span>
                <span className="shrink-0 font-mono text-emerald-400">₹{Number(wallet.balance).toFixed(2)}</span>
              </li>
            ))}
          </Group>
          <Group title="Payments" icon={CreditCard} count={results.transactions.length}>
            {results.transactions.map((tx) => (
              <li key={tx.id} className={`${rowClass} flex items-center justify-between gap-3`}>
                <span className="min-w-0">
                  <span className="font-semibold text-white">{tx.wallets?.holder_name ?? 'Wallet'}</span>
                  <span className="ml-2 text-zinc-500">
                    {tx.type} · {tx.note ?? ''} · {formatDate(tx.created_at)}
                  </span>
                </span>
                <span className={`shrink-0 font-mono ${tx.type === 'SPEND' ? 'text-red-300' : 'text-emerald-400'}`}>
                  {tx.type === 'SPEND' ? '−' : '+'}₹{Number(tx.amount).toFixed(2)}
                </span>
              </li>
            ))}
          </Group>
        </div>
      ) : null}
    </section>
  );
}
