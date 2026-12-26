import Link from 'next/link';
import { ArrowLeft, CheckCircle2, FileEdit, Nfc, ShieldCheck, ShoppingBag } from 'lucide-react';
import { EmbeddedRequestPortal } from '@/components/request/EmbeddedRequestPortal';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { getCustomerPortalUrl } from '@/lib/ecosystem';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Request Your NFC Card | Velox Connect',
  description: 'Submit your details to request a custom Velox Connect smart NFC business card.',
};

const STEPS = [
  {
    icon: FileEdit,
    title: '1. Submit your details',
    text: 'Enter your contact info, socials, multiple websites, and catalog links.',
  },
  {
    icon: CheckCircle2,
    title: '2. Founder approves',
    text: 'Your request goes straight to the Velox Connect founder for review.',
  },
  {
    icon: Nfc,
    title: '3. We program your card',
    text: 'Only our admin team writes and verifies your physical NFC card.',
  },
];

export default async function RequestCardPage() {
  const configured = Boolean(getControlPlaneEnv());
  const user = configured ? await getSessionUser().catch(() => null) : null;
  const portalUrl = getCustomerPortalUrl();

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="profile" />

      <nav className="relative z-20 border-b border-zinc-800/70 bg-zinc-950/75 backdrop-blur-md sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:h-16 sm:flex-nowrap sm:px-6 sm:py-0 lg:px-8">
          <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Nfc className="h-5 w-5" />
            </span>
            Velox Connect
          </Link>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link href="/" className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-zinc-300 hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" />
              3D Home
            </Link>
            <Link href="/shop" className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-zinc-300 hover:text-white">
              <ShoppingBag className="h-3.5 w-3.5 text-emerald-400" />
              Buy card
            </Link>
            <Link href="/directory" className="hidden rounded-xl px-3 py-2 text-zinc-300 hover:text-white sm:inline-flex">
              Directory
            </Link>
            {user ? (
              <a href="/dashboard" className="rounded-xl bg-emerald-500 px-3.5 py-2 font-bold text-zinc-950 hover:bg-emerald-400">
                Open dashboard
              </a>
            ) : (
              <Link href="/login" className="rounded-xl border border-zinc-700 px-3.5 py-2 text-zinc-200 hover:border-emerald-500/50 hover:text-white">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </nav>

      <div className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Velox Ecosystem • Card Request
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Request Your Velox NFC Card
          </h1>
          <p className="mx-auto mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            Submit your details right here — synced live with our admin approval queue. Want to purchase a physical card first?{' '}
            <Link href="/shop" className="font-semibold text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
              Visit the Card Shop
            </Link>
            .
          </p>

          <div className="mt-6 grid gap-3 text-left sm:grid-cols-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.title}
                  className="rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-4 backdrop-blur-sm"
                >
                  <Icon className="h-5 w-5 text-emerald-400" />
                  <p className="mt-2 text-xs font-bold text-white">{step.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{step.text}</p>
                </div>
              );
            })}
          </div>
        </header>

        <main>
          <EmbeddedRequestPortal portalUrl={portalUrl} />
        </main>
      </div>
    </div>
  );
}
