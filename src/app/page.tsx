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
  type LucideIcon,
} from 'lucide-react';
import HomeStory from '@/components/home/HomeStory';
import { HOME_FEATURES, type FeatureId } from '@/lib/home/features';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';
import { publishedPolicyLinks } from '@/lib/site/policies';

export const dynamic = 'force-dynamic';

const FEATURE_ICONS: Record<FeatureId, LucideIcon> = {
  contact: Nfc,
  catalog: FileText,
  leads: Inbox,
  pay: CreditCard,
  workspace: Database,
  search: Search,
};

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
      <nav className="z-40 border-b border-zinc-800/60 bg-zinc-950/75 backdrop-blur-md sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:h-16 sm:flex-nowrap sm:px-6 sm:py-0 lg:px-8">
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
            <Link href="/bulk-orders" className="hidden rounded-xl px-3 py-2 text-zinc-300 hover:text-white sm:inline-flex">
              Bulk orders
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
        </div>
      </nav>

      {/* The story: the hero, then one step per feature. On phones the stage sits between the hero and the steps (order-2). */}
      <HomeStory>
        <section
          data-story-anchor="hero"
          className="pointer-events-none relative z-10 lg:flex lg:min-h-[calc(100svh-4rem)] lg:items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-10 sm:px-6 lg:px-8 lg:py-16">
            <div className="pointer-events-auto max-w-2xl lg:w-1/2 lg:max-w-none lg:pr-8">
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
            </div>
          </div>
        </section>

        {HOME_FEATURES.map((feature, index) => {
          const Icon = FEATURE_ICONS[feature.id];
          return (
            <article
              key={feature.id}
              data-story-anchor={feature.id}
              className="pointer-events-none relative z-10 order-2 flex min-h-[85svh] items-center py-[calc(min(15svh,7.5rem)+0.75rem)] max-lg:last-of-type:mb-24 lg:min-h-svh lg:pb-0 lg:pt-16"
            >
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <div className="relative lg:w-1/2 lg:pr-8">
                  <div
                    data-story-card
                    className="pointer-events-auto max-w-md rounded-3xl border border-zinc-800/90 bg-zinc-950/80 p-6 backdrop-blur-md sm:p-7 lg:bg-zinc-900/60 lg:backdrop-blur-none"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold tracking-[0.2em] text-emerald-400">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="h-px flex-1 bg-gradient-to-r from-emerald-500/40 to-transparent" />
                      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
                        <Icon className="h-5 w-5" />
                      </span>
                    </div>
                    <h2 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">{feature.title}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-zinc-400 sm:text-base">{feature.line}</p>
                  </div>
                  {/* The space under the text. HomeStory lays this chapter's 3D workflow over it, or shows its still picture. */}
                  <div
                    data-workflow={feature.id}
                    aria-hidden="true"
                    className="absolute -inset-x-4 top-full mt-3 h-[min(30svh,15rem)] sm:inset-x-0 sm:max-w-md lg:static lg:-ml-8 lg:-mr-10 lg:mt-5 lg:h-[clamp(13rem,42svh,25rem)] lg:max-w-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed, and only loaded where 3D can't run */}
                    <img
                      src={`/home/workflow-${feature.id}.webp`}
                      alt=""
                      width={876}
                      height={567}
                      loading="lazy"
                      decoding="async"
                      className="hidden h-full w-full object-contain group-data-[workflows=still]/story:block"
                    />
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </HomeStory>

      <section className="border-y border-zinc-800/80 bg-gradient-to-b from-zinc-950 via-emerald-950/25 to-zinc-950">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:px-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Nfc className="h-6 w-6" />
          </span>
          <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Ready for your first tap?</h2>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={user ? '/dashboard' : '/signup'}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
            >
              {user ? 'Open your dashboard' : 'Create your account'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-white"
            >
              Visit the card shop
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 pb-8 sm:px-6 sm:pb-10 lg:px-8">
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
            <Link href="/bulk-orders" className="hover:text-white">
              Bulk &amp; corporate orders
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
