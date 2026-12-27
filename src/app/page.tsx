import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowRight,
  CreditCard,
  Database,
  FileText,
  Inbox,
  KeyRound,
  Lock,
  MapPin,
  Mic,
  Nfc,
  QrCode,
  Search,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { MobileNavMenu } from '@/components/site/MobileNavMenu';
import { ThemeToggle } from '@/components/site/ThemeToggle';
import BuyerBlocks from '@/components/home/BuyerBlocks';
import HomeStory from '@/components/home/HomeStory';
import { HOME_FEATURES, type FeatureId } from '@/lib/home/features';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser, showCardTools } from '@/lib/platform/session';
import { getShopOffer } from '@/lib/platform/shop';
import { publishedPolicyLinks } from '@/lib/site/policies';

export const dynamic = 'force-dynamic';

const FEATURE_ICONS: Record<FeatureId, LucideIcon> = {
  contact: Nfc,
  catalog: FileText,
  leads: Inbox,
  pay: CreditCard,
  workspace: Database,
  search: Search,
  location: MapPin,
  network: Users,
  notes: Mic,
  vault: Lock,
  security: KeyRound,
  standee: QrCode,
};

/** The page's two kinds of button: the one thing to do next, and the other choice beside it. */
function ButtonLink({ href, main = false, children }: { href: string; main?: boolean; children: ReactNode }) {
  // A tab left open across a deploy can have an outdated dashboard bundle.
  const Component = href === '/dashboard' ? 'a' : Link;
  return (
    <Component
      href={href}
      className={
        main
          ? 'inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400'
          : 'inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-white'
      }
    >
      {children}
      {main ? <ArrowRight className="h-4 w-4" /> : null}
    </Component>
  );
}

