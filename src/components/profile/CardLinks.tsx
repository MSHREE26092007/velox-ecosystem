import type { ComponentType } from 'react';
import {
  ArrowUpRight,
  AtSign,
  CalendarDays,
  CreditCard,
  Facebook,
  FileDown,
  FileText,
  Ghost,
  Github,
  Globe,
  Instagram,
  Linkedin,
  MapPin,
  MessageCircle,
  Music,
  Pin,
  Send,
  ShoppingBag,
  Smartphone,
  Star,
  Twitter,
  Utensils,
  Youtube,
} from 'lucide-react';
import { detectLinkKind, displayLinkAddress, type CardLink, type CardLinkKind } from '@/lib/card-links';

// Icons and colours for card links, shared by the public card page and the card editor.

const LINK_STYLE: Record<CardLinkKind, { icon: ComponentType<{ className?: string }>; tone: string }> = {
  facebook: { icon: Facebook, tone: 'border-blue-500/30 bg-blue-500/10 text-blue-300' },
  instagram: { icon: Instagram, tone: 'border-pink-500/30 bg-pink-500/10 text-pink-300' },
  x: { icon: Twitter, tone: 'border-zinc-600 bg-zinc-800 text-zinc-100' },
  youtube: { icon: Youtube, tone: 'border-red-500/30 bg-red-500/10 text-red-300' },
  linkedin: { icon: Linkedin, tone: 'border-sky-500/30 bg-sky-500/10 text-sky-300' },
  whatsapp: { icon: MessageCircle, tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' },
  telegram: { icon: Send, tone: 'border-sky-500/30 bg-sky-500/10 text-sky-300' },
  threads: { icon: AtSign, tone: 'border-zinc-600 bg-zinc-800 text-zinc-100' },
  pinterest: { icon: Pin, tone: 'border-rose-500/30 bg-rose-500/10 text-rose-300' },
  snapchat: { icon: Ghost, tone: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-200' },
  github: { icon: Github, tone: 'border-zinc-600 bg-zinc-800 text-zinc-100' },
  review: { icon: Star, tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
  maps: { icon: MapPin, tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' },
  payment: { icon: CreditCard, tone: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300' },
  store: { icon: ShoppingBag, tone: 'border-orange-500/30 bg-orange-500/10 text-orange-300' },
  food: { icon: Utensils, tone: 'border-orange-500/30 bg-orange-500/10 text-orange-300' },
  booking: { icon: CalendarDays, tone: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300' },
  app: { icon: Smartphone, tone: 'border-lime-500/30 bg-lime-500/10 text-lime-300' },
  music: { icon: Music, tone: 'border-green-500/30 bg-green-500/10 text-green-300' },
  document: { icon: FileText, tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' },
  website: { icon: Globe, tone: 'border-zinc-700 bg-zinc-900 text-zinc-300' },
};

export function CardLinkIcon({ url, size = 'md' }: { url: string; size?: 'sm' | 'md' }) {
  const { icon: Icon, tone } = LINK_STYLE[detectLinkKind(url)];
  const box = size === 'sm' ? 'h-9 w-9 rounded-lg' : 'h-10 w-10 rounded-xl';
  return (
    <span className={`flex shrink-0 items-center justify-center border ${box} ${tone}`} aria-hidden="true">
      <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
    </span>
  );
}

/** The card page's list of links, in the member's order. */
export function CardLinksList({ links }: { links: CardLink[] }) {
  return (
    <ul className="grid gap-2.5 sm:grid-cols-2" data-testid="card-links">
      {links.map((link, index) => {
        const isFile = detectLinkKind(link.url) === 'document';
        const Trailing = isFile ? FileDown : ArrowUpRight;
        return (
          <li key={`${index}-${link.url}`} className="min-w-0">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 transition hover:border-emerald-500/40 hover:bg-zinc-900"
            >
              <CardLinkIcon url={link.url} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">{link.label}</span>
                <span className="block truncate text-[11px] text-zinc-500">{displayLinkAddress(link.url)}</span>
              </span>
              <Trailing className="h-4 w-4 shrink-0 text-zinc-500 transition group-hover:text-emerald-300" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
