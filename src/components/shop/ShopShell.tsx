import Link from 'next/link';
import type { ReactNode } from 'react';
import { ShoppingBag } from 'lucide-react';
import { publishedPolicyLinks } from '@/lib/site/policies';

/** Page frame for the card shop. */
export function ShopShell({ title, subtitle, children, back }: { title: string; subtitle?: ReactNode; children: ReactNode; back?: { href: string; label: string } }) {
  const policyLinks = publishedPolicyLinks();
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <Link href={back?.href ?? '/'} className="text-zinc-400 hover:text-white">
            ← {back?.label ?? 'Velox Connect'}
          </Link>
          <Link href="/shop/orders" className="text-zinc-400 hover:text-white">
            My orders
          </Link>
        </div>
        <header>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
            <ShoppingBag className="h-4 w-4" />
            Velox card shop
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">{title}</h1>
          {subtitle ? <p className="mt-1 text-sm text-zinc-400">{subtitle}</p> : null}
        </header>
        {children}
        {policyLinks.length ? (
          <nav
            aria-label="Shop policies"
            className="flex flex-wrap justify-center gap-x-4 gap-y-2 border-t border-zinc-800/80 pt-5 text-xs text-zinc-500"
          >
            {policyLinks.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white">
                {link.label}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
