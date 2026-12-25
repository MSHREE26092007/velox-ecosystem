'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Nfc, Plus, Power, Square, Unlink } from 'lucide-react';
import {
  ownerCheckBatchWriteAction,
  ownerCreateCardBatchAction,
  ownerMarkCardWrittenAction,
  ownerSetCardOffAction,
  ownerUnlinkCardAction,
} from '@/app/owner/card-actions';
import { Notice } from '@/components/ui/form';
import { isWebNfcSupported, writeAndVerifyNtag213Url } from '@/lib/nfc/web-nfc';
import { buildCardCodeUrl, formatCardCode } from '@/lib/validators/velox';

type Message = { tone: 'success' | 'error' | 'info'; text: string } | null;

/** Owner: create a batch of new card codes. */
export function CardBatchCreator() {
  const router = useRouter();
  const [batch, setBatch] = useState('');
  const [count, setCount] = useState('50');
  const [message, setMessage] = useState<Message>(null);
  const [busy, startTransition] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const result = await ownerCreateCardBatchAction({ batch, count: Number(count) });
          if (!result.ok) {
            setMessage({ tone: 'error', text: result.error });
            return;
          }
          setMessage({ tone: 'success', text: `Created ${result.data.codes.length} card codes in “${result.data.batch}”.` });
          router.push(`/owner/cards?batch=${encodeURIComponent(result.data.batch)}`);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
        <label className="block text-xs font-semibold text-zinc-300">
          Batch name
          <input
            value={batch}
            onChange={(event) => setBatch(event.target.value)}
            placeholder="Dec 2026 PVC cards"
            maxLength={60}
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </label>
        <label className="block text-xs font-semibold text-zinc-300">
          How many
          <input
            type="number"
            min={1}
            max={500}
            value={count}
            onChange={(event) => setCount(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60"
      >
        <Plus className="h-4 w-4" />
        {busy ? 'Creating…' : 'Create card codes'}
      </button>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </form>
  );
}

/** Owner, on an Android phone: writes every unwritten code of a batch onto blank cards, one after another. */
export function CardBatchWriter({ codes }: { codes: string[] }) {
  const router = useRouter();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [queue, setQueue] = useState(codes);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [written, setWritten] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSupported(isWebNfcSupported());
    return () => abortRef.current?.abort();
  }, []);
  useEffect(() => setQueue(codes), [codes]);

  const stop = () => {
    abortRef.current?.abort();
    setRunning(false);
  };

  const start = async () => {
    setRunning(true);
    setMessage(null);
    let remaining = [...queue];
    while (remaining.length) {
      const code = remaining[0];
      const controller = new AbortController();
      abortRef.current = controller;
      setMessage({ tone: 'info', text: `Hold a blank card to the back of the phone: card ${formatCardCode(code)} (${remaining.length} left).` });
      try {
        const check = await ownerCheckBatchWriteAction(code);
        if (controller.signal.aborted) return;
        if (!check.ok) throw new Error(check.error);
        const { cardUid } = await writeAndVerifyNtag213Url(buildCardCodeUrl(code), { signal: controller.signal, overwrite: false });
        const saved = await ownerMarkCardWrittenAction(code, cardUid || null);
        if (!saved.ok) throw new Error(`Card written, but not saved: ${saved.error}`);
        remaining = remaining.slice(1);
        setQueue(remaining);
        setWritten((count) => count + 1);
        // A short pause so the same card is not written twice while still on the phone.
        await new Promise((resolve) => setTimeout(resolve, 1500));
        if (controller.signal.aborted) return;
      } catch (error) {
        if (controller.signal.aborted) {
          setMessage({ tone: 'info', text: 'Stopped. Press Start to carry on.' });
        } else {
          setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Writing failed. Try that card again.' });
        }
        setRunning(false);
        router.refresh();
        return;
      }
    }
    setRunning(false);
    setMessage({ tone: 'success', text: 'Finished writing the available codes. Check the card list below.' });
    router.refresh();
  };

  if (!queue.length && !written) {
    if (message?.tone === 'error') return <Notice tone="error">{message.text}</Notice>;
    return <p className="text-xs text-zinc-500">No codes in this batch are waiting to be written.</p>;
  }

  return (
    <div className="space-y-3">
      {supported === false ? (
        <Notice tone="info">
          Writing cards needs Chrome on an Android phone with NFC, over https. On other devices, download the CSV and write the links with an
          NFC writing app.
        </Notice>
      ) : null}
      <p className="text-xs text-zinc-400">
        {queue.length} {queue.length === 1 ? 'card' : 'cards'} left to write{written ? ` · ${written} written now` : ''}. Each card is read back to
        check it.
      </p>
      <div className="flex flex-wrap gap-2">
        {running ? (
          <button
            type="button"
            onClick={stop}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            <Square className="h-4 w-4" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            disabled={!supported || !queue.length}
            onClick={start}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Nfc className="h-4 w-4" />
            Start writing
          </button>
        )}
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  );
}

/** Owner: switch a code off or on, or unlink it from its member. */
export function CardCodeActions({ code, off, linked }: { code: string; off: boolean; linked: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const run = (action: () => Promise<{ ok: boolean; error?: string }>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? 'Failed.');
      router.refresh();
    });
  };
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        disabled={busy}
        onClick={() => run(() => ownerSetCardOffAction(code, !off))}
        className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-60"
      >
        <Power className="h-3 w-3" />
        {off ? 'Switch on' : 'Switch off'}
      </button>
      {linked ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => ownerUnlinkCardAction(code), `Unlink card ${formatCardCode(code)} from its member? Only you can assign it again.`)}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-60"
        >
          <Unlink className="h-3 w-3" />
          Unlink
        </button>
      ) : null}
      {error ? <span className="text-[11px] text-red-300">{error}</span> : null}
    </div>
  );
}
