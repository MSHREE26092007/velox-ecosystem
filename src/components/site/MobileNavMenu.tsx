'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { ThemeToggle } from '@/components/site/ThemeToggle';

export function MobileNavMenu({ isSignedIn }: { isSignedIn: boolean }) {
  const [open, setOpen] = useState(false);

  const links = [
    { href: '/shop', label: 'Buy card', accent: 'text-zinc-100' },
    { href: '/request', label: 'Request card', accent: 'text-emerald-300' },
    { href: '/bulk-orders', label: 'Bulk orders', accent: 'text-zinc-100' },
    { href: '/directory', label: 'Founder directory', accent: 'text-zinc-100' },
    { href: '/network', label: 'Velox Network', accent: 'text-amber-300' },
    { href: '/opportunities', label: 'Opportunities', accent: 'text-zinc-100' },
  ];

  return (
    <div className="flex items-center gap-2 sm:hidden">
      <ThemeToggle />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={open}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-900/80 text-zinc-100"
      >
        {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>

      {open ? (
        <div className="fixed inset-x-0 top-14 z-50 border-b border-zinc-800 bg-zinc-950/95 px-4 py-4 shadow-2xl backdrop-blur-lg">
          <nav className="flex flex-col gap-1 text-sm font-semibold">
            {links.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`rounded-xl px-3 py-2.5 hover:bg-zinc-900 ${item.accent}`}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-zinc-800 pt-3">
              {isSignedIn ? (
                <a
                  href="/dashboard"
                  onClick={() => setOpen(false)}
                  className="block rounded-xl bg-emerald-500 px-4 py-2.5 text-center font-bold text-zinc-950"
                >
                  Open dashboard
                </a>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="block rounded-xl bg-emerald-500 px-4 py-2.5 text-center font-bold text-zinc-950"
                >
                  Sign in
                </Link>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </div>
  );
}
