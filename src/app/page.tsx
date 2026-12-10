import Link from 'next/link';
import {
  ArrowRight,
  Cpu,
  CreditCard,
  LayoutDashboard,
  Nfc,
  ShieldCheck,
  Terminal,
  UserCheck,
} from 'lucide-react';

const ROUTES = [
  {
    href: '/admin/encode',
    title: 'Web NFC Encoder & Reverse QR',
    desc: 'Program NTAG213/NTAG215 PVC cards within the 45-byte URL budget, verify hardware UID, and export 1200px PNG/SVG backup QRs.',
    badge: 'Provisioning',
    icon: Nfc,
  },
  {
    href: '/dashboard',
    title: 'Vendor Command Center',
    desc: 'Instant Tap-Mode Switcher (Hub / LinkedIn / WhatsApp / Instagram / UPI), Received Catalogs Inbox, and NFC Wallet Manager.',
    badge: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    href: '/pos',
    title: 'Velox Pay POS Terminal',
    desc: 'Mobile-first NFC Tap-to-Pay terminal executing atomic closed-loop wallet debits via PostgreSQL process_nfc_payment RPC.',
    badge: 'Merchant POS',
    icon: CreditCard,
  },
  {
    href: '/c/shree-demo',
    title: 'Public Card Hub (/c/[slug])',
    desc: 'Server-side native redirect or full Velox Profile Hub with vCard export, product quote cart, UPI QR, and reverse catalog drop.',
    badge: 'Tap Target',
    icon: UserCheck,
  },
];

export default function HomePage() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <header className="border-b border-zinc-800/80 pb-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            SHREE GROUPS • VELOX ECOSYSTEM
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Velox Connect &amp; Velox Gravity
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Smart NTAG213/NTAG215 NFC identity platform, two-way reverse catalog drop, closed-loop
            Velox Pay POS, and autonomous terminal engineering suite.
          </p>

          {!supabaseConfigured && (
            <div className="mt-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
              <p className="font-bold text-amber-300">Supabase Environment Setup Required</p>
              <p className="mt-1 text-amber-200/80">
                Add <code className="text-white">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code className="text-white">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{' '}
                <code className="text-white">.env.local</code>, and run{' '}
                <code className="text-white">supabase/migrations/20261210_velox_upgrade.sql</code>{' '}
                to enable live database reads/writes.
              </p>
            </div>
          )}
        </header>

        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {ROUTES.map((route) => {
            const Icon = route.icon;
            return (
              <Link
                key={route.href}
                href={route.href}
                className="group flex flex-col justify-between rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-6 transition hover:border-emerald-500/40 hover:bg-zinc-900"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 font-mono text-[11px] text-zinc-400">
                      {route.badge}
                    </span>
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-white group-hover:text-emerald-300">
                    {route.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{route.desc}</p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  Open <span className="font-mono text-zinc-400">{route.href}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            );
          })}
        </section>

        <section className="mt-8 rounded-3xl border border-zinc-800/90 bg-zinc-900/40 p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Terminal className="h-4 w-4 text-emerald-400" />
            Velox Gravity CLI &amp; Session Proxy
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Start the local Express proxy (port 8080) and interactive ReAct CLI from{' '}
            <code className="text-zinc-200">velox-gravity/</code>:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs text-emerald-300">
            {`cd velox-gravity\nnpm install\nnpm run proxy   # terminal 1 (port 8080)\nnpm run cli     # terminal 2`}
          </pre>
          <div className="mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
            <Cpu className="h-3.5 w-3.5" />
            System prompt loaded from <code className="text-zinc-300">prompts/velox-gravity-system.md</code>
          </div>
        </section>
      </div>
    </div>
  );
}
