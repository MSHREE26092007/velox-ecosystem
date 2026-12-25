'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Cpu,
  Nfc,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  bindCardAction,
  checkCardWriteAction,
  listEncoderCardsAction,
  lookupScannedTagAction,
  type ScannedTagOwner,
} from '@/app/admin/encode/actions';
import type { EncoderCard } from '@/lib/platform/encoder';
import {
  isWebNfcSupported,
  scanNfcTagOnce,
  writeAndVerifyNtag213Url,
} from '@/lib/nfc/web-nfc';
import {
  buildNfcCardUrl,
  buildQrCardUrl,
  formatCardCode,
  getUtf8ByteLength,
  NTAG213_MAX_URL_BYTES,
  ntag213SlugSchema,
  VELOX_CARD_BASE_URL,
} from '@/lib/validators/velox';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { BackButton } from '@/components/site/BackButton';
import Link from 'next/link';

type EncodePhase = 'idle' | 'writing' | 'verifying' | 'binding' | 'success' | 'error';

interface CardEncoderProps {
  initialCards: EncoderCard[];
  initialId: string | null;
  /** The signed-in user's own active card, if they have one. */
  ownCardId: string | null;
  /** Number of customer submissions waiting for founder approval. */
  pendingCount?: number;
}

export function CardEncoder({ initialCards, initialId, ownCardId, pendingCount = 0 }: CardEncoderProps) {
  const firstCard = initialCards.find((card) => card.id === initialId);
  const abortRef = useRef<AbortController | null>(null);

  const [nfcSupported, setNfcSupported] = useState<boolean | null>(null);
  const [profiles, setProfiles] = useState<EncoderCard[]>(initialCards);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState<string>(firstCard?.id ?? '');
  const [slugInput, setSlugInput] = useState<string>(firstCard?.slug ?? '');
  const [phase, setPhase] = useState<EncodePhase>('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastBoundUid, setLastBoundUid] = useState<string | null>(firstCard?.card_uid ?? null);
  const [scanResult, setScanResult] = useState<{ cardUid: string; records: string[] } | null>(null);
  const [tagOwner, setTagOwner] = useState<ScannedTagOwner | null>(null);
  const [lookingUpTag, setLookingUpTag] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setNfcSupported(isWebNfcSupported());
  }, []);

  const loadProfiles = async () => {
    setLoadingProfiles(true);
    try {
      const result = await listEncoderCardsAction();
      if (!result.ok) {
        setStatusMessage(`Failed to load cards: ${result.error}`);
        setPhase('error');
      } else {
        setProfiles(result.data);
        const current = result.data.find((card) => card.id === selectedProfileId);
        if (current) {
          setSelectedProfileId(current.id);
          setLastBoundUid(current.card_uid);
          setSlugInput(current.slug);
        } else {
          handleSelectProfile('');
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
    setSlugInput(found?.slug ?? '');
    setLastBoundUid(found?.card_uid ?? null);
    setPhase('idle');
    setStatusMessage('');
  };

  const busy = phase === 'writing' || phase === 'verifying' || phase === 'binding';
  const normalizedSlug = slugInput.trim().toLowerCase();
  // The chip gets the link marked as an NFC tap; the printed QR code gets the one marked as a scan.
  const targetUrl = buildNfcCardUrl(normalizedSlug);
  const qrUrl = buildQrCardUrl(normalizedSlug);
  const urlByteLength = getUtf8ByteLength(targetUrl);
  const slugValidation = ntag213SlugSchema.safeParse(normalizedSlug);
  const canShare = slugValidation.success && normalizedSlug === selectedProfile?.slug;
  const byteRatio = Math.min(100, Math.round((urlByteLength / NTAG213_MAX_URL_BYTES) * 100));

  const handleWriteAndBind = async () => {
    if (!selectedProfile) {
      setPhase('error');
      setStatusMessage('Choose whose card to write first.');
      return;
    }

    // An owner writing someone else's card confirms it, so their own chip is never linked to another member by mistake.
    if (
      selectedProfile.id !== ownCardId &&
      !window.confirm(`Write ${selectedProfile.full_name}'s card link to this chip? The chip will be linked to ${selectedProfile.full_name}'s card.`)
    ) {
      return;
    }

    if (normalizedSlug !== selectedProfile.slug &&
        !window.confirm(`Change this card address from /c/${selectedProfile.slug} to /c/${normalizedSlug}? Existing links and QR codes using the old address will stop working.`)) {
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
      setStatusMessage('Hold your NFC card against the phone to check the chip and your profile before writing.');
      const tag = await scanNfcTagOnce({ signal: controller.signal });
      const check = await checkCardWriteAction({ tenantId: selectedProfile.id, cardUid: tag.cardUid, slug: normalizedSlug });
      if (controller.signal.aborted) return;
      if (!check.ok) throw new Error(check.error);
      if (tag.records.some((record) => /^https?:\/\/[^/]+\/t\//i.test(record))) {
        throw new Error('This card already has an activation link. Assign its code from the client page.');
      }
      const overwrite = tag.records.length > 0;
      if (overwrite && !window.confirm('This card already contains data. Replace it with ' + targetUrl + '?')) {
        handleCancelNfc();
        return;
      }
      setStatusMessage(`Ready to write ${targetUrl}. Keep the same card against the phone or tap it again.`);
      const { cardUid, verifiedUrl } = await writeAndVerifyNtag213Url(targetUrl, {
        signal: controller.signal,
        overwrite,
        onPhase: (next) => {
          if (next === 'verifying') {
            setPhase('verifying');
            setStatusMessage('Written. Hold the same card steady or lift and tap it again to verify the link.');
          }
        },
      });

      if (tag.cardUid !== cardUid) throw new Error('A different card was read back. No chip was linked. Check both cards.');
      setPhase('binding');
      setStatusMessage(`Verified ${verifiedUrl}. Binding UID ${cardUid} to ${selectedProfile.full_name}...`);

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
      if (controller.signal.aborted) return;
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
      setTagOwner(null);
      setStatusMessage('Hold any NFC card against phone back to read UID, NDEF payload & owner...');
      const result = await scanNfcTagOnce({ signal: controller.signal });
      setScanResult(result);
      setLookingUpTag(true);
      try {
        const lookup = await lookupScannedTagAction({ cardUid: result.cardUid, records: result.records });
        if (lookup.ok) {
          setTagOwner(lookup.data);
          if (lookup.data.member) {
            setStatusMessage(
              `Matched ${lookup.data.member.full_name} (/c/${lookup.data.member.slug}) via ${lookup.data.matchedBy?.replace('_', ' ')}.`
            );
          } else if (lookup.data.cardCode) {
            setStatusMessage(
              `Pre-written card ${formatCardCode(lookup.data.cardCode)} — not assigned to any client yet.`
            );
          } else {
            setStatusMessage(`Read UID ${result.cardUid} (${result.records.length} NDEF record(s)). No matching client found — ready to write.`);
          }
        } else {
          setStatusMessage(`Read UID ${result.cardUid} (${result.records.length} NDEF record(s)). Lookup failed: ${lookup.error}`);
        }
      } finally {
        setLookingUpTag(false);
      }
      setPhase('idle');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setLookingUpTag(false);
      setPhase('error');
      setStatusMessage(err instanceof Error ? err.message : 'Unable to scan NFC tag.');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copy this card link:', targetUrl);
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
        <BackButton href="/dashboard" className="mb-4" />
        <header className="mb-8 flex flex-col gap-3 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Cpu className="h-3.5 w-3.5" />
              SHREE GROUPS • NTAG213 / 215 / 216 Provisioning Station
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Admin NFC Read &amp; Write Studio
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Founder-only tool. Read any card to identify its owner, or write &amp; verify approved client cards. Verify on a second phone before delivery.
            </p>
          </div>

          <button
            type="button"
            onClick={loadProfiles}
            disabled={loadingProfiles || busy}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingProfiles ? 'animate-spin' : ''}`} />
            Refresh members
          </button>
        </header>

        {pendingCount > 0 ? (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
            <p>
              <strong>{pendingCount}</strong> customer {pendingCount === 1 ? 'submission is' : 'submissions are'} waiting for your approval before NFC writing.
            </p>
            <Link
              href="/owner/clients?view=pending"
              className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300"
            >
              Review pending
            </Link>
          </div>
        ) : null}

        {nfcSupported === false && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200" data-testid="iphone-write-help">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-amber-300">This browser cannot write NFC cards</p>
              <p className="mt-1 text-xs text-amber-200/80">
                Writing from this page works in <strong>Chrome</strong> or <strong>Samsung Internet</strong> on an Android phone.
              </p>
              <p className="mt-3 text-xs font-semibold text-amber-200">On an iPhone (XS or newer):</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-xs text-amber-200/80">
                <li>Install the free <strong>NFC Tools</strong> app from the App Store.</li>
                <li>Copy the card link below.</li>
                <li>In NFC Tools, open <strong>Write</strong> → <strong>Add a record</strong> → <strong>URL / URI</strong>, and paste the link.</li>
                <li>Tap <strong>Write</strong> and hold the card near the top of the iPhone until it says done.</li>
              </ol>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 break-all rounded-lg border border-amber-500/30 bg-zinc-950/60 px-3 py-2 text-[11px] text-amber-100">
                  {targetUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  disabled={!canShare}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? 'Copied' : 'Copy card link'}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-amber-200/70">
                The chip number is not saved this way. Record the handover date under Manage card to restrict profile updates.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Vendor + Byte Budget + NFC Actions */}
          <section className="space-y-6 rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-6 shadow-xl lg:col-span-7">
            {!ownCardId && !initialId ? (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100" data-testid="no-own-card">
                <p className="font-semibold text-amber-300">You don’t have your own Velox card yet</p>
                <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
                  To write your own NFC card, make your card first: your name, business and card address. Then come back here
                  and it will be chosen for you. Writing a member’s card is still possible below, by choosing it.
                </p>
                <Link
                  href="/onboarding"
                  className="mt-3 inline-flex h-10 items-center rounded-xl bg-amber-400 px-4 text-sm font-bold text-zinc-950 hover:bg-amber-300"
                >
                  Make my card
                </Link>
              </div>
            ) : null}
            <div>
              <label htmlFor="card-owner" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                1. Select member
              </label>
              <select
                id="card-owner"
                value={selectedProfileId}
                onChange={(e) => handleSelectProfile(e.target.value)}
                disabled={loadingProfiles || busy}
                className="mt-2 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-500 disabled:opacity-90"
              >
                {profiles.length === 0 ? <option value="">No cards available</option> : null}
                {profiles.length > 0 ? <option value="">Choose whose card to write…</option> : null}
                {profiles.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.full_name} {vendor.business_name ? `(${vendor.business_name})` : ''} — /{vendor.slug}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="card-address" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  2. Card address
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
                  id="card-address"
                  type="text"
                  value={slugInput}
                  disabled={busy || loadingProfiles}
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
                      Fits NTAG213 (144 bytes), NTAG215 (504 bytes) and NTAG216 (888 bytes) cards, with room to spare.
                    </span>
                  ) : !slugInput.trim() ? (
                    // Nothing chosen or typed yet: a hint, not an error.
                    <span className="text-zinc-500">Choose whose card to write above, and its address appears here.</span>
                  ) : (
                    <span className="text-red-400">{slugValidation.error.issues[0]?.message}</span>
                  )}
                </p>
              </div>
            </div>

            {selectedProfile && (
              <p className="text-xs text-zinc-400">
                <a href={`/c/${selectedProfile.slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-300 underline">
                  Test the current card page
                </a>{' '}
                before writing. For a pre-written card,{' '}
                <Link prefetch={false} href={`/owner/clients/${selectedProfile.id}`} className="font-semibold text-emerald-300 underline">assign its code instead</Link>.
              </p>
            )}

            {selectedProfile && normalizedSlug !== selectedProfile.slug && (
              <p className="text-xs text-amber-200">
                This address is not saved. Use your current address for manual writing and QR codes.
              </p>
            )}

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
                disabled={!nfcSupported || !slugValidation.success || !selectedProfile || busy || loadingProfiles}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3.5 text-sm font-bold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Nfc className="h-4 w-4 shrink-0" />
                Write &amp; Verify Card
              </button>

              <button
                type="button"
                onClick={handleScanInspect}
                disabled={!nfcSupported || busy || loadingProfiles}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 px-4 py-3.5 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ScanLine className="h-4 w-4 shrink-0" />
                Read NFC Tag
              </button>

              {(phase === 'writing' || phase === 'verifying') && (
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
                  role="status"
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
                  <p className="min-w-0 break-words leading-relaxed">{statusMessage}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {scanResult && (
              <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-4 text-xs">
                <div>
                  <p className="font-semibold text-zinc-300">Last Inspected NFC Tag</p>
                  <p className="mt-1 font-mono text-emerald-300">UID: {scanResult.cardUid}</p>
                  <p className="mt-1 break-all font-mono text-zinc-400">
                    Records: {scanResult.records.length ? scanResult.records.join(' | ') : '(blank / unformatted)'}
                  </p>
                </div>

                {lookingUpTag ? (
                  <p className="text-zinc-400">Looking up card owner…</p>
                ) : tagOwner?.member ? (
                  <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                    <p className="font-bold text-emerald-200">
                      Owner: {tagOwner.member.full_name}
                      {tagOwner.member.business_name ? ` (${tagOwner.member.business_name})` : ''}
                    </p>
                    <p className="text-zinc-300">
                      {tagOwner.member.owner_email} · /c/{tagOwner.member.slug} · Status: {tagOwner.member.provisioning_state.replace(/_/g, ' ')}
                    </p>
                    {tagOwner.cardCode ? (
                      <p className="font-mono text-emerald-300">
                        Pre-written code: {formatCardCode(tagOwner.cardCode)}{tagOwner.cardCodeDisabled ? ' (switched off)' : ''}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        href={`/owner/clients/${tagOwner.member.id}`}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950 hover:bg-emerald-400"
                      >
                        Manage client card
                      </Link>
                      <a
                        href={`/c/${tagOwner.member.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800"
                      >
                        Open card page
                      </a>
                      {profiles.some((p) => p.id === tagOwner.member?.id) ? (
                        <button
                          type="button"
                          onClick={() => handleSelectProfile(tagOwner.member!.id)}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-semibold text-zinc-200 hover:bg-zinc-800"
                        >
                          Load in writer
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : tagOwner?.cardCode ? (
                  <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sky-100">
                    <p className="font-bold text-sky-200">
                      Pre-written card {formatCardCode(tagOwner.cardCode)}{tagOwner.cardCodeDisabled ? ' (switched off)' : ''}
                    </p>
                    <p className="mt-0.5 text-sky-100/80">Not assigned to any client yet. Open Card clients to assign it.</p>
                  </div>
                ) : tagOwner ? (
                  <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-zinc-300">
                    No client linked to this chip yet. Choose an approved client above to write this card.
                  </div>
                ) : null}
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
                {canShare ? (
                  <QrCodePanel
                    value={qrUrl}
                    filenamePrefix={`velox-card-${normalizedSlug}`}
                    size={220}
                    caption={qrUrl}
                  />
                ) : (
                  <div className="flex h-56 w-56 items-center justify-center rounded-2xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500">
                    {!slugInput.trim() ? 'Choose whose card to write above to see its backup QR.' :
                      slugValidation.success ? 'Use the saved address to generate a working QR code.' : 'Enter a valid card address to render the backup QR.'}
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
