import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { SalesSpan, SalesSummary } from '@/lib/shop/sales';
import { formatRupees } from '@/lib/validators/shop';

const plural = (count: number, one: string) => `${count.toLocaleString('en-IN')} ${one}${count === 1 ? '' : 's'}`;

function Total({ label, span }: { label: string; span: SalesSpan }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
      <dt className="text-xs font-semibold text-zinc-400">{label}</dt>
      <dd className="mt-1">
        <span className="block break-words text-xl font-bold text-white">{formatRupees(span.money)}</span>
        <span className="block text-xs text-zinc-400">
          {plural(span.orders, 'order')} · {plural(span.cards, 'card')}
        </span>
      </dd>
    </div>
  );
}

/** Owner: what was sold, what needs doing now, and which cards sell best. */
export function SalesSummaryPanel({ sales }: { sales: SalesSummary | null }) {
  const { waiting } = sales ?? { waiting: null };
  const todo = waiting
    ? [
        { count: waiting.toCheck, label: `${plural(waiting.toCheck, 'payment')} to check`, status: 'payment_submitted' },
        { count: waiting.toShip, label: `${plural(waiting.toShip, 'order')} to ship`, status: 'paid' },
      ].filter((item) => item.count)
    : [];
  return (
    <section aria-labelledby="sales-heading" className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
      <h2 id="sales-heading" className="text-base font-bold text-white">
        Sales
      </h2>
      {sales && waiting ? (
        <>
          <p className="mt-1 text-xs text-zinc-400">
            Orders you have marked as paid, with their delivery fee, by the day you marked them. Cancelled orders are left out.
          </p>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <Total label="Today" span={sales.today} />
            <Total label="This month" span={sales.month} />
            <Total label="All time" span={sales.all} />
          </dl>

          <h3 className="mt-5 text-sm font-bold text-white">Waiting for you</h3>
          {todo.length ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {todo.map((item) => (
                <li key={item.status}>
                  <Link
                    href={`/owner/shop?status=${item.status}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                  >
                    {item.label}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-xs text-zinc-400">Nothing to do right now.</p>
          )}
          {waiting.unpaid || waiting.onTheWay ? (
            <p className="mt-2 text-xs text-zinc-400">
              {[
                waiting.unpaid ? `${plural(waiting.unpaid, 'order')} not paid yet` : '',
                waiting.onTheWay ? `${plural(waiting.onTheWay, 'order')} on the way` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}

          <h3 className="mt-5 text-sm font-bold text-white">Best-selling cards</h3>
          {sales.bestSellers.length ? (
            <ol className="mt-2 divide-y divide-zinc-800 text-xs">
              {sales.bestSellers.map((product, index) => (
                <li key={index} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0 break-words font-semibold text-zinc-200">{product.name}</span>
                  <span className="shrink-0 text-zinc-400">
                    {plural(product.cards, 'card')} · {formatRupees(product.money)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-xs text-zinc-400">Your best sellers show here after your first sale.</p>
          )}
        </>
      ) : (
        <p className="mt-1 text-xs text-amber-200">The sales totals could not be loaded. Refresh the page to try again.</p>
      )}
    </section>
  );
}
