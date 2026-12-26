import { ArrowUpRight, CheckCircle2, FileEdit, Nfc, ShieldCheck, ShoppingBag } from 'lucide-react';
import { CustomerRequestForm } from '@/components/request/CustomerRequestForm';
import { EmbedHeightReporter } from '@/components/request/EmbedHeightReporter';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';

export const dynamic = 'force-dynamic';

const MAIN_SITE_URL = (process.env.NEXT_PUBLIC_CARD_BASE_URL || 'https://velox-connect.vercel.app').replace(/\/+$/, '');

const STEPS = [
  {
    icon: FileEdit,
    title: '1. Submit your details',
    text: 'Enter your contact info, socials, websites, and catalog links below.',
  },
  {
    icon: CheckCircle2,
    title: '2. Founder approves',
    text: 'Your request syncs straight to the Velox Connect admin team for review.',
  },
  {
    icon: Nfc,
    title: '3. Card is programmed',
    text: 'We write and verify your physical NFC card and hand it over ready to tap.',
  },
];

export default async function CustomerRequestHomePage({
  searchParams,
}: {
  searchParams: Promise<{ embed?: string }>;
}) {
  const params = await searchParams;
  const embedded = params.embed === '1';

  if (embedded) {
    return (
      <main className="min-h-0 bg-transparent px-1 py-1 text-zinc-100">
        <EmbedHeightReporter>
          <CustomerRequestForm />
        </EmbedHeightReporter>
      </main>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="profile" />

      <nav className="relative z-20 border-b border-zinc-800/70 bg-zinc-950/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href={MAIN_SITE_URL} className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Nfc className="h-4 w-4" />
            </span>
            Velox Connect
          </a>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <a
              href={MAIN_SITE_URL}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 px-3 py-2 text-zinc-200 hover:border-emerald-500/50 hover:text-white"
            >
              3D Showcase
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <a
              href={`${MAIN_SITE_URL}/shop`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 font-bold text-zinc-950 hover:bg-emerald-400"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Buy Card
            </a>
          </div>
        </div>
      </nav>

      <div className="relative z-10 mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Velox Connect • Card Request Portal
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Request Your Smart NFC Card
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            Fill in the details you want on your Velox card and submit your request. No login required — our team reviews it and programs your physical NFC card.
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
          <CustomerRequestForm />
        </main>

        <footer className="mt-10 text-center text-xs text-zinc-500">
          Velox Connect by SHREE GROUPS ·{' '}
          <a href={MAIN_SITE_URL} className="text-zinc-300 hover:text-emerald-300">
            Explore the 3D showcase
          </a>{' '}
          · Only the Velox Connect founder can approve profiles and program NFC cards.
        </footer>
      </div>
    </div>
  );
}
