'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Cpu,
  Nfc,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { bindCardAction, listEncoderCardsAction } from '@/app/admin/encode/actions';
import type { EncoderCard } from '@/lib/platform/encoder';
import {
  isWebNfcSupported,
  scanNfcTagOnce,
  writeAndVerifyNtag213Url,
} from '@/lib/nfc/web-nfc';
import {
  buildNfcCardUrl,
  buildQrCardUrl,
  getUtf8ByteLength,
  NTAG213_MAX_URL_BYTES,
  ntag213SlugSchema,
  VELOX_CARD_BASE_URL,
} from '@/lib/validators/velox';
import { QrCodePanel } from '@/components/ui/QrCodePanel';

type EncodePhase = 'idle' | 'writing' | 'verifying' | 'binding' | 'success' | 'error';

interface CardEncoderProps {
  initialCards: EncoderCard[];
  isAdmin: boolean;
  offline: boolean;
}

export function CardEncoder({ initialCards, isAdmin, offline }: CardEncoderProps) {
  const abortRef = useRef<AbortController | null>(null);

  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);
  const [profiles, setProfiles] = useState<EncoderCard[]>(initialCards);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(initialCards[0]?.id ?? '');
  const [slugInput, setSlugInput] = useState<string>(initialCards[0]?.slug ?? '');
  const [phase, setPhase] = useState<EncodePhase>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastBoundUid, setLastBoundUid] = useState<string | null>(initialCards[0]?.card_uid ?? null);
  const [scanResult, setScanResult] = useState<{ cardUid: string; records: string[] } | null>(null);

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
  }, []);

  const loadProfiles = async () => {
    if (offline) return;
    setLoadingProfiles(true);
    try {
      const result = await listEncoderCardsAction();
      if (!result.ok) {
        setStatusMessage(`Failed to load cards: ${result.error}`);
        setPhase('error');
      } else {
        setProfiles(result.data);
        const current = result.data.find((card) => card.id === selectedProfileId) ?? result.data[0];
        if (current) {
          setSelectedProfileId(current.id);
          setLastBoundUid(current.card_uid);
        }
      }
    } catch {
      setStatusMessage('Failed to load cards. Check your connection.');
      setPhase('error');
    }
    setLoadingProfiles(false);
  };

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  const handleSelectProfile = (profileId: string) => {
    setSelectedProfileId(profileId);
    const found = profiles.find((p) => p.id === profileId);
    if (found) {
      setSlugInput(found.slug);
      setLastBoundUid(found.card_uid);
      setPhase('idle');
      setStatusMessage('');
    }
  };

  const normalizedSlug = slugInput.trim().toLowerCase();
  // The chip gets the link marked as an NFC tap; the printed QR code gets the one marked as a scan.
  const targetUrl = buildNfcCardUrl(normalizedSlug);
  const qrUrl = buildQrCardUrl(normalizedSlug);
  const urlByteLength = getUtf8ByteLength(targetUrl);
  const slugValidation = ntag213SlugSchema.safeParse(normalizedSlug);
  const byteRatio = Math.min(100, Math.round((urlByteLength / NTAG213_MAX_URL_BYTES) * 100));

  const handleWriteAndBind = async () => {
    if (!selectedProfile) {
      setPhase('error');
      setStatusMessage('Select a vendor profile first.');
      return;
    }

    if (!slugValidation.success) {
      setPhase('error');
      setStatusMessage(slugValidation.error.issues[0]?.message || 'Invalid slug.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setPhase('writing');
      setStatusMessage(`Hold blank NTAG213/NTAG215 PVC card against phone back to write ${targetUrl}...`);

      const { cardUid, verifiedUrl } = await writeAndVerifyNtag213Url(targetUrl, {
        signal: controller.signal,
        onPhase: (next) => {
          if (next === 'verifying') {
            setPhase('verifying');
            setStatusMessage('Write succeeded. Keep card steady for read-back URL verification...');
          }
        },
      });

      setPhase('binding');
      setStatusMessage(`Verified ${verifiedUrl}. Binding UID ${cardUid} to ${selectedProfile.full_name}...`);

      if (offline) {
        throw new Error(`Card written (${cardUid}), but the platform is not configured, so it was not linked.`);
      }

      const bound = await bindCardAction({ tenantId: selectedProfile.id, cardUid, slug: normalizedSlug });
      if (!bound.ok) {
        throw new Error(`Card written (${cardUid}), but linking failed: ${bound.error}`);
      }

      setProfiles((prev) => prev.map((item) => (item.id === selectedProfile.id ? bound.data : item)));
      setLastBoundUid(cardUid);
      setPhase('success');
      setStatusMessage(
        `Encoded & verified (${urlByteLength}B) and bound UID ${cardUid} to ${selectedProfile.full_name}.`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setPhase('idle');
        setStatusMessage('NFC operation cancelled.');
        return;
      }
      setPhase('error');
      setStatusMessage(err instanceof Error ? err.message : 'Unexpected NFC encoding failure.');
    }
  };

  const handleScanInspect = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setPhase('verifying');
      setStatusMessage('Hold any NFC card against phone back to inspect UID & NDEF payload...');
      const result = await scanNfcTagOnce({ signal: controller.signal });
      setScanResult(result);
      setPhase('idle');
      setStatusMessage(`Read UID ${result.cardUid} (${result.records.length} NDEF record(s)).`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setPhase('error');
      setStatusMessage(err instanceof Error ? err.message : 'Unable to scan NFC tag.');
    }
  };

  const handleCancelNfc = () => {
    abortRef.current?.abort();
    setPhase('idle');
    setStatusMessage('NFC operation cancelled.');
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>
        <header className="mb-8 flex flex-col gap-3 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Cpu className="h-3.5 w-3.5" />
              SHREE GROUPS • NTAG213 / NTAG215 Provisioning Station
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Web NFC Encoder & Reverse QR Studio
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Write compact card links, read back hardware <code className="text-emerald-300">card_uid</code>, and export print-ready QR codes.
            </p>
          </div>

          <button
            type="button"
            onClick={loadProfiles}
            disabled={loadingProfiles || offline}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingProfiles ? 'animate-spin' : ''}`} />
            {isAdmin ? 'Refresh members' : 'Refresh'}
          </button>
        </header>

        {offline && (
          <div className="mb-6 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-4 text-xs text-cyan-200">
            <strong className="text-cyan-300">Offline / Setup Mode:</strong> The Velox platform is not configured yet (see <code className="text-white">docs/PLATFORM_SETUP.md</code>). You can still check that the card address fits an NTAG213 chip and export 1200px PNG / SVG backup QR codes; configure the platform to link cards to members.
          </div>
        )}

        {nfcSupported === false && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-amber-300">
                Web NFC (NDEFReader) is not supported on this browser
              </p>
              <p className="mt-1 text-xs text-amber-200/80">
                Open this page over HTTPS on <strong>Android Chrome</strong> or <strong>Samsung Internet</strong> (e.g., Samsung Galaxy A35 5G) to write physical NTAG213/NTAG215 chips. You can still check the card address and export backup SVG/PNG QR codes here.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Vendor + Byte Budget + NFC Actions */}
          <section className="space-y-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-6 shadow-xl lg:col-span-7">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                1. {isAdmin ? 'Select member' : 'Card owner'}
              </label>
              <select
                value={selectedProfileId}
                onChange={(e) => handleSelectProfile(e.target.value)}
                disabled={loadingProfiles || profiles.length <= 1}
                className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-500 disabled:opacity-90"
              >
                {profiles.length === 0 ? <option value="">No cards available</option> : null}
                {profiles.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.full_name} {vendor.business_name ? `(${vendor.business_name})` : ''} — /{vendor.slug}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  2. Compact NTAG213 Slug (45-Byte Budget)
                </label>
                <span
                  className={`font-mono text-xs font-semibold ${
                    urlByteLength <= NTAG213_MAX_URL_BYTES ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {urlByteLength} / {NTAG213_MAX_URL_BYTES} bytes
                </span>
              </div>

              <div className="mt-2 flex flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 focus-within:border-emerald-500 sm:flex-row sm:items-center">
                <span className="shrink-0 border-b border-zinc-800 bg-zinc-900/90 px-3 py-2 font-mono text-xs text-zinc-400 sm:border-b-0 sm:border-r sm:py-3">
                  {VELOX_CARD_BASE_URL}
                </span>
                <input
                  type="text"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value.toLowerCase())}
                  placeholder="shree-traders"
                  spellCheck={false}
                  autoCapitalize="none"
                  className="w-full min-w-0 bg-transparent px-3 py-3 font-mono text-sm text-white outline-none"
                />
              </div>

              {/* Byte Budget Meter */}
              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      urlByteLength <= NTAG213_MAX_URL_BYTES ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                    style={{ width: `${byteRatio}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-zinc-400">
                  {slugValidation.success ? (
                    <span className="text-emerald-300">
                      Fits 144-byte NTAG213 &amp; 504-byte NTAG215 PVC cards with NDEF overhead room.
                    </span>
                  ) : (
                    <span className="text-red-400">{slugValidation.error.issues[0]?.message}</span>
                  )}
                </p>
              </div>
            </div>

            {/* Bound UID Badge */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-zinc-500">Bound Hardware Card UID</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                  {lastBoundUid || 'Unlinked (Write a card to bind serialNumber)'}
                </p>
              </div>
              {lastBoundUid && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  UID Linked
                </span>
              )}
            </div>

            {/* Primary NFC Action Buttons */}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleWriteAndBind}
                disabled={!nfcSupported || !slugValidation.success || !selectedProfile || phase === 'writing' || phase === 'verifying' || phase === 'binding'}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Nfc className="h-4 w-4 shrink-0" />
                Write &amp; Verify NTAG213 Card
              </button>

              <button
                type="button"
                onClick={handleScanInspect}
                disabled={!nfcSupported || phase === 'writing' || phase === 'verifying' || phase === 'binding'}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ScanLine className="h-4 w-4 shrink-0" />
                Read Tag
              </button>

              {(phase === 'writing' || phase === 'verifying' || phase === 'binding') && (
                <button
                  type="button"
                  onClick={handleCancelNfc}
                  className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/20"
                >
                  Cancel
                </button>
              )}
            </div>

            {/* Live Status Banner */}
            <AnimatePresence mode="wait">
              {statusMessage && (
                <motion.div
                  key={`${phase}-${statusMessage}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                    phase === 'error'
                      ? 'border-red-500/40 bg-red-500/10 text-red-200'
                      : phase === 'success'
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                  }`}
                >
                  {phase === 'error' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  ) : phase === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 animate-pulse text-cyan-400" />
                  )}
                  <p className="leading-relaxed">{statusMessage}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {scanResult && (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-4 text-xs">
                <p className="font-semibold text-zinc-300">Last Inspected Tag</p>
                <p className="mt-1 font-mono text-emerald-300">UID: {scanResult.cardUid}</p>
                <p className="mt-1 font-mono text-zinc-400">
                  Records: {scanResult.records.length ? scanResult.records.join(' | ') : '(blank / unformatted)'}
                </p>
              </div>
            )}
          </section>

          {/* Right Column: High-Res Backup QR for PVC Reverse Printing */}
          <aside className="flex flex-col justify-between rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-6 shadow-xl lg:col-span-5">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                3. CR80 PVC Reverse Backup QR
              </span>
              <h2 className="mt-1 text-lg font-bold text-white">Print-Ready Vector &amp; PNG</h2>
              <p className="mt-1 text-xs text-zinc-400">
                High error-correction (Level H) QR code with the same card link, for phones without NFC. Scans are counted separately from taps.
              </p>

              <div className="mt-6 flex justify-center">
                {slugValidation.success ? (
                  <QrCodePanel
                    value={qrUrl}
                    filenamePrefix={`velox-card-${normalizedSlug}`}
                    size={220}
                    caption={qrUrl}
                  />
                ) : (
                  <div className="flex h-56 w-56 items-center justify-center rounded-2xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500">
                    Enter a valid card address to render the backup QR.
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 text-xs text-zinc-400">
              <p className="font-semibold text-zinc-200">CR80 Print Spec</p>
              <p className="mt-1">
                Dimensions: 85.6 × 53.98 mm • Recommended QR print size: 18 × 18 mm on matte black/white PVC reverse.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
