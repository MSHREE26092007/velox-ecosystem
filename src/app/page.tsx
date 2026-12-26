import { CheckCircle2, FileEdit, Nfc, ShieldCheck } from 'lucide-react';
import { CustomerRequestForm } from '@/components/request/CustomerRequestForm';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';

export const dynamic = 'force-static';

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

export default function CustomerRequestHomePage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="profile" />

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
          Velox Connect by SHREE GROUPS · Only the Velox Connect founder can approve profiles and program NFC cards.
        </footer>
      </div>
    </div>
  );
}