export default async function HomePage() {
  const configured = Boolean(getControlPlaneEnv());
  const [user, offer, cardOwner] = configured ? await Promise.all([getSessionUser().catch(() => null), getShopOffer(), showCardTools()]) : [null, null, false];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <nav className="sticky top-0 z-40 border-b border-zinc-800/60 bg-zinc-950/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-sm font-bold text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 sm:h-9 sm:w-9">
              <Nfc className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            Velox Connect
          </Link>
          <MobileNavMenu isSignedIn={Boolean(user)} />
          <div className="hidden items-center gap-1.5 text-xs font-semibold sm:flex sm:gap-2">
            <Link href="/shop" className="rounded-xl px-2.5 py-2 text-zinc-300 hover:text-white sm:px-3">
              Buy card
            </Link>
            <Link href="/request" className="rounded-xl px-2.5 py-2 text-emerald-300 hover:text-emerald-200 sm:px-3">
              Request card
            </Link>
            <Link href="/bulk-orders" className="hidden rounded-xl px-3 py-2 text-zinc-300 hover:text-white md:inline-flex">
              Bulk orders
            </Link>
            <Link href="/directory" className="rounded-xl px-2.5 py-2 text-zinc-300 hover:text-white sm:px-3">
              Directory
            </Link>
            <Link href="/network" className="rounded-xl px-2.5 py-2 text-amber-300 hover:text-amber-200 sm:px-3">
              Network
            </Link>
            <ThemeToggle />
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

      {/* The story: the hero, then one step per feature. On phones the stage sits between the hero and the steps (order-2). */}
      <HomeStory>
        <section
          data-story-anchor="hero"
          className="pointer-events-none relative z-10 md:flex md:min-h-[calc(100svh-4rem)] md:items-center"
        >
          <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-10 sm:px-6 md:py-16 lg:px-8">
            <div className="pointer-events-auto max-w-2xl md:w-1/2 md:max-w-none md:pr-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                SHREE GROUPS • VELOX ECOSYSTEM
              </div>
              <h1 className="mt-4 max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl md:text-4xl lg:text-5xl">
                The NFC business card for founders and business owners
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
                One tap shares your details, catalog, instant UPI apps, live location and network profile. Submit your card details online, our founder approves it, and we securely program and lock your NFC card.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                {user ? (
                  <>
                    <ButtonLink main href="/dashboard">Open your dashboard</ButtonLink>
                    {cardOwner ? <ButtonLink href="/owner/clients">Card clients</ButtonLink> : null}
                    <ButtonLink href="/request">Request card</ButtonLink>
                    <ButtonLink href="/shop">Buy card</ButtonLink>
                  </>
                ) : (
                  <>
                    <ButtonLink main href="/shop">Buy card</ButtonLink>
                    <ButtonLink href="/request">Request card</ButtonLink>
                  </>
                )}
                <ButtonLink href="#how-it-works">See how it works</ButtonLink>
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
              className="pointer-events-none relative z-10 order-2 flex min-h-[85svh] items-center py-[calc(min(15svh,7.5rem)+0.75rem)] max-md:last-of-type:mb-24 md:min-h-svh md:pb-0 md:pt-16"
            >
              <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
                <div className="relative mx-auto max-w-md md:mx-0 md:w-1/2 md:max-w-none md:pr-8">
                  <div
                    data-story-card
                    className="pointer-events-auto max-w-md rounded-3xl border border-zinc-800/90 bg-zinc-950/80 p-6 backdrop-blur-md sm:p-7 md:bg-zinc-900/60 md:backdrop-blur-none"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold tracking-[0.2em] text-emerald-400">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {feature.badge ? (
                        <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-amber-300">
                          {feature.badge}
                        </span>
                      ) : null}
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
                    className="absolute -inset-x-4 top-full mt-3 h-[min(30svh,15rem)] md:static md:-ml-6 md:mr-[calc(-2rem-6vw)] md:mt-2 md:aspect-[1.75] md:h-auto md:max-h-[46svh] lg:-ml-8 [@media(max-height:479px)]:hidden"
                  >
                    {feature.hasStillWebp ? (
                      // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed, and only loaded where 3D can't run
                      <img
                        src={`/home/workflow-${feature.id}.webp`}
                        alt=""
                        width={993}
                        height={569}
                        loading="lazy"
                        decoding="async"
                        className="hidden h-full w-full object-contain group-data-[workflows=still]/story:block"
                      />
                    ) : (
                      <div className="hidden h-full w-full flex-col items-center justify-center gap-3 rounded-3xl border border-emerald-500/20 bg-gradient-to-br from-emerald-950/40 via-zinc-950/80 to-zinc-900/60 p-6 text-center group-data-[workflows=still]/story:flex">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300 shadow-[0_0_40px_rgba(16,185,129,0.25)]">
                          <Icon className="h-7 w-7" />
                        </span>
                        <p className="text-sm font-semibold text-white">{feature.title}</p>
                        <div className="h-0.5 w-32 rounded-full bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </HomeStory>

      <BuyerBlocks offer={offer} />

      <section
        data-closing
        aria-labelledby="closing-heading"
        className="border-y border-zinc-800/80 bg-gradient-to-b from-zinc-950 via-emerald-950/25 to-zinc-950"
      >
        <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 sm:py-20 lg:px-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Nfc className="h-6 w-6" />
          </span>
          <h2 id="closing-heading" className="mt-5 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Ready for your first tap?
          </h2>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {user ? <ButtonLink main href="/dashboard">Open your dashboard</ButtonLink> : null}
            <ButtonLink main={!user} href="/shop">Buy card</ButtonLink>
            <ButtonLink href="/request">Request card</ButtonLink>
            {offer ? null : <ButtonLink href="/bulk-orders">Ask for a quote</ButtonLink>}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 pb-8 sm:px-6 sm:pb-10 lg:px-8">
        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
          <span>Velox Connect · SHREE GROUPS</span>
          <nav className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/network" className="hover:text-white">
              Velox Network
            </Link>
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
