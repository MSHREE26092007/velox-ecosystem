'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Nfc, Package, Phone, Sparkles, UserPlus, Volume2, VolumeX, Wallet } from 'lucide-react';
import { SignatureAnimation } from '@/components/experience/SignatureAnimation';
import { WhatsAppLogo } from '@/components/profile/CardLinks';
import { playSignatureSound, type SignatureSoundId } from '@/lib/experience/signature-sounds';
import { welcomeShortcuts, welcomeWords, type WelcomeShortcut, type WelcomeShortcutId } from '@/lib/experience/welcome';
import type { VendorProfile } from '@/types/velox';

interface Props {
  slug: string;
  ownerName: string;
  jobTitle?: string | null;
  businessName?: string | null;
  avatarUrl?: string | null;
  theme?: VendorProfile['card_theme'];
  phone?: string | null;
  whatsappDigits?: string | null;
  hasUpi?: boolean;
  hasCatalog?: boolean;
  welcomeMessage?: string | null;
  soundId: SignatureSoundId;
  anniversary: { active: boolean; years: number };
  signatureText?: string | null;
  signatureStyle?: 'script' | 'crest' | 'monogram';
}

// The screen wears the card's own theme. Colours are set here rather than with the shared text and
// background classes, which the site's light mode repaints.
const LOOKS: Record<string, { background: string; glow: string; text: string; soft: string; glass: string; edge: string; button: string; buttonText: string }> = {
  emerald: { background: 'linear-gradient(165deg,#12a87b 0%,#0b6f63 45%,#0d3f4f 100%)', glow: '#6ee7b7', text: '#ffffff', soft: '#d7fbec', glass: 'rgba(255,255,255,.16)', edge: 'rgba(255,255,255,.34)', button: '#ffffff', buttonText: '#065f46' },
  gold: { background: 'linear-gradient(165deg,#c98a1b 0%,#94561a 48%,#4d2a17 100%)', glow: '#fde68a', text: '#ffffff', soft: '#fff3d6', glass: 'rgba(255,255,255,.17)', edge: 'rgba(255,255,255,.36)', button: '#fff7e0', buttonText: '#713f12' },
  ocean: { background: 'linear-gradient(165deg,#2187c9 0%,#2558ad 48%,#23306f 100%)', glow: '#7dd3fc', text: '#ffffff', soft: '#dcefff', glass: 'rgba(255,255,255,.16)', edge: 'rgba(255,255,255,.34)', button: '#ffffff', buttonText: '#1e3a8a' },
  obsidian: { background: 'linear-gradient(165deg,#64748b 0%,#3f4a5c 48%,#252d3b 100%)', glow: '#cbd5e1', text: '#ffffff', soft: '#e6ebf2', glass: 'rgba(255,255,255,.14)', edge: 'rgba(255,255,255,.3)', button: '#ffffff', buttonText: '#1f2937' },
  light: { background: 'linear-gradient(165deg,#a7f3d0 0%,#d5f5f0 48%,#ffffff 100%)', glow: '#34d399', text: '#0f2f28', soft: '#2f544b', glass: 'rgba(255,255,255,.66)', edge: 'rgba(6,95,70,.24)', button: '#047857', buttonText: '#ffffff' },
};

function ShortcutIcon({ id }: { id: WelcomeShortcutId }) {
  if (id === 'whatsapp') return <WhatsAppLogo className="h-6 w-6" />;
  if (id === 'call') return <Phone className="h-6 w-6" />;
  if (id === 'pay') return <Wallet className="h-6 w-6" />;
  if (id === 'catalog') return <Package className="h-6 w-6" />;
  return <UserPlus className="h-6 w-6" />;
}

