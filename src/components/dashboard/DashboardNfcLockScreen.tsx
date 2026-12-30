'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Loader2, Lock, Nfc, ShieldAlert, Smartphone } from 'lucide-react';
import { signOutAction } from '@/app/auth/actions';
import { isWebNfcSupported, scanNfcTagOnce } from '@/lib/nfc/web-nfc';

export function DashboardNfcLockScreen({
  memberName,
  slug,
  unlockMinutes,
  hasCardCode,
  isAdmin = false,
}: {
  memberName: string;
  slug: string;
  unlockMinutes: number;
  hasCardCode: boolean;
  /** The site owner can always reach the console, which has its own sign-in check. */
  isAdmin?: boolean;
}) {
  const router = useRouter();
  const [webNfcReady, setWebNfcReady] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setWebNfcReady(isWebNfcSupported());
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const startTapScan = async () => {
    setError(null);
    setSuccess(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setScanning(true);

    try {
      const scan = await scanNfcTagOnce({ timeoutMs: 45_000, signal: controller.signal });
      setScanning(false);
      setVerifying(true);

      const res = await fetch('/api/dashboard/nfc-unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardUid: scan.cardUid, records: scan.records }),
      });
      const out = (await res.json()) as { ok?: boolean; error?: string; unlockMinutes?: number };
      if (!res.ok || !out.ok) {
        setError(out.error || 'This NFC card is not authorized to unlock this dashboard.');
        setVerifying(false);
        return;
      }

      setSuccess(`Verified! Unlocking your dashboard for ${out.unlockMinutes ?? unlockMinutes} minutes…`);
      router.refresh();
      // Hard navigation fallback ensures all server components re-read the new HttpOnly cookie cleanly
      setTimeout(() => {
        window.location.href = window.location.pathname + window.location.search;
      }, 350);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Could not read NFC card. Hold it still against the back of your phone.');
    } finally {
      setScanning(false);
      setVerifying(false);
    }
  };

  const cancelScan = () => {
    abortRef.current?.abort();
    setScanning(false);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-x-clip bg-zinc-950 px-4 py-10 text-zinc-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(16,185,129,0.16),transparent_55%),radial-gradient(circle_at_80%_75%,rgba(245,158,11,0.1),transparent_45%)]"
      />
      <div className="relative z-10 w-full max-w-md space-y-6 rounded-[2rem] border border-amber-400/35 bg-zinc-900/90 p-6 text-center shadow-[0_30px_90px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md sm:p-8">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full border-2 border-emerald-400/40 ${scanning ? 'animate-ping' : ''}`}
          />
          <span className="relative flex h-20 w-20 items-center justify-center rounded-full border border-emerald-400/50 bg-gradient-to-br from-emerald-500/20 to-amber-500/15 text-emerald-300 shadow-[0_0_40px_rgba(16,185,129,0.28)]">
            {success ? <CheckCircle2 className="h-9 w-9 text-emerald-400" /> : scanning ? <Nfc className="h-9 w-9 animate-pulse" /> : <Lock className="h-9 w-9 text-amber-300" />}
          </span>
        </div>

        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Nfc className="h-3.5 w-3.5" />
            Hardware-Locked Dashboard
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">Tap Your Velox Card to Unlock</h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Hi <span className="font-semibold text-zinc-200">{memberName}</span>, your private leads, notes, contacts, and ID vault stay locked until you tap your own physical NFC card.
          </p>
        </div>

        {error ? (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-3 text-left text-xs text-rose-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <span>{error}</span>
          </div>
        ) : null}

        {success ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        ) : null}

        {webNfcReady ? (
          <div className="space-y-2.5">
            {scanning ? (
              <>
                <button
                  type="button"
                  disabled
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-extrabold text-zinc-950"
                >
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Hold Your NFC Card Near Back of Phone…
                </button>
                <button
                  type="button"
                  onClick={cancelScan}
                  className="text-xs font-semibold text-zinc-400 underline hover:text-white"
                >
                  Cancel scan
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={verifying || Boolean(success)}
                onClick={startTapScan}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-5 py-3.5 text-sm font-extrabold text-zinc-950 shadow-lg shadow-emerald-500/20 hover:brightness-105 disabled:opacity-50"
              >
                {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Nfc className="h-4 w-4" />}
                {verifying ? 'Verifying Card…' : 'Tap My NFC Card to Unlock'}
              </button>
            )}
            <p className="text-[11px] text-zinc-500">
              Stays unlocked for {unlockMinutes} minutes on this device, or tap “Lock now” anytime.
            </p>
          </div>
        ) : (
          <div className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 text-left text-xs text-zinc-300">
            <p className="flex items-center gap-1.5 font-bold text-amber-300">
              <Smartphone className="h-4 w-4" />
              Tap your card directly on your phone
            </p>
            <p className="leading-relaxed text-zinc-400">
              {hasCardCode
                ? 'On iPhone or desktop, tap your physical Velox NFC card directly against the top of your iPhone while signed in to unlock your dashboard automatically.'
                : 'Your browser does not support Web NFC scanning. Open this page in Android Chrome to scan your card UID, or ask the Velox founder to encode a /t/<code> tap link onto your card for iPhone unlocking.'}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-zinc-800 pt-4 text-xs">
          <Link href={`/c/${slug}`} className="font-semibold text-emerald-300 hover:text-emerald-200">
            View public card
          </Link>
          {isAdmin ? (
            <>
              <span className="text-zinc-700">·</span>
              <Link href="/owner" className="font-semibold text-sky-300 hover:text-sky-200">
                Owner console
              </Link>
            </>
          ) : null}
          <span className="text-zinc-700">·</span>
          <Link href="/contact" className="text-zinc-400 hover:text-white">
            Lost card?
          </Link>
          <span className="text-zinc-700">·</span>
          <form action={signOutAction}>
            <button type="submit" className="text-zinc-400 hover:text-rose-300">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
