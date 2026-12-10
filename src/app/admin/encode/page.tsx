'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Nfc,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { createOptionalClient } from '@/lib/supabase/client';
import {
  isWebNfcSupported,
  scanNfcTagOnce,
  writeAndVerifyNtag213Url,
} from '@/lib/nfc/web-nfc';
import {
  buildVeloxCardUrl,
  getUtf8ByteLength,
  NTAG213_MAX_URL_BYTES,
  ntag213SlugSchema,
} from '@/lib/validators/velox';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import type { VendorProfile } from '@/types/velox';

type EncodePhase = 'idle' | 'writing' | 'verifying' | 'binding' | 'success' | 'error';

export default function AdminEncodePage() {
  const supabase = useMemo(() => createOptionalClient(), []);
  const abortRef = useRef<AbortController | null>(null);

  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);
  const [profiles, setProfiles] = useState<VendorProfile[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(Boolean(supabase));
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [slugInput, setSlugInput] = useState<string>('shree-demo');
  const [phase, setPhase] = useState<EncodePhase>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastBoundUid, setLastBoundUid] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<{ cardUid: string; records: string[] } | null>(null);

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
  }, []);

  const loadProfiles = async () => {
    if (!supabase) {
      setLoadingProfiles(false);
      return;
    }
    setLoadingProfiles(true);
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, slug, full_name, business_name, job_title, bio, avatar_url, phone, whatsapp_number, email, website_url, linkedin_handle, instagram_handle, location, card_uid, tap_mode, direct_redirect_url, upi_id, catalog_pdf_url'
      )
      .order('full_name', { ascending: true });

    if (error) {
      setStatusMessage(`Failed to load vendor profiles: ${error.message}`);
      setPhase('error');
    } else if (data) {
      const typed = data as VendorProfile[];
      setProfiles(typed);
      if (typed.length > 0 && !selectedProfileId) {
        setSelectedProfileId(typed[0].id);
        setSlugInput(typed[0].slug);
        setLastBoundUid(typed[0].card_uid);
      }
    }
    setLoadingProfiles(false);
  };

  useEffect(() => {
    loadProfiles();
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const targetUrl = buildVeloxCardUrl(normalizedSlug);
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

      if (!supabase) {
        throw new Error('Supabase .env.local not configured. Cannot bind card_uid to profile.');
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          card_uid: cardUid,
          slug: normalizedSlug,
        })
        .eq('id', selectedProfile.id);

      if (updateError) {
        throw new Error(`Card written (${cardUid}), but Supabase binding failed: ${updateError.message}`);
      }

      setProfiles((prev) =>
        prev.map((item) =>
          item.id === selectedProfile.id
            ? { ...item, card_uid: cardUid, slug: normalizedSlug }
            : item
        )
      );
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
              Write 45-byte compact URLs, read back hardware <code className="text-emerald-300">card_uid</code>, and export print-ready QR codes.
            </p>
          </div>

          <button
            type="button"
            onClick={loadProfiles}
            disabled={loadingProfiles}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingProfiles ? 'animate-spin' : ''}`} />
            Refresh Vendors
          </button>
        </header>

        {!supabase && (
          <div className="mb-6 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-4 text-xs text-cyan-200">
            <strong className="text-cyan-300">Offline / Setup Mode:</strong> Supabase credentials are not configured in <code className="text-white">.env.local</code> yet. You can still validate the 45-byte NTAG213 slug budget and export 1200px PNG / SVG backup QR codes; add Supabase env vars to load and bind vendor profiles.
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
                Open this page over HTTPS on <strong>Android Chrome</strong> or <strong>Samsung Internet</strong> (e.g., Samsung Galaxy A35 5G) to write physical NTAG213/NTAG215 chips. You can still validate the 45-byte slug budget and export backup SVG/PNG QR codes here.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Vendor + Byte Budget + NFC Actions */}
          <section className="space-y-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-6 shadow-xl lg:col-span-7">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                1. Select Vendor Profile
              </label>
              <select
                value={selectedProfileId}
                onChange={(e) => handleSelectProfile(e.target.value)}
                disabled={loadingProfiles}
                className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-500"
              >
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

              <div className="mt-2 flex items-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 focus-within:border-emerald-500">
                <span className="border-r border-zinc-800 bg-zinc-900/90 px-3 py-3 font-mono text-xs text-zinc-400">
                  https://veloxconnect.app/c/
                </span>
                <input
                  type="text"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value.toLowerCase())}
                  placeholder="shree-traders"
                  className="w-full bg-transparent px-3 py-3 font-mono text-sm text-white outline-none"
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
                <Nfc className="h-4 w-4" />
                Write &amp; Verify NTAG213 Card
              </button>

              <button
                type="button"
                onClick={handleScanInspect}
                disabled={!nfcSupported || phase === 'writing' || phase === 'verifying' || phase === 'binding'}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ScanLine className="h-4 w-4" />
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
                High error-correction (Level H) QR code matching the exact 45-byte NTAG213 link for non-NFC or fallback scans.
              </p>

              <div className="mt-6 flex justify-center">
                {slugValidation.success ? (
                  <QrCodePanel
                    value={targetUrl}
                    filenamePrefix={`velox-card-${normalizedSlug}`}
                    size={220}
                    caption={targetUrl}
                  />
                ) : (
                  <div className="flex h-56 w-56 items-center justify-center rounded-2xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500">
                    Enter a valid slug within the 45-byte NTAG213 budget to render the backup QR.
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
