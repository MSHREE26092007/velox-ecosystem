'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Instagram,
  Layers,
  Linkedin,
  Loader2,
  MessageCircle,
  QrCode,
} from 'lucide-react';
import { updateTapModeAction } from '@/app/dashboard/actions';
import { buildVeloxCardUrl, computeDirectRedirectUrl, tapModeSchema } from '@/lib/validators/velox';
import type { TapMode, VendorProfile } from '@/types/velox';

interface TapModeSwitcherProps {
  profile: VendorProfile;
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
];

export function TapModeSwitcher({ profile, onModeUpdated }: TapModeSwitcherProps) {
  const [activeMode, setActiveMode] = useState<TapMode>(profile.tap_mode || 'hub');
  const [activeRedirectUrl, setActiveRedirectUrl] = useState<string | null>(
    profile.direct_redirect_url
  );
  const [savingMode, setSavingMode] = useState<TapMode | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const handleSwitchMode = async (nextMode: TapMode) => {
    const parsed = tapModeSchema.safeParse(nextMode);
    if (!parsed.success || nextMode === activeMode || savingMode) return;

    const { url, missingReason } = computeDirectRedirectUrl(nextMode, profile);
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
      const result = await updateTapModeAction(nextMode);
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

    onModeUpdated?.(nextMode, url);
    setFeedback({
      type: 'success',
      text:
        nextMode === 'hub'
          ? 'Card switched to Hub Mode. Physical NFC tap opens your full Velox profile.'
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
      <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/90 p-1.5 sm:grid-cols-5">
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

      {/* Active Target Preview */}
      <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-zinc-800/80 bg-zinc-950/60 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span className="font-semibold text-zinc-400">Active Tap Destination: </span>
          <span className="break-all font-mono text-emerald-300">
            {activeMode === 'hub'
              ? `${buildVeloxCardUrl(profile.slug)} (Full Hub)`
              : activeRedirectUrl || 'Pending configuration'}
          </span>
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
