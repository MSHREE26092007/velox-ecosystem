import Link from 'next/link';
import { Download } from 'lucide-react';
import { CardBatchCreator, CardBatchWriter, CardCodeActions } from '@/components/owner/CardBatchTools';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatDateTime } from '@/lib/format';
import { cardBatches, cardCodeStatus, listCardCodes, type CardCodeStatus } from '@/lib/platform/card-codes';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requireCardOwner } from '@/lib/platform/session';
import { buildCardCodeUrl, formatCardCode } from '@/lib/validators/velox';
import { BackButton } from '@/components/site/BackButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Pre-written cards | Velox owner console' };

const STATUS_LABEL: Record<CardCodeStatus, string> = { new: 'Not written', written: 'Written, not linked', linked: 'Linked', off: 'Switched off' };
const STATUS_STYLE: Record<CardCodeStatus, string> = {
  new: 'border-zinc-600 text-zinc-300',
  written: 'border-sky-500/40 text-sky-200',
  linked: 'border-emerald-500/40 text-emerald-200',
  off: 'border-amber-500/40 text-amber-200',
};

export default async function OwnerCardsPage({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  await requireCardOwner('/owner/cards');
  const { batch } = await searchParams;
  const [batches, codes] = await Promise.all([cardBatches(), batch !== undefined ? listCardCodes({ batch, limit: 1000 }) : Promise.resolve([])]);
  const unwritten = codes
    .filter((card) => cardCodeStatus(card) === 'new')
    .map((card) => card.code)
    .reverse();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner" />
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Velox owner console</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Pre-written cards</h1>
          <p className="mt-1 max-w-3xl text-sm text-zinc-400">
            Write blank NFC cards before you sell them. Each card gets its own short link. Only you can assign that link to a client.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/admin/encode" className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400">
              Read / Write NFC card
            </Link>
            <Link href="/owner/clients" className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800">
              Card clients
            </Link>
          </div>
        </header>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">How it works</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-zinc-400">
            <li>Create a batch of card codes below.</li>
            <li>
              Write the cards: open this page in Chrome on an Android phone with NFC and press Start writing, or download the CSV and
              write each link with an NFC writing app.
            </li>
            <li>Print each code on the card or its sleeve to identify it.</li>
            <li>Open <Link href="/owner/clients" className="text-emerald-300 underline">Card clients</Link>, select the client and assign the code. Test the card before delivery.</li>
          </ol>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="mb-4 text-base font-bold text-white">New batch</h2>
          <CardBatchCreator />
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Batches</h2>
          {batches.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-xs">
                <thead className="text-zinc-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Batch</th>
                    <th className="py-2 pr-3 font-semibold">Cards</th>
                    <th className="py-2 pr-3 font-semibold">Written</th>
                    <th className="py-2 pr-3 font-semibold">Linked</th>
                    <th className="py-2 pr-3 font-semibold">Off</th>
                    <th className="py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 text-zinc-300">
                  {batches.map((row) => (
                    <tr key={row.batch}>
                      <td className="py-2 pr-3">
                        <Link href={`/owner/cards?batch=${encodeURIComponent(row.batch)}`} className="font-semibold text-emerald-300 hover:text-emerald-200">
                          {row.batch || '(no name)'}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{row.total}</td>
                      <td className="py-2 pr-3 tabular-nums">{row.written}</td>
                      <td className="py-2 pr-3 tabular-nums">{row.linked}</td>
                      <td className="py-2 pr-3 tabular-nums">{row.off}</td>
                      <td className="py-2 text-right">
                        <a
                          href={`/owner/cards/export?batch=${encodeURIComponent(row.batch)}`}
                          className="inline-flex items-center gap-1 font-semibold text-zinc-300 hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">No card codes yet.</p>
          )}
        </section>

        {batch !== undefined ? (
          <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">Batch “{batch || '(no name)'}”</h2>
              <a
                href={`/owner/cards/export?batch=${encodeURIComponent(batch)}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </a>
            </div>
            <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
              <h3 className="mb-2 text-sm font-bold text-white">Write these cards</h3>
              <CardBatchWriter codes={unwritten} />
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[40rem] text-left text-xs">
                <thead className="text-zinc-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Code</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Member</th>
                    <th className="py-2 pr-3 font-semibold">Written</th>
                    <th className="py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 text-zinc-300">
                  {codes.map((card) => {
                    const status = cardCodeStatus(card);
                    return (
                      <tr key={card.code}>
                        <td className="py-2 pr-3">
                          <span className="font-mono font-bold tracking-wider text-white">{formatCardCode(card.code)}</span>
                          <span className="block break-all font-mono text-[10px] text-zinc-500">{buildCardCodeUrl(card.code)}</span>
                        </td>
                        <td className="py-2 pr-3">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[status]}`}>
                            {STATUS_LABEL[status]}
                          </span>
                        </td>
                        <td className="py-2 pr-3">
                          {card.member_slug ? (
                            <Link href={`/c/${card.member_slug}`} className="text-emerald-300 hover:text-emerald-200">
                              {card.member_name ?? card.member_slug}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 pr-3 text-zinc-400">{card.written_at ? `${formatDateTime(card.written_at)} IST` : '—'}</td>
                        <td className="py-2">
                          <CardCodeActions code={card.code} off={Boolean(card.disabled_at)} linked={Boolean(card.tenant_id)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!codes.length ? <p className="mt-2 text-xs text-zinc-500">No cards in this batch.</p> : null}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
