'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type MouseEvent } from 'react';
import { canGoBackInSite, subscribeToHistory } from '@/lib/site/nav-history';

type BackButtonProps = {
  /** Where the button goes when there is no earlier page of the site to return to: the page's natural parent. */
  href: string;
  label?: string;
  /** Show the button only when there is an earlier page of the site to return to (for pages opened by a card tap). */
  onlyWithHistory?: boolean;
  className?: string;
};

/**
 * A clear Back button for the top of a page. It returns to the previous page of the site when this tab has one, so it
 * works in an installed app with no browser back button, and otherwise goes to `href`.
 */
export function BackButton({ href, label = 'Back', onlyWithHistory = false, className = '' }: BackButtonProps) {
  const router = useRouter();
  const [hasHistory, setHasHistory] = useState(false);

  useEffect(() => {
    const update = () => setHasHistory(canGoBackInSite());
    update();
    return subscribeToHistory(update);
  }, []);

  if (onlyWithHistory && !hasHistory) return null;

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // A click that opens a new tab or window keeps the plain link.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!canGoBackInSite()) return;
    event.preventDefault();
    router.back();
  };

  return (
    <Link
      href={href}
      onClick={onClick}
      data-back-button
      className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900/90 pl-3 pr-4 text-sm font-semibold text-zinc-100 shadow-sm shadow-black/30 transition hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${className}`}
    >
      <ArrowLeft className="h-4 w-4 text-emerald-400" aria-hidden="true" />
      {label}
    </Link>
  );
}
