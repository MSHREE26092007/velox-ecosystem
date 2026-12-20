'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  History,
  Loader2,
  Lock,
  Nfc,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  loadWalletsAction,
  registerWalletAction,
  setWalletStatusAction,
  topupWalletAction,
} from '@/app/dashboard/actions';
import { isWebNfcSupported, normalizeCardUid, scanNfcTagOnce } from '@/lib/nfc/web-nfc';
import { walletCreateSchema, walletTopupSchema } from '@/lib/validators/velox';
import type { Wallet, WalletTransaction } from '@/types/velox';

interface WalletManagerProps {
  initialWallets?: Wallet[];
  initialTransactions?: WalletTransaction[];
}

export function WalletManager({ initialWallets, initialTransactions }: WalletManagerProps) {
  const [nfcSupported, setNfcSupported] = useState(false);

  const [wallets, setWallets] = useState<Wallet[]>(initialWallets ?? []);
  const [transactions, setTransactions] = useState<WalletTransaction[]>(initialTransactions ?? []);
  const [loading, setLoading] = useState(!initialWallets);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Register new wallet state
  const [cardUid, setCardUid] = useState('');
  const [holderName, setHolderName] = useState('');
  const [holderPhone, setHolderPhone] = useState('');
  const [initialBalance, setInitialBalance] = useState('0');
  const [scanningUid, setScanningUid] = useState(false);
  const [creatingWallet, setCreatingWallet] = useState(false);

  // Topup modal/inline state
  const [topupWalletId, setTopupWalletId] = useState<string | null>(null);
  const [topupAmount, setTopupAmount] = useState('500');
  const [topupNote, setTopupNote] = useState('Counter cash top-up');
  const [processingTopup, setProcessingTopup] = useState(false);
  const [togglingWalletId, setTogglingWalletId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await loadWalletsAction();
      if (!result.ok) {
        setBanner({ type: 'error', text: `Failed to fetch wallets: ${result.error}` });
      } else {
        setWallets(result.data.wallets);
        setTransactions(result.data.transactions);
      }
    } catch {
      setBanner({ type: 'error', text: 'Failed to fetch wallets. Check your connection.' });
    }
    setLoading(false);
  };

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
    if (!initialWallets) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScanNewCardUid = async () => {
    setScanningUid(true);
    setBanner(null);
    try {
      const { cardUid: scanned } = await scanNfcTagOnce({ timeoutMs: 30_000 });
      setCardUid(scanned);
      setBanner({ type: 'success', text: `Captured hardware UID ${scanned}.` });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to scan card UID.',
      });
    } finally {
      setScanningUid(false);
    }
  };

  const handleRegisterWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    const parsed = walletCreateSchema.safeParse({
      card_uid: normalizeCardUid(cardUid),
      holder_name: holderName,
      holder_phone: holderPhone,
      initial_balance: initialBalance,
    });

    if (!parsed.success) {
      setBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message || 'Check wallet registration fields.',
      });
      return;
    }

    setCreatingWallet(true);
    let created: Awaited<ReturnType<typeof registerWalletAction>>;
    try {
      created = await registerWalletAction({
        card_uid: parsed.data.card_uid,
        holder_name: parsed.data.holder_name,
        holder_phone: parsed.data.holder_phone || '',
        initial_balance: parsed.data.initial_balance,
      });
    } catch {
      created = { ok: false, error: 'Could not reach the server.' };
    }

    if (!created.ok) {
      setCreatingWallet(false);
      setBanner({ type: 'error', text: created.error || 'Failed to register NFC wallet.' });
      return;
    }
    const createdWallet = created.data;

    setCreatingWallet(false);
    setCardUid('');
    setHolderName('');
    setHolderPhone('');
    setInitialBalance('0');
    setBanner({
      type: 'success',
      text: `Registered wallet for ${createdWallet.holder_name} (${createdWallet.card_uid}).`,
    });
    await loadData();
  };

  const handleTopupSubmit = async (wallet: Wallet) => {
    setBanner(null);
    const parsed = walletTopupSchema.safeParse({
      amount: topupAmount,
      note: topupNote,
    });

    if (!parsed.success) {
      setBanner({
        type: 'error',
        text: parsed.error.issues[0]?.message || 'Invalid top-up amount.',
      });
      return;
    }

    setProcessingTopup(true);
    let result: Awaited<ReturnType<typeof topupWalletAction>>;
    try {
      result = await topupWalletAction({ walletId: wallet.id, amount: parsed.data.amount, note: parsed.data.note || '' });
    } catch {
      result = { ok: false, error: 'Could not reach the server.' };
    }
    setProcessingTopup(false);

    if (!result.ok) {
      setBanner({ type: 'error', text: `Top-up failed: ${result.error}` });
      return;
    }

    setTopupWalletId(null);
    setBanner({
      type: 'success',
      text: `Added ₹${parsed.data.amount.toFixed(2)} to ${result.data.holderName}. New balance: ₹${result.data.newBalance.toFixed(2)}.`,
    });
    await loadData();
  };

  const handleToggleStatus = async (wallet: Wallet) => {
    const nextStatus = wallet.status === 'active' ? 'frozen' : 'active';
    const prevWallets = wallets;

    setTogglingWalletId(wallet.id);
    setWallets((list) =>
      list.map((w) => (w.id === wallet.id ? { ...w, status: nextStatus } : w))
    );

    let errorText: string | null = null;
    try {
      const result = await setWalletStatusAction({ walletId: wallet.id, status: nextStatus });
      if (!result.ok) errorText = result.error;
    } catch {
      errorText = 'Could not reach the server.';
    }

    setTogglingWalletId(null);

    if (errorText) {
      setWallets(prevWallets);
      setBanner({ type: 'error', text: `Failed to update wallet status: ${errorText}` });
      return;
    }

    setBanner({
      type: 'success',
      text: `${wallet.holder_name}'s card (${wallet.card_uid}) is now ${nextStatus.toUpperCase()}.`,
    });
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-medium ${
            banner.type === 'error'
              ? 'border-red-500/40 bg-red-500/10 text-red-200'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Register New NFC Wallet Card */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <PlusCircle className="h-5 w-5 text-emerald-400" />
              Register Closed-Loop Velox Wallet
            </h2>
            <p className="text-xs text-zinc-400">
              Bind a physical NFC card UID to a prepaid customer or campus wallet.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Sync Ledger
          </button>
        </div>

        <form onSubmit={handleRegisterWallet} className="mt-5 grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-zinc-300">Card UID *</label>
            <div className="mt-1 flex gap-1.5">
              <input
                type="text"
                required
                value={cardUid}
                onChange={(e) => setCardUid(e.target.value.toUpperCase())}
                placeholder="04:A1:B2:C3:D4:E5:80"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-emerald-500"
              />
              {nfcSupported && (
                <button
                  type="button"
                  onClick={handleScanNewCardUid}
                  disabled={scanningUid}
                  title="Scan NFC Card UID"
                  className="shrink-0 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 text-emerald-300 hover:bg-emerald-500/25"
                >
                  {scanningUid ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Nfc className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-zinc-300">Holder Name *</label>
            <input
              type="text"
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="Rohan Verma"
              className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-zinc-300">Phone</label>
            <input
              type="tel"
              value={holderPhone}
              onChange={(e) => setHolderPhone(e.target.value)}
              placeholder="+91 98..."
              className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-zinc-300">Opening ₹</label>
            <div className="mt-1 flex gap-2">
              <input
                type="number"
                min="0"
                step="0.01"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={creatingWallet}
                className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {creatingWallet ? 'Saving...' : 'Issue'}
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Active & Frozen Wallets List */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 lg:col-span-7">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <WalletIcon className="h-4 w-4 text-emerald-400" />
            Issued NFC Wallets ({wallets.length})
          </h3>

          <div className="mt-4 space-y-3">
            {wallets.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                No NFC wallets registered yet.
              </p>
            ) : (
              wallets.map((wallet) => {
                const isFrozen = wallet.status === 'frozen';
                const isTopupOpen = topupWalletId === wallet.id;

                return (
                  <motion.div
                    key={wallet.id}
                    layout
                    className={`rounded-2xl border p-4 transition ${
                      isFrozen
                        ? 'border-red-500/30 bg-red-950/20'
                        : 'border-zinc-800 bg-zinc-950/75'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">
                            {wallet.holder_name}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isFrozen
                                ? 'bg-red-500/20 text-red-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {isFrozen ? (
                              <Lock className="h-2.5 w-2.5" />
                            ) : (
                              <ShieldCheck className="h-2.5 w-2.5" />
                            )}
                            {wallet.status}
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1.5 font-mono text-xs text-zinc-400">
                          <CreditCard className="h-3.5 w-3.5 text-zinc-500" />
                          {wallet.card_uid}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="mr-2 text-right">
                          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Balance
                          </p>
                          <p className="font-mono text-base font-extrabold text-emerald-300">
                            ₹{Number(wallet.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setTopupWalletId(isTopupOpen ? null : wallet.id)
                          }
                          className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          + Top Up
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStatus(wallet)}
                          disabled={togglingWalletId === wallet.id}
                          className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            isFrozen
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                              : 'border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                          }`}
                        >
                          {isFrozen ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" /> Unfreeze
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" /> Freeze
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isTopupOpen && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3">
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          value={topupAmount}
                          onChange={(e) => setTopupAmount(e.target.value)}
                          placeholder="Amount ₹"
                          className="w-28 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-xs text-white outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          value={topupNote}
                          onChange={(e) => setTopupNote(e.target.value)}
                          placeholder="Top-up note"
                          className="min-w-[140px] flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleTopupSubmit(wallet)}
                          disabled={processingTopup}
                          className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                          {processingTopup ? 'Adding...' : 'Confirm Credit'}
                        </button>
                      </div>
                    )}
                  </motion.div>
                );
              })
            )}
          </div>
        </section>

        {/* Transaction Ledger */}
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 lg:col-span-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <History className="h-4 w-4 text-cyan-400" />
            Recent Wallet Ledger
          </h3>

          <div className="mt-4 max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
            {transactions.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                No wallet transactions recorded yet.
              </p>
            ) : (
              transactions.map((tx) => {
                const isCredit = tx.type === 'TOPUP' || tx.type === 'REFUND';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/75 px-3.5 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          isCredit
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {tx.wallets?.holder_name || 'Wallet'} • {tx.type}
                        </p>
                        <p className="truncate text-[11px] text-zinc-400">
                          {tx.note || tx.wallets?.card_uid || 'NFC Transaction'}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p
                        className={`font-mono text-xs font-bold ${
                          isCredit ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {isCredit ? '+' : '-'}₹{Number(tx.amount).toFixed(2)}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {new Date(tx.created_at).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
