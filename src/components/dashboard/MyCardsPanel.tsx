import Link from 'next/link';
import { CreditCard } from 'lucide-react';
import { formatDate } from '@/lib/format';
import type { CardCode } from '@/lib/platform/card-codes';
import { formatCardCode } from '@/lib/validators/velox';

export function MyCardsPanel({ cards, direct }: { cards: CardCode[]; direct: boolean }) {
  return (
    <section id="my-cards" className="scroll-mt-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <div className="flex items-center gap-2">
        <CreditCard className="h-4 w-4 shrink-0 text-emerald-400" />
        <h2 className="text-base font-bold text-white">My Velox cards</h2>
      </div>
      <p className="mt-1 text-sm text-zinc-400">
        Velox prepares and links your NFC cards before delivery.{' '}
        <Link href="/contact" className="font-semibold text-emerald-300 underline">Report a lost card</Link> or{' '}
        <Link href="/dashboard?tab=vault" className="font-semibold text-amber-300 underline">manage biometric passkey &amp; ID vault</Link>.
      </p>
      {direct || cards.length ? (
        <ul className="mt-4 divide-y divide-zinc-800 text-sm text-zinc-300">
          {direct ? <li className="py-2">NFC card · Linked to your page</li> : null}
          {cards.map((card) => (
            <li key={card.code} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="font-mono font-bold tracking-widest text-white">{formatCardCode(card.code)}</span>
              <span>{card.disabled_at ? 'Switched off' : 'Active'}{card.claimed_at ? ` · linked ${formatDate(card.claimed_at)}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Link href="/shop" className="mt-3 inline-block text-sm font-semibold text-emerald-300">Order an NFC card</Link>
      )}
    </section>
  );
}
