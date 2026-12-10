'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertOctagon,
  CheckCircle2,
  CreditCard,
  Loader2,
  Nfc,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { createOptionalClient } from '@/lib/supabase/client';
import {
  isWebNfcSupported,
  normalizeCardUid,
  scanNfcTagOnce,
} from '@/lib/nfc/web-nfc';
import { posPaymentSchema } from '@/lib/validators/velox';
import type { NfcPaymentRpcResult } from '@/types/velox';

type PosState =
  | { kind: 'idle' }
  | { kind: 'awaiting_tap' }
  | { kind: 'processing'; cardUid: string }
  | {
      kind: 'success';
      amount: number;
      cardUid: string;
      receipt: NfcPaymentRpcResult;
    }
  | { kind: 'error'; message: string; cardUid?: string };

const QUICK_AMOUNTS = [50, 100, 200, 500, 1000];

export default function VeloxPayPosPage() {
  const supabase = useMemo(() => createOptionalClient(), []);
  const abortRef = useRef<AbortController | null>(null);

  const [merchantId, setMerchantId] = useState<string | null>(null);
  const [merchantName, setMerchantName] = useState<string>('Velox Merchant');
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);

  const [amountInput, setAmountInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [manualUid, setManualUid] = useState<string>('');
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [posState, setPosState] = useState<PosState>({ kind: 'idle' });

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());

    async function loadMerchant() {
      if (!supabase) {
        setAuthLoading(false);
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setMerchantId(user.id);
        const { data: profile } = await supabase
          .from('profiles')
          .select('business_name, full_name')
          .eq('id', user.id)
          .maybeSingle();

        if (profile) {
          setMerchantName(profile.business_name || profile.full_name || 'Velox Merchant');
        }
      }
      setAuthLoading(false);
    }

    loadMerchant();
    return () => {
      abortRef.current?.abort();
    };
  }, [supabase]);

  const executePaymentRpc = async (cardUid: string, amount: number, note: string) => {
    if (!supabase) {
      setPosState({
        kind: 'error',
        message: 'Supabase .env.local not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable Velox Pay.',
      });
      return;
    }

    if (!merchantId) {
      setPosState({
        kind: 'error',
        message: 'Merchant session missing. Sign in with your Velox merchant account to accept payments.',
      });
      return;
    }

    const normalizedUid = normalizeCardUid(cardUid);
    setPosState({ kind: 'processing', cardUid: normalizedUid });

    const { data, error } = await supabase.rpc('process_nfc_payment', {
      p_card_uid: normalizedUid,
      p_merchant_id: merchantId,
      p_amount: amount,
      p_note: note || null,
    });

    if (error) {
      setPosState({
        kind: 'error',
        cardUid: normalizedUid,
        message: error.message || 'Payment declined.',
      });
      return;
    }

    const receipt = data as NfcPaymentRpcResult;
    setPosState({
      kind: 'success',
      amount,
      cardUid: normalizedUid,
      receipt,
    });
  };

  const handleTapCustomerCard = async () => {
    const parsed = posPaymentSchema.safeParse({
      amount: amountInput,
      note: noteInput,
    });

    if (!parsed.success) {
      setPosState({
        kind: 'error',
        message: parsed.error.issues[0]?.message || 'Enter a valid INR amount.',
      });
      return;
    }

    if (!merchantId) {
      setPosState({
        kind: 'error',
        message: 'Sign in as an authenticated Velox merchant before charging cards.',
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setPosState({ kind: 'awaiting_tap' });
      const { cardUid } = await scanNfcTagOnce({
        timeoutMs: 45_000,
        signal: controller.signal,
      });
      await executePaymentRpc(cardUid, parsed.data.amount, parsed.data.note || '');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPosState({ kind: 'idle' });
        return;
      }
      setPosState({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Unable to read customer NFC card.',
      });
    }
  };

  const handleManualCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = posPaymentSchema.safeParse({
      amount: amountInput,
      note: noteInput,
    });

    if (!parsed.success) {
      setPosState({
        kind: 'error',
        message: parsed.error.issues[0]?.message || 'Enter a valid INR amount.',
      });
      return;
    }

    if (!manualUid.trim()) {
      setPosState({ kind: 'error', message: 'Enter a valid card UID.' });
      return;
    }

    await executePaymentRpc(manualUid, parsed.data.amount, parsed.data.note || '');
  };

  const handleResetTerminal = () => {
    abortRef.current?.abort();
    setAmountInput('');
    setNoteInput('');
    setPosState({ kind: 'idle' });
  };

  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100">
      <div className="mx-auto flex max-w-md flex-col gap-5">
        {/* Terminal Header */}
        <header className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Velox Pay POS
              </p>
              <p className="text-sm font-semibold text-white">
                {authLoading ? 'Checking session...' : merchantName}
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              nfcSupported
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            {nfcSupported ? 'NFC Ready' : 'No Web NFC'}
          </span>
        </header>

        {!authLoading && !merchantId && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>
              Not signed in. Authenticate with your Supabase merchant account to execute atomic wallet charges.
            </span>
          </div>
        )}

        {nfcSupported === false && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Tap-to-Pay requires Android Chrome or Samsung Internet. Use the manual UID panel below only for QA testing.
            </span>
          </div>
        )}

        {/* Amount & Terminal Surface */}
        <AnimatePresence mode="wait">
          {posState.kind === 'success' ? (
            <motion.section
              key="pos-success"
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="rounded-3xl border border-emerald-500/50 bg-gradient-to-b from-emerald-500/20 to-zinc-900 p-6 text-center shadow-2xl"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-zinc-950"
              >
                <CheckCircle2 className="h-9 w-9" />
              </motion.div>

              <p className="mt-4 text-xs font-bold uppercase tracking-widest text-emerald-300">
                Payment Approved
              </p>
              <p className="mt-1 font-mono text-4xl font-extrabold text-white">
                ₹{posState.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </p>
              <p className="mt-2 text-sm text-zinc-200">
                Holder: <strong className="text-white">{posState.receipt.holder_name}</strong>
              </p>

              <div className="mt-5 space-y-2 rounded-2xl border border-emerald-500/30 bg-zinc-950/70 p-4 text-left text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Remaining Balance</span>
                  <span className="font-mono font-bold text-emerald-300">
                    ₹{Number(posState.receipt.new_balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Card UID</span>
                  <span className="font-mono text-zinc-200">{posState.cardUid}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-zinc-400">Tx ID</span>
                  <span className="truncate font-mono text-zinc-400">
                    {posState.receipt.transaction_id}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetTerminal}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-4 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400"
              >
                <RotateCcw className="h-4 w-4" />
                New Charge
              </button>
            </motion.section>
          ) : posState.kind === 'error' ? (
            <motion.section
              key="pos-error"
              initial={{ x: -8, opacity: 0 }}
              animate={{ x: [0, -8, 8, -4, 4, 0], opacity: 1 }}
              transition={{ duration: 0.4 }}
              className="rounded-3xl border border-red-500/50 bg-gradient-to-b from-red-500/20 to-zinc-900 p-6 text-center shadow-2xl"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white">
                <AlertOctagon className="h-9 w-9" />
              </div>
              <p className="mt-4 text-xs font-bold uppercase tracking-widest text-red-300">
                Transaction Declined
              </p>
              <p className="mt-2 text-sm leading-relaxed text-red-100">{posState.message}</p>
              {posState.cardUid && (
                <p className="mt-2 font-mono text-xs text-red-300/80">Card UID: {posState.cardUid}</p>
              )}

              <div className="mt-6 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPosState({ kind: 'idle' })}
                  className="rounded-2xl border border-zinc-700 bg-zinc-800 py-3.5 text-sm font-semibold text-white hover:bg-zinc-700"
                >
                  Edit Amount
                </button>
                <button
                  type="button"
                  onClick={handleTapCustomerCard}
                  disabled={!nfcSupported}
                  className="rounded-2xl bg-red-500 py-3.5 text-sm font-bold text-white hover:bg-red-400 disabled:opacity-50"
                >
                  Retry Tap
                </button>
              </div>
            </motion.section>
          ) : (
            <motion.section
              key="pos-input"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl"
            >
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Charge Amount (INR)
              </label>
              <div className="mt-2 flex items-center rounded-2xl border border-zinc-700 bg-zinc-950 px-4 py-3 focus-within:border-emerald-500">
                <span className="mr-2 font-mono text-3xl font-bold text-emerald-400">₹</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  disabled={posState.kind === 'awaiting_tap' || posState.kind === 'processing'}
                  className="w-full bg-transparent font-mono text-4xl font-extrabold text-white outline-none placeholder:text-zinc-700"
                />
              </div>

              {/* Quick Chips */}
              <div className="mt-3 flex flex-wrap gap-2">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(String(amt))}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 font-mono text-xs font-semibold text-zinc-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold text-zinc-400">
                  Order Note (Optional)
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Canteen combo / Event pass"
                  className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>

              {/* Primary Tap Button */}
              <div className="mt-6">
                {posState.kind === 'awaiting_tap' ? (
                  <div className="space-y-3 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-5 text-center">
                    <motion.div
                      animate={{ scale: [1, 1.12, 1] }}
                      transition={{ repeat: Infinity, duration: 1.4 }}
                      className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-cyan-500/20 text-cyan-300"
                    >
                      <Nfc className="h-8 w-8" />
                    </motion.div>
                    <p className="text-sm font-bold text-cyan-200">
                      Hold Customer Card to Phone Back...
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        abortRef.current?.abort();
                        setPosState({ kind: 'idle' });
                      }}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300"
                    >
                      Cancel Scan
                    </button>
                  </div>
                ) : posState.kind === 'processing' ? (
                  <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 py-4 text-sm font-semibold text-emerald-300">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Processing atomic debit for {posState.cardUid}...
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleTapCustomerCard}
                    disabled={!nfcSupported || !merchantId}
                    className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 py-4 text-base font-extrabold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Nfc className="h-5 w-5" />
                    Tap Customer Card
                  </button>
                )}
              </div>

              {/* Manual QA UID Toggle */}
              <div className="mt-5 border-t border-zinc-800 pt-4">
                <button
                  type="button"
                  onClick={() => setShowManualFallback((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  {showManualFallback ? 'Hide Manual UID Entry' : 'Desktop QA / Manual UID Entry'}
                </button>

                {showManualFallback && (
                  <form onSubmit={handleManualCharge} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={manualUid}
                      onChange={(e) => setManualUid(e.target.value.toUpperCase())}
                      placeholder="04:A1:B2:C3:D4:E5:80"
                      className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={!merchantId}
                      className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-45"
                    >
                      Charge
                    </button>
                  </form>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