export function CinematicWelcome({
  slug,
  ownerName,
  jobTitle,
  businessName,
  avatarUrl,
  theme = 'emerald',
  phone,
  whatsappDigits,
  hasUpi = false,
  hasCatalog = false,
  welcomeMessage,
  soundId,
  anniversary,
  signatureText,
  signatureStyle = 'script',
}: Props) {
  const [open, setOpen] = useState(false);
  const [returning, setReturning] = useState(false);
  const [visitorName, setVisitorName] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const key = `vlx_visit_${slug}`;
      const before = Number(window.localStorage.getItem(key) || '0') || 0;
      window.localStorage.setItem(key, String(before + 1));
      setReturning(before > 0);

      const to = new URLSearchParams(window.location.search).get('to')?.trim();
      if (to) setVisitorName(to.slice(0, 40));
      setMuted(window.localStorage.getItem('vlx_sound_muted') === '1');

      if (!window.sessionStorage.getItem(`vlx_welcomed_${slug}`) && !reduced) {
        setOpen(true);
        window.sessionStorage.setItem(`vlx_welcomed_${slug}`, '1');
      }
    } catch {
      // Storage blocked: go straight to the card.
    }
  }, [slug]);

  // While the welcome is up, the card behind it stays still and the keyboard starts here.
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = before;
    };
  }, [open]);

  const shortcuts = useMemo(
    () => welcomeShortcuts({ slug, ownerName, phone, whatsappDigits, hasUpi, hasCatalog }),
    [slug, ownerName, phone, whatsappDigits, hasUpi, hasCatalog]
  );
  const words = welcomeWords({ ownerName, shortcuts, visitorName, returning, welcomeMessage, anniversary });
  const look = LOOKS[theme ?? 'emerald'] ?? LOOKS.emerald;
  const photo = avatarUrl && !photoFailed ? avatarUrl : null;
  const role = [jobTitle, businessName].filter((part) => part?.trim()).join(' · ');
  const ownSignature = signatureText?.trim() && signatureText.trim() !== ownerName ? signatureText.trim() : null;
  const initials = ownerName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

  const close = useCallback(() => setOpen(false), []);

  const view = () => {
    if (!muted && soundId !== 'none') playSignatureSound(anniversary.active ? 'anniversary_fanfare' : soundId);
    close();
  };

  const followShortcut = (event: MouseEvent, item: WelcomeShortcut) => {
    close();
    if (!item.href.startsWith('#')) return;
    event.preventDefault();
    // The page can scroll again once the welcome has let go of it.
    window.setTimeout(() => {
      document.getElementById(item.href.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') return close();
    if (event.key !== 'Tab') return;
    const items = dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button');
    if (!items?.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    // Turning the sound on plays it once, so people know what they switched on.
    if (!next) playSignatureSound(soundId);
    try {
      window.localStorage.setItem('vlx_sound_muted', next ? '1' : '0');
    } catch {
      // Not remembered this time.
    }
  };

  return (
    <>
      {soundId !== 'none' ? (
        <button
          type="button"
          onClick={toggleSound}
          aria-label={muted ? 'Turn on sound' : 'Turn off sound'}
          className="fixed right-3 top-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-zinc-950/85 px-3 py-1.5 text-[11px] font-semibold text-amber-200 backdrop-blur-md hover:border-amber-300 sm:right-5 sm:top-5"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound'}</span>
        </button>
      ) : null}

      <AnimatePresence>
        {open ? (
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.25 } }}
            exit={{ opacity: 0, transition: { duration: 0.35 } }}
            role="dialog"
            aria-modal="true"
            aria-label={`Welcome to ${ownerName}’s card`}
            data-card-welcome
            tabIndex={-1}
            onKeyDown={onKeyDown}
            className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden outline-none"
            style={{ background: look.background, color: look.text }}
          >
            {/* The owner's photo, softly blurred, colours the whole screen */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-30 blur-3xl" />
              ) : null}
              <div
                className="absolute left-1/2 top-[-8rem] h-[28rem] w-[28rem] -translate-x-1/2 rounded-full opacity-50 blur-3xl"
                style={{ background: look.glow }}
              />
              {anniversary.active
                ? Array.from({ length: 18 }).map((_, i) => (
                    <motion.span
                      key={i}
                      initial={{ y: -30, opacity: 0 }}
                      animate={{ y: '105vh', opacity: [0, 1, 0.8, 0], rotate: 360 }}
                      transition={{ duration: 3.4 + (i % 4) * 0.6, repeat: Infinity, delay: i * 0.16 }}
                      style={{ left: `${(i * 19) % 100}%` }}
                      className="absolute top-0 h-2 w-2 rounded-sm bg-gradient-to-br from-amber-200 to-yellow-500"
                    />
                  ))
                : null}
            </div>

            <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-8 text-center [@media(max-height:640px)]:py-4">
              {/* Photo first, with waves like a tap spreading out from it */}
              <motion.div
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 180, damping: 16 }}
                className="relative h-40 w-40 shrink-0 sm:h-44 sm:w-44 [@media(max-height:640px)]:h-28 [@media(max-height:640px)]:w-28"
              >
                {[0, 1, 2].map((ring) => (
                  <motion.span
                    key={ring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-2"
                    style={{ borderColor: look.glow }}
                    initial={{ scale: 1, opacity: 0 }}
                    animate={{ scale: [1, 1.75], opacity: [0.7, 0] }}
                    transition={{ duration: 2.6, repeat: Infinity, delay: ring * 0.85, ease: 'easeOut' }}
                  />
                ))}
                <div
                  className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-full border-4 text-5xl font-extrabold"
                  style={{ borderColor: '#ffffff', background: look.glass, boxShadow: '0 24px 60px -16px rgba(0,0,0,.45)' }}
                >
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt={ownerName} onError={() => setPhotoFailed(true)} className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden="true">{initials}</span>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 flex h-10 w-10 items-center justify-center rounded-full border-4 sm:bottom-1 sm:right-1"
                  style={{ borderColor: '#ffffff', background: '#059669', color: '#ffffff' }}
                >
                  <Nfc className="h-5 w-5" />
                </span>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12 }}
                className="mt-6 flex w-full max-w-sm flex-col items-center [@media(max-height:640px)]:mt-3"
              >
                <p
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold"
                  style={{ background: look.glass, borderColor: look.edge }}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {words.badge}
                </p>
                <h2 className="mt-3 max-w-full text-balance break-words text-3xl font-extrabold leading-tight sm:text-4xl [@media(max-height:640px)]:mt-2 [@media(max-height:640px)]:text-2xl">{words.title}</h2>
                {role ? <p className="mt-1.5 max-w-full break-words text-sm font-semibold" style={{ color: look.soft }}>{role}</p> : null}
                <p className="mt-3 text-balance text-[15px] leading-relaxed [@media(max-height:640px)]:mt-2 [@media(max-height:640px)]:text-sm" style={{ color: look.soft }}>{words.message}</p>
                {ownSignature ? (
                  <div className="mt-2">
                    <SignatureAnimation text={ownSignature} style={signatureStyle} />
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={view}
                  aria-label={`View ${ownerName}’s card`}
                  className="group relative mt-6 [@media(max-height:640px)]:mt-4 [@media(max-height:640px)]:py-3 inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-full px-8 py-4 text-lg font-extrabold transition hover:scale-[1.02] active:scale-[0.98] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4"
                  style={{ background: look.button, color: look.buttonText, outlineColor: look.glow, boxShadow: '0 18px 44px -14px rgba(0,0,0,.45)' }}
                >
                  View
                  <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" aria-hidden="true" />
                </button>

                {/* What this card can do, ready to use without opening it first */}
                <ul className="mt-6 flex w-full justify-center gap-3 [@media(max-height:640px)]:mt-4">
                  {shortcuts.map((item) => (
                    <li key={item.id} className="w-1/4 max-w-[5.5rem]">
                      <a
                        href={item.href}
                        onClick={(event) => followShortcut(event, item)}
                        {...(item.id === 'whatsapp' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        className="flex flex-col items-center gap-1.5 text-xs font-semibold transition active:scale-95"
                      >
                        <span
                          className="flex h-14 w-14 items-center justify-center rounded-2xl border transition hover:brightness-110"
                          style={{ background: look.glass, borderColor: look.edge }}
                        >
                          <ShortcutIcon id={item.id} />
                        </span>
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
