'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, Link2, Power } from 'lucide-react';
import {
  claimPendingCardAction,
  dismissPendingCardAction,
  linkCardAction,
  setMyCardOffAction,
} from '@/app/dashboard/card-actions';
import { Notice } from '@/components/ui/form';
import type { CardCode } from '@/lib/platform/card-codes';
import { formatCardCode } from '@/lib/validators/velox';

const DATE = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

type Message = { tone: 'success' | 'error'; text: string } | null;
type Result<T> = { ok: true; data: T } | { ok: false; error: string };

function useAction(setMessage: (message: Message) => void) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const run = <T,>(action: () => Promise<Result<T>>, done: (data: T) => void) => {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) done(result.data);
        else setMessage({ tone: 'error', text: result.error });
      } catch {
        setMessage({ tone: 'error', text: 'Could not reach the server.' });
      }
      router.refresh();
    });
  };
  return { busy, run };
}

/**
 * Top of the dashboard: the new card tapped before signing in, or the result of linking one on the
 * activation page. It stays in one place, so its message survives the page refresh after linking.
 */
export function CardLinkNotice({ pendingCode, notice }: { pendingCode: string | null; notice: Message }) {
  const [pending, setPending] = useState(pendingCode);
  const [message, setMessage] = useState<Message>(notice);
  const { busy, run } = useAction(setMessage);
  useEffect(() => {
    if (pendingCode) setPending(pendingCode);
  }, [pendingCode]);

  if (!pending && !message) return null;
  return (
    <section aria-live="polite" className="space-y-3">
      {pending ? (
        <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-5">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 shrink-0 text-emerald-300" />
            <p className="text-sm font-semibold text-emerald-100">You tapped a new Velox card ({formatCardCode(pending)}).</p>
          </div>
          <p className="mt-1 text-xs text-emerald-100/80">Link it to your card page? After that, a tap on it opens your card.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(claimPendingCardAction, (data) => {
                  setPending(null);
                  setMessage({ tone: 'success', text: data.message });
                })
              }
              className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              Link this card
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(dismissPendingCardAction, () => setPending(null))}
              className="rounded-xl border border-zinc-700 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-60"
            >
              Not now
            </button>
          </div>
        </div>
      ) : null}
      {message ? (
        <Notice tone={message.tone}>
          {message.text}{' '}
          <a href="#my-cards" className="font-semibold underline">
            My Velox cards
          </a>
        </Notice>
      ) : null}
    </section>
  );
}

/** Pre-written Velox cards linked to this member: switch one off, or link another by its printed code. */
export function MyCardsPanel({ initialCards }: { initialCards: CardCode[] }) {
  const [cards, setCards] = useState(initialCards);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<Message>(null);
  const { busy, run } = useAction(setMessage);
  // The server's list wins after every refresh (for example after linking from the notice above).
  useEffect(() => setCards(initialCards), [initialCards]);

  const linked = (data: { message: string; cards: CardCode[] }) => {
    setCards(data.cards);
    setMessage({ tone: 'success', text: data.message });
  };

  return (
    <section id="my-cards" className="scroll-mt-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6">
      <div className="flex items-center gap-2">
        <CreditCard className="h-4 w-4 shrink-0 text-emerald-400" />
        <h2 className="text-base font-bold text-white">My Velox cards</h2>
      </div>
      <p className="mt-1 text-xs text-zinc-400">
        Cards bought from Velox come ready to use: link one here and a tap on it opens your card page. Lost a card? Switch it off.
      </p>

      {cards.length ? (
        <ul className="mt-4 divide-y divide-zinc-800 rounded-2xl border border-zinc-800">
          {cards.map((card) => {
            const off = Boolean(card.disabled_at);
            return (
              <li key={card.code} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold tracking-widest text-white">{formatCardCode(card.code)}</p>
                  <p className="text-[11px] text-zinc-500">
                    {off ? 'Switched off' : 'Active'}
                    {card.claimed_at ? ` · linked ${DATE.format(new Date(card.claimed_at))}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => setMyCardOffAction(card.code, !off), (next) => setCards(next))}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold disabled:opacity-60 ${
                    off ? 'border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/10' : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {off ? 'Switch on' : 'Switch off'}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-zinc-500">No Velox cards linked yet.</p>
      )}

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => linkCardAction(code), (data) => {
            setCode('');
            linked(data);
          });
        }}
      >
        <label htmlFor="link-card-code" className="sr-only">
          Card code
        </label>
        <input
          id="link-card-code"
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          placeholder="Card code, e.g. ABCD-2345"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          className="w-full min-w-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm tracking-widest text-white outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={busy || code.trim().length < 8}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-60"
        >
          <Link2 className="h-3.5 w-3.5" />
          Link a card
        </button>
      </form>

      {message ? (
        <div className="mt-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      ) : null}
    </section>
  );
}
