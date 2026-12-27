'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Copy, Smartphone, Wallet } from 'lucide-react';
import { UpiAppButtons } from '@/components/profile/UpiAppButtons';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { buildUpiAppLinks } from '@/lib/upi-links';

/**
 * Reliable landing splash for `Direct UPI Pay` NFC tap mode.
 * Gently tries launching `upi://pay?...` once on mobile mount AND keeps a clickable QR +
 * explicit Paytm / Google Pay / PhonePe / Any UPI App buttons so browsers never block payment.
 */
export function DirectUpiSplash({
  slug,
  fullName,
  businessName,
  avatarUrl,
  upiId,
}: {
  slug: string;
  fullName: string;
  businessName: string | null;
  avatarUrl: string | null;
  upiId: string;
}) {
  const [amountInput, setAmountInput] = useState('');
  const [copied, setCopied] = useState(false);
  const autoTriedRef = useRef(false);

  const payeeName = businessName || fullName;
  const parsedAmount = Number.parseFloat(amountInput);
  const links = useMemo(
    () =>
      buildUpiAppLinks({
        upiId,
        payeeName,
        amount: Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined,
        note: `Velox Connect - ${fullName}`,
      }),
    [upiId, payeeName, parsedAmount, fullName],
  );

  useEffect(() => {
    if (autoTriedRef.current) return;
    autoTriedRef.current = true;
    // Try opening installed UPI chooser on mobile devices that allow direct scheme navigation.
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      const timer = setTimeout(() => {
        try {
          window.location.href = links.upi;
        } catch {
          // Fallback buttons are already visible immediately.
        }
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [links.upi]);

  const copyUpi = async () => {
    await navigator.clipboard?.writeText(upiId).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 py-8 text-zinc-100">
      <div className="w-full max-w-md space-y-5 rounded-[2rem] border border-indigo-500/35 bg-zinc-900/90 p-6 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          {avatarUrl && avatarUrl.startsWith('https://') ? (
            <img
              src={avatarUrl}
              alt={fullName}
              className="h-16 w-16 rounded-2xl border border-indigo-400/40 object-cover"
            />
          ) : (
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
              <Wallet className="h-7 w-7" />
            </span>
          )}
          <h1 className="mt-3 text-xl font-extrabold text-white">{payeeName}</h1>
          {businessName ? <p className="text-xs text-zinc-400">{fullName}</p> : null}
          <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
            <Smartphone className="h-3 w-3" /> Tap QR or pick your UPI app
          </p>
        </div>

        {/* Clickable QR -> launches installed UPI app */}
        <div className="flex flex-col items-center">
          <a
            href={links.upi}
            aria-label={`Open UPI app to pay ${payeeName}`}
            className="block rounded-2xl transition active:scale-[0.98] hover:ring-2 hover:ring-indigo-400/70"
          >
            <QrCodePanel value={links.upi} filenamePrefix={`upi-${slug}`} size={240} showDownloads={false} />
          </a>
        </div>

        {/* Copyable UPI ID */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">UPI ID</p>
            <p className="break-all font-mono text-sm font-bold text-white">{upiId}</p>
          </div>
          <button
            type="button"
            onClick={copyUpi}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-indigo-400"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Optional amount */}
        <div>
          <label htmlFor="direct-upi-amount" className="block text-[11px] font-semibold text-zinc-400">
            Optional amount (₹ INR)
          </label>
          <input
            id="direct-upi-amount"
            type="number"
            min="1"
            step="0.01"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="Leave blank to enter in app"
            className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-indigo-400"
          />
        </div>

        <div className="flex justify-center">
          <UpiAppButtons links={links} />
        </div>

        <div className="border-t border-zinc-800 pt-3 text-center">
          <Link
            href={`/c/${encodeURIComponent(slug)}?view=hub`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-400 hover:text-emerald-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> View full business card
          </Link>
        </div>
      </div>
    </main>
  );
}
