'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Instagram,
  Layers,
  Link2,
  Linkedin,
  Loader2,
  MessageCircle,
  QrCode,
} from 'lucide-react';
import { updateTapModeAction } from '@/app/dashboard/actions';
import { CardLinkIcon } from '@/components/profile/CardLinks';
import { displayLinkAddress } from '@/lib/card-links';
import { buildVeloxCardUrl, computeDirectRedirectUrl, linkTapTargets, tapModeSchema } from '@/lib/validators/velox';
import type { TapMode, VendorProfile } from '@/types/velox';

interface TapModeSwitcherProps {
  profile: VendorProfile;
  clientId?: string;
  onModeUpdated?: (tapMode: TapMode, directRedirectUrl: string | null) => void;
}

const MODE_OPTIONS: Array<{
  id: TapMode;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'hub', label: 'Hub Mode', shortDesc: 'Full profile, catalog & reverse drop', icon: Layers },
  { id: 'linkedin', label: 'Direct LinkedIn', shortDesc: 'Opens LinkedIn profile', icon: Linkedin },
  { id: 'whatsapp', label: 'Direct WhatsApp', shortDesc: 'Opens WhatsApp chat', icon: MessageCircle },
  { id: 'instagram', label: 'Direct Instagram', shortDesc: 'Opens Instagram profile', icon: Instagram },
  { id: 'upi', label: 'Direct UPI Pay', shortDesc: 'Launches UPI payment intent', icon: QrCode },
  { id: 'link', label: 'Direct link', shortDesc: 'Opens one link you choose', icon: Link2 },
];

