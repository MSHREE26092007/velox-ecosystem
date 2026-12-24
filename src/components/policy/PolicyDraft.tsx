import Link from 'next/link';
import type { ReactNode } from 'react';
import { Nfc } from 'lucide-react';
import { BackButton } from '@/components/site/BackButton';

// Shared layout for the policy pages (privacy, terms, refunds, shipping, contact).
// Set POLICY_DRAFT to true while new wording is being reviewed: the pages then show
// a review banner and amber "To confirm" notes, and ask search engines not to index them.
export const POLICY_DRAFT = false;

export function ToConfirm({ children }: { children: ReactNode }) {
  // A published page must never show an open note: stop the build instead.
  if (!POLICY_DRAFT) {
    throw new Error('A policy page still has a "To confirm" note. Fill in src/components/policy/business.ts first.');
  }
  return (
    <span className="mx-0.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[0.85em] font-semibold text-amber-200 [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
      To confirm: {children}
    </span>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-zinc-800/80 pt-7">
      <h2 className="text-lg font-extrabold tracking-tight text-white">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-zinc-600">{children}</ul>;
}

export function PolicyPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-10 text-[15px] leading-relaxed text-zinc-300">
      <div className="mx-auto w-full max-w-2xl">
        <BackButton href="/" className="mb-6" />
        <Link href="/" className="mx-auto flex w-fit items-center gap-2 text-sm font-bold text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Nfc className="h-5 w-5" />
          </span>
          Velox Connect
        </Link>
        <article className="mt-6 space-y-7 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-2xl shadow-black/40 sm:p-10">
          {POLICY_DRAFT ? (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
              <p className="font-bold text-amber-300">Draft for review: not published</p>
              <p className="mt-1 text-amber-100/90">
                This draft describes how the site works today. Amber notes mark details the owner still has to confirm. It is not
                legal advice; a lawyer should review it before it is published.
              </p>
            </div>
          ) : null}
          <header>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{title}</h1>
            <div className="mt-2 text-zinc-400">{intro}</div>
          </header>
          {children}
        </article>
        <nav className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-zinc-500">
          <Link href="/terms" className="hover:text-white">Terms</Link>
          <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
          <Link href="/refunds" className="hover:text-white">Refunds &amp; cancellations</Link>
          <Link href="/shipping" className="hover:text-white">Shipping</Link>
          <Link href="/contact" className="hover:text-white">Contact us</Link>
        </nav>
      </div>
    </main>
  );
}

export function policyMetadata(title: string, description: string, path: string) {
  return {
    title: `${title} | Velox Connect`,
    description,
    alternates: { canonical: path },
    robots: POLICY_DRAFT ? { index: false, follow: false } : undefined,
  };
}
