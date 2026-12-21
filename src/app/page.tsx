import Link from 'next/link';
import {
  ArrowRight,
  CreditCard,
  Database,
  FileText,
  Inbox,
  LayoutDashboard,
  Nfc,
  Search,
  ShieldCheck,
  Terminal,
  Cpu,
  UserCheck,
  Users,
} from 'lucide-react';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';
import { publishedPolicyLinks } from '@/lib/site/policies';

export const dynamic = 'force-dynamic';

const FEATURES = [
  {
    icon: Nfc,
    title: 'One tap, full introduction',
    desc: 'Tap the card on any phone to open your profile, save your contact, call, email or WhatsApp you. No app needed.',
  },
  {
    icon: FileText,
    title: 'Catalogs & product photos',
    desc: 'Share your catalog PDF and a product list with photos and prices. Visitors can build a quote and send it to you.',
  },
  {
    icon: Inbox,
    title: 'Receive their details too',
    desc: 'People you meet can send back their name, phone, email and brochure. It lands in your leads inbox.',
  },
  {
    icon: CreditCard,
    title: 'Velox Pay wallets',
    desc: 'Issue prepaid NFC wallet cards for events and stalls, top them up and take payments with the POS screen.',
  },
  {
    icon: Database,
    title: 'Your own private workspace',
    desc: 'Your leads, contacts and payments are kept apart from every other member’s, and you can download a full copy any time.',
  },
  {
    icon: Search,
    title: 'Search everything',
    desc: 'Find founders in the directory and search your own leads, saved contacts, products and payments in one box.',
  },
];

const MEMBER_LINKS = [
  { href: '/dashboard', title: 'Dashboard', desc: 'Edit your card, catalog, leads, contacts and wallets.', icon: LayoutDashboard },
  { href: '/pos', title: 'Velox Pay POS', desc: 'Charge a wallet card with a tap.', icon: CreditCard },
  { href: '/admin/encode', title: 'Encode a card', desc: 'Write your link to an NTAG213/215 card and link its chip.', icon: UserCheck },
  { href: '/directory', title: 'Founder directory', desc: 'Find people to meet.', icon: Users },
];

export default async function HomePage() {
  const configured = Boolean(getControlPlaneEnv());
  const user = configured ? await getSessionUser().catch(() => null) : null;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <nav className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Nfc className="h-5 w-5" />
            </span>
            Velox Connect
          </Link>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link href="/shop" className="rounded-xl px-3 py-2 text-zinc-300 hover:text-white">
              Shop
            </Link>
            <Link href="/directory" className="rounded-xl px-3 py-2 text-zinc-300 hover:text-white">
              Directory
            </Link>
            {user ? (
              <Link href="/dashboard" className="rounded-xl bg-emerald-500 px-3.5 py-2 font-bold text-zinc-950 hover:bg-emerald-400">
                Open dashboard
              </Link>
            ) : (
              <Link href="/login" className="rounded-xl border border-zinc-700 px-3.5 py-2 text-zinc-200 hover:border-emerald-500/50 hover:text-white">
                Sign in
              </Link>
            )}
          </div>
        </nav>

        <header className="border-b border-zinc-800/80 pb-10 pt-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            SHREE GROUPS • VELOX ECOSYSTEM
          </div>
          <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            The NFC business card for founders and business owners
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            One tap shares your details, catalog and payment options. The card itself stores only a short link, and everything
            else lives in your private workspace in the cloud.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={user ? '/dashboard' : '/signup'}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
            >
              {user ? 'Open your dashboard' : 'Get your Velox card'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/directory"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-white"
            >
              <Users className="h-4 w-4" />
              Browse founders
            </Link>
          </div>

          {!configured ? (
            <div className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
              <p className="font-bold text-amber-300">Platform setup needed</p>
              <p className="mt-1 text-amber-200/80">
                Add these settings to <code className="text-white">.env.local</code> or your hosting settings, then follow{' '}
                <code className="text-white">docs/PLATFORM_SETUP.md</code>:{' '}
                <code className="text-white">{missingPlatformSettings().join(', ')}</code>
              </p>
            </div>
          ) : null}
        </header>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-3 text-base font-bold text-white">{feature.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{feature.desc}</p>
              </div>
            );
          })}
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-500">For members</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {MEMBER_LINKS.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="group flex items-center gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-4 transition hover:border-emerald-500/40 hover:bg-zinc-900"
                >
                  <Icon className="h-5 w-5 shrink-0 text-emerald-400" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-white group-hover:text-emerald-300">{link.title}</span>
                    <span className="block text-xs text-zinc-400">{link.desc}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-1" />
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-10 rounded-3xl border border-zinc-800/90 bg-zinc-900/40 p-6">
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

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-6 text-xs text-zinc-500">
          <span>Velox Connect · SHREE GROUPS</span>
          <nav className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/directory" className="hover:text-white">
              Founder directory
            </Link>
            <Link href="/shop" className="hover:text-white">
              Card shop
            </Link>
            {publishedPolicyLinks().map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-white">
                {link.label}
              </Link>
            ))}
          </nav>
        </footer>
      </div>
    </div>
  );
}
