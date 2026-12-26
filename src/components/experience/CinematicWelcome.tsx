'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import { SignatureAnimation } from '@/components/experience/SignatureAnimation';
import { playSignatureSound, type SignatureSoundId } from '@/lib/experience/signature-sounds';

interface Props {
  slug: string;
  ownerName: string;
  businessName?: string | null;
  welcomeMessage?: string | null;
  soundId: SignatureSoundId;
  anniversary: { active: boolean; years: number };
  signatureText?: string | null;
  signatureStyle?: 'script' | 'crest' | 'monogram';
}

export function CinematicWelcome({
  slug,
  ownerName,
  businessName,
  welcomeMessage,
  soundId,
  anniversary,
  signatureText,
  signatureStyle = 'script',
}: Props) {
  const [open, setOpen] = useState(false);
  const [visits, setVisits] = useState(1);
  const [visitorName, setVisitorName] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    try {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const key = `vlx_visit_${slug}`;
      const prevCount = Number(window.localStorage.getItem(key) || '0') || 0;
      const next = prevCount + 1;
      window.localStorage.setItem(key, String(next));
      setVisits(next);

      const seenSession = window.sessionStorage.getItem(`vlx_welcomed_${slug}`);
      const params = new URLSearchParams(window.location.search);
      const to = params.get('to');
      if (to) setVisitorName(to.slice(0, 40));

      const savedMute = window.localStorage.getItem('vlx_sound_muted') === '1';
      setMuted(savedMute);

      if (!seenSession && !reduced) {
        setOpen(true);
        window.sessionStorage.setItem(`vlx_welcomed_${slug}`, '1');
      }
    } catch {
      // Storage blocked — skip overlay gracefully
    }
  }, [slug]);

  const enter = () => {
    if (!muted && soundId !== 'none') {
      playSignatureSound(anniversary.active ? 'anniversary_fanfare' : soundId);
    }
    setOpen(false);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try {
      window.localStorage.setItem('vlx_sound_muted', next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  return (
    <>
      {soundId !== 'none' ? (
        <button
          type="button"
          onClick={() => {
            if (!muted) playSignatureSound(soundId);
            toggleMute();
          }}
          aria-label={muted ? 'Unmute signature sound' : 'Mute signature sound'}
          className="fixed right-3 top-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-zinc-950/85 px-3 py-1.5 text-[11px] font-semibold text-amber-200 backdrop-blur-md hover:border-amber-300 sm:right-5 sm:top-5"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
        </button>
      ) : null}

      {visits > 1 && !open ? (
        <div className="mb-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-semibold text-amber-200">
          Welcome back{visitorName ? `, ${visitorName}` : ''} · Visit #{visits}
        </div>
      ) : null}

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.45 } }}
            role="dialog"
            aria-modal="true"
            aria-label={`Welcome to ${ownerName}'s card`}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-black via-zinc-950 to-black p-6 text-center"
          >
            {anniversary.active ? (
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                {Array.from({ length: 18 }).map((_, i) => (
                  <motion.span
                    key={i}
                    initial={{ y: -30, opacity: 0 }}
                    animate={{ y: '105vh', opacity: [0, 1, 0.8, 0], rotate: 360 }}
                    transition={{ duration: 3.4 + (i % 4) * 0.6, repeat: Infinity, delay: i * 0.16 }}
                    style={{ left: `${(i * 19) % 100}%` }}
                    className="absolute top-0 h-2 w-2 rounded-sm bg-gradient-to-br from-amber-200 to-yellow-600"
                  />
                ))}
              </div>
            ) : null}

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="relative max-w-md space-y-4"
            >
              <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300">
                <Sparkles className="h-3 w-3" />
                {anniversary.active
                  ? `Celebrating ${anniversary.years > 0 ? `${anniversary.years} Years` : 'Our Anniversary'}`
                  : visits > 1
                    ? `Welcome Back · Visit #${visits}`
                    : 'Private Digital Card'}
              </p>

              <h2 className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-3xl font-extrabold text-transparent sm:text-4xl">
                {visitorName ? `Welcome, ${visitorName}` : businessName || ownerName}
              </h2>

              <p className="text-sm text-zinc-300">
                {welcomeMessage?.trim() ||
                  `You are entering ${ownerName}'s interactive Velox Connect experience.`}
              </p>

              <div className="pt-1">
                <SignatureAnimation text={signatureText || ownerName} style={signatureStyle} />
              </div>

              <div className="pt-3">
                <button
                  type="button"
                  onClick={enter}
                  className="rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-8 py-3 text-xs font-extrabold uppercase tracking-[0.18em] text-zinc-950 shadow-[0_0_32px_rgba(245,158,11,0.35)] transition hover:scale-105"
                >
                  Enter Card Experience
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