export function TapModeSwitcher({ profile, onModeUpdated, clientId }: TapModeSwitcherProps) {
  const [activeMode, setActiveMode] = useState<TapMode>(profile.tap_mode || 'hub');
  const [activeRedirectUrl, setActiveRedirectUrl] = useState<string | null>(
    profile.direct_redirect_url
  );
  const [savingMode, setSavingMode] = useState<TapMode | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  // Direct link mode first asks which of the card's links a tap should open.
  const [pickingLink, setPickingLink] = useState(false);
  const linkTargets = linkTapTargets(profile);
  const activeLink = activeMode === 'link' ? linkTargets.find((target) => target.url === activeRedirectUrl) : undefined;

  const handleSwitchMode = async (nextMode: TapMode, linkTarget?: string) => {
    const parsed = tapModeSchema.safeParse(nextMode);
    if (!parsed.success || savingMode) return;
    if (nextMode === 'link' && linkTarget === undefined) {
      if (linkTargets.length === 0) {
        setFeedback({ type: 'error', text: computeDirectRedirectUrl('link', profile).missingReason ?? '' });
        return;
      }
      setFeedback(null);
      setPickingLink(true);
      return;
    }
    if (nextMode === activeMode && (nextMode !== 'link' || linkTarget === activeRedirectUrl)) {
      setPickingLink(false);
      return;
    }

    const { url, missingReason } = computeDirectRedirectUrl(nextMode, profile, linkTarget);
    if (missingReason) {
      setFeedback({ type: 'error', text: missingReason });
      return;
    }

    const prevMode = activeMode;
    const prevRedirect = activeRedirectUrl;

    // Optimistic update
    setActiveMode(nextMode);
    setActiveRedirectUrl(url);
    setSavingMode(nextMode);
    setFeedback(null);

    let errorText: string | null = null;
    try {
      const result = await updateTapModeAction(nextMode, linkTarget ?? null, clientId);
      if (!result.ok) errorText = result.error;
      else setActiveRedirectUrl(result.data.directRedirectUrl);
    } catch {
      errorText = 'Could not reach the server. Please try again.';
    }

    setSavingMode(null);

    if (errorText) {
      // Rollback on failure
      setActiveMode(prevMode);
      setActiveRedirectUrl(prevRedirect);
      setFeedback({ type: 'error', text: errorText });
      return;
    }

    setPickingLink(false);
    onModeUpdated?.(nextMode, url);
    const chosenLink = nextMode === 'link' ? linkTargets.find((target) => target.url === url) : undefined;
    setFeedback({
      type: 'success',
      text:
        nextMode === 'hub'
          ? 'Card switched to Hub Mode. Physical NFC tap opens your full Velox profile.'
          : chosenLink
            ? `Taps now open “${chosenLink.label}” directly. Your card does not need rewriting.`
            : `Live card behavior updated to ${MODE_OPTIONS.find((m) => m.id === nextMode)?.label} without re-encoding chip.`,
    });
  };

  return (
    <div className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-white">Instant Tap-Mode Switcher</h2>
          <p className="text-xs text-zinc-400">
            Re-route physical PVC card taps in real time without touching the NTAG chip.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 font-mono text-xs text-zinc-300">
          /c/{profile.slug}
        </span>
      </div>

      {/* Segmented Control */}
      <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-1.5 sm:grid-cols-3">
        {MODE_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = activeMode === option.id;
          const isSaving = savingMode === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => handleSwitchMode(option.id)}
              disabled={Boolean(savingMode)}
              className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                isSelected ? 'text-zinc-950' : 'text-zinc-300 hover:bg-zinc-900/80 hover:text-white'
              }`}
            >
              {isSelected && (
                <motion.div
                  layoutId="velox-tap-mode-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-emerald-400 shadow-md shadow-emerald-500/20"
                />
              )}
              <span className="relative z-10 flex items-center gap-2">
                {isSaving ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <Icon className="h-4 w-4 shrink-0" />
                )}
                <span className="text-xs font-bold leading-tight">{option.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {pickingLink && (
        <div className="mt-3 rounded-2xl border border-emerald-500/30 bg-zinc-950/80 p-3" data-testid="direct-link-picker">
          <p className="text-xs font-semibold text-zinc-200">Which link should a tap open?</p>
          <p className="mt-0.5 text-[11px] text-zinc-500">Your website and the links on your card. Add more in “Links on your card” above.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {linkTargets.map((target) => {
              const isCurrent = activeMode === 'link' && target.url === activeRedirectUrl;
              return (
                <button
                  key={target.url}
                  type="button"
                  disabled={Boolean(savingMode)}
                  onClick={() => handleSwitchMode('link', target.url)}
                  className={`flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-60 ${
                    isCurrent ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-zinc-800 bg-zinc-900 hover:border-emerald-500/40'
                  }`}
                >
                  <CardLinkIcon url={target.url} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-bold text-white">{target.label}</span>
                    <span className="block truncate text-[11px] text-zinc-500">{displayLinkAddress(target.url)}</span>
                  </span>
                  {isCurrent ? <Check className="h-4 w-4 shrink-0 text-emerald-400" /> : null}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setPickingLink(false)}
            className="mt-3 text-xs font-semibold text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Active Target Preview */}
      <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span className="font-semibold text-zinc-400">Active Tap Destination: </span>
          <span className="break-all font-mono text-emerald-300">
            {activeMode === 'hub'
              ? `${buildVeloxCardUrl(profile.slug)} (Full Hub)`
              : activeLink
                ? `${activeLink.label} — ${activeRedirectUrl}`
                : activeRedirectUrl || 'Pending configuration'}
          </span>
          {activeMode === 'link' && !pickingLink ? (
            <button
              type="button"
              onClick={() => setPickingLink(true)}
              className="ml-2 font-semibold text-zinc-300 underline-offset-2 hover:text-white hover:underline"
            >
              Change link
            </button>
          ) : null}
        </div>
        {activeRedirectUrl && activeMode !== 'hub' && (
          <a
            href={activeRedirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-zinc-300 hover:text-white"
          >
            Test Link <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {feedback && (
        <div
          className={`mt-3 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            feedback.type === 'error'
              ? 'border-red-500/40 bg-red-500/10 text-red-200'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
          ) : (
            <Check className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
