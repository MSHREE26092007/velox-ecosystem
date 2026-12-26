import type { ComponentType } from 'react';
import {
  ArrowUpRight,
  AtSign,
  CalendarDays,
  CreditCard,
  FileDown,
  FileText,
  FolderOpen,
  Ghost,
  Github,
  Globe,
  MapPin,
  Music,
  Pin,
  Send,
  ShoppingBag,
  Smartphone,
  Star,
  Utensils,
} from 'lucide-react';
import {
  detectLinkKindFromLabelAndUrl,
  displayLinkAddress,
  type CardLink,
  type CardLinkKind,
} from '@/lib/card-links';

// Crisp brand logos and colour palettes shared by the public card page and the card editor.

type IconComponent = ComponentType<{ className?: string }>;

export function InstagramLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function LinkedInLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.05 8.22C14.12 8.22 13.11 9.28 12.62 10.06V8.5H9.25C9.3 9.56 9.25 19.5 9.25 19.5H12.62V13.36C12.62 13.02 12.65 12.69 12.75 12.45C13.02 11.78 13.63 11.09 14.66 11.09C16 11.09 16.56 12.11 16.56 13.6V19.5H19.94L20.44 13.02Z" />
    </svg>
  );
}

export function WhatsAppLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.8 14.01c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.91-1.26-4.8-4.2-4.95-4.39-.14-.19-1.18-1.57-1.18-2.99s.75-2.12 1.01-2.41c.27-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.58.17.29.74 1.22 1.59 1.97 1.09.97 2.01 1.27 2.3 1.41.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.69-.17 1.37Z" />
    </svg>
  );
}

function FacebookLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M13.5 21V12.8H16.3L16.72 9.5H13.5V7.4C13.5 6.45 13.77 5.8 15.13 5.8H16.85V2.85C16.55 2.81 15.53 2.72 14.34 2.72C11.86 2.72 10.16 4.23 10.16 7.01V9.5H7.35V12.8H10.16V21H13.5Z" />
    </svg>
  );
}

function YouTubeLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M21.58 7.19A2.51 2.51 0 0 0 19.81 5.4C18.25 5 12 5 12 5s-6.25 0-7.81.4a2.51 2.51 0 0 0-1.77 1.79C2 8.75 2 12 2 12s0 3.25.42 4.81a2.51 2.51 0 0 0 1.77 1.79C5.75 19 12 19 12 19s6.25 0 7.81-.4a2.51 2.51 0 0 0 1.77-1.79C22 15.25 22 12 22 12s0-3.25-.42-4.81ZM10 15.25v-6.5L15.5 12 10 15.25Z" />
    </svg>
  );
}

function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M18.24 2.25H21.55L14.32 10.51L22.83 21.75H16.17L10.95 14.93L4.99 21.75H1.68L9.41 12.92L1.25 2.25H8.08L12.79 8.48L18.24 2.25ZM17.08 19.77H18.92L7.08 4.13H5.11L17.08 19.77Z" />
    </svg>
  );
}

export function GoogleDriveLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className}>
      <path fill="#0F9D58" d="M8.1 3.5L2 14.1l3.1 5.4L11.2 8.9z" />
      <path fill="#4285F4" d="M5.1 19.5h13.8l3.1-5.4H8.2z" />
      <path fill="#F4B400" d="M15.9 3.5H8.1l6.1 10.6h7.8z" />
    </svg>
  );
}

const LINK_STYLE: Record<CardLinkKind, { icon: IconComponent; tone: string; cardHover: string }> = {
  facebook: {
    icon: FacebookLogo,
    tone: 'border-[#1877F2]/40 bg-[#1877F2]/15 text-[#60a5fa]',
    cardHover: 'hover:border-[#1877F2]/50 hover:bg-[#1877F2]/5',
  },
  instagram: {
    icon: InstagramLogo,
    tone: 'border-pink-500/40 bg-gradient-to-br from-purple-500/20 via-pink-500/20 to-amber-400/20 text-pink-300',
    cardHover: 'hover:border-pink-500/50 hover:bg-pink-500/5',
  },
  x: {
    icon: XLogo,
    tone: 'border-zinc-500/50 bg-zinc-800/90 text-white',
    cardHover: 'hover:border-zinc-400/60 hover:bg-zinc-900',
  },
  youtube: {
    icon: YouTubeLogo,
    tone: 'border-red-500/40 bg-red-500/15 text-red-400',
    cardHover: 'hover:border-red-500/50 hover:bg-red-500/5',
  },
  linkedin: {
    icon: LinkedInLogo,
    tone: 'border-[#0A66C2]/45 bg-[#0A66C2]/20 text-sky-300',
    cardHover: 'hover:border-[#0A66C2]/55 hover:bg-[#0A66C2]/5',
  },
  whatsapp: {
    icon: WhatsAppLogo,
    tone: 'border-[#25D366]/45 bg-[#25D366]/15 text-[#4ade80]',
    cardHover: 'hover:border-[#25D366]/55 hover:bg-[#25D366]/5',
  },
  telegram: {
    icon: Send,
    tone: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    cardHover: 'hover:border-sky-500/50 hover:bg-sky-500/5',
  },
  threads: {
    icon: AtSign,
    tone: 'border-zinc-600 bg-zinc-800 text-zinc-100',
    cardHover: 'hover:border-zinc-400/60',
  },
  pinterest: {
    icon: Pin,
    tone: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    cardHover: 'hover:border-rose-500/50',
  },
  snapchat: {
    icon: Ghost,
    tone: 'border-yellow-400/40 bg-yellow-400/15 text-yellow-200',
    cardHover: 'hover:border-yellow-400/50',
  },
  github: {
    icon: Github,
    tone: 'border-zinc-500/50 bg-zinc-800 text-white',
    cardHover: 'hover:border-zinc-400/60',
  },
  review: {
    icon: Star,
    tone: 'border-amber-400/45 bg-amber-400/15 text-amber-300',
    cardHover: 'hover:border-amber-400/55 hover:bg-amber-500/5',
  },
  maps: {
    icon: MapPin,
    tone: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    cardHover: 'hover:border-emerald-500/50 hover:bg-emerald-500/5',
  },
  payment: {
    icon: CreditCard,
    tone: 'border-indigo-500/45 bg-indigo-500/15 text-indigo-300',
    cardHover: 'hover:border-indigo-400/60 hover:bg-indigo-500/5',
  },
  store: {
    icon: ShoppingBag,
    tone: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
    cardHover: 'hover:border-orange-400/55 hover:bg-orange-500/5',
  },
  food: {
    icon: Utensils,
    tone: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
    cardHover: 'hover:border-orange-400/55',
  },
  booking: {
    icon: CalendarDays,
    tone: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
    cardHover: 'hover:border-cyan-400/55 hover:bg-cyan-500/5',
  },
  app: {
    icon: Smartphone,
    tone: 'border-lime-500/40 bg-lime-500/15 text-lime-300',
    cardHover: 'hover:border-lime-400/55',
  },
  music: {
    icon: Music,
    tone: 'border-green-500/40 bg-green-500/15 text-green-300',
    cardHover: 'hover:border-green-400/55',
  },
  drive: {
    icon: GoogleDriveLogo,
    tone: 'border-sky-400/35 bg-zinc-900 text-sky-200',
    cardHover: 'hover:border-sky-400/55 hover:bg-sky-500/5',
  },
  folder: {
    icon: FolderOpen,
    tone: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    cardHover: 'hover:border-amber-400/55 hover:bg-amber-500/5',
  },
  document: {
    icon: FileText,
    tone: 'border-teal-500/40 bg-teal-500/15 text-teal-300',
    cardHover: 'hover:border-teal-400/55 hover:bg-teal-500/5',
  },
  website: {
    icon: Globe,
    tone: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
    cardHover: 'hover:border-emerald-500/45 hover:bg-zinc-900',
  },
};

export function CardLinkIcon({
  url,
  label = '',
  kind,
  size = 'md',
}: {
  url: string;
  label?: string;
  kind?: CardLinkKind;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const resolvedKind = kind ?? detectLinkKindFromLabelAndUrl(label, url);
  const { icon: Icon, tone } = LINK_STYLE[resolvedKind];
  const box =
    size === 'xs'
      ? 'h-7 w-7 rounded-lg'
      : size === 'sm'
        ? 'h-9 w-9 rounded-xl'
        : size === 'lg'
          ? 'h-12 w-12 rounded-2xl'
          : 'h-10 w-10 rounded-xl';
  const iconSize =
    size === 'xs'
      ? 'h-3.5 w-3.5'
      : size === 'sm'
        ? 'h-4 w-4'
        : size === 'lg'
          ? 'h-6 w-6'
          : 'h-5 w-5';
  return (
    <span className={`flex shrink-0 items-center justify-center border shadow-sm ${box} ${tone}`} aria-hidden="true">
      <Icon className={iconSize} />
    </span>
  );
}

/** The card page's list of links, in the member's order. */
export function CardLinksList({ links }: { links: CardLink[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2" data-testid="card-links">
      {links.map((link, index) => {
        const kind = detectLinkKindFromLabelAndUrl(link.label, link.url);
        const isFile = kind === 'document';
        const { cardHover } = LINK_STYLE[kind];
        const Trailing = isFile ? FileDown : ArrowUpRight;
        return (
          <li key={`${index}-${link.url}`} className="min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`group flex items-center gap-3.5 rounded-2xl border border-zinc-800/90 bg-zinc-950/90 px-4 py-3.5 shadow-md transition active:scale-[0.98] hover:-translate-y-0.5 hover:bg-zinc-900 ${cardHover}`}
            >
              <CardLinkIcon url={link.url} label={link.label} kind={kind} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold text-white">{link.label}</span>
                <span className="block truncate text-xs text-zinc-400">{displayLinkAddress(link.url)}</span>
              </span>
              <Trailing className="h-5 w-5 shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-300" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
