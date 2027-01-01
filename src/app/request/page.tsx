import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, FileEdit, LogIn, Nfc, ShieldCheck, ShoppingBag, UserPlus } from 'lucide-react';
import { GoogleSignInButton } from '@/components/auth/AuthForms';
import { OnboardingForm } from '@/components/onboarding/OnboardingForm';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { Notice } from '@/components/ui/form';
import { enabledSignInProviders } from '@/lib/platform/auth-providers';
import { getControlPlaneEnv, getTenantDatabaseMode } from '@/lib/platform/env';
import { getMyTenant, getSessionUser, showAdminTools } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Request Your NFC Card | Velox Connect',
  description: 'Create a free account, add your photo and details, and request your Velox Connect smart NFC business card.',
};

const STEPS = [
  {
    icon: FileEdit,
    title: '1. Sign in and send your details',
    text: 'Create a free account, then add your photo, contact details, websites and social links.',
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

const panel = 'mx-auto max-w-2xl rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-7';
const primary = 'inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-emerald-400';
const secondary = 'inline-flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-semibold text-zinc-100 transition hover:border-zinc-500 hover:bg-zinc-800';

export default async function RequestCardPage() {
  const configured = Boolean(getControlPlaneEnv());
  const user = configured ? await getSessionUser().catch(() => null) : null;
  const tenant = user ? await getMyTenant() : null;
  // A request that was already sent, or a card being set up, has its own page.
  if (tenant && tenant.provisioning_state !== 'active') redirect('/onboarding');
  const isOwner = user ? await showAdminTools() : false;
  const google = !user && configured ? (await enabledSignInProviders()).google : false;
  const name = typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
  const withPhoto = getTenantDatabaseMode() === 'shared';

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
              <Link href="/login?next=/request" className="rounded-xl border border-zinc-700 px-3.5 py-2 text-zinc-200 hover:border-emerald-500/50 hover:text-white">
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
            Add your photo and details, and send them to our founder for approval. Want to purchase a physical card first?{' '}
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
          {!user ? (
            <section aria-labelledby="account-first" className="mx-auto max-w-md rounded-3xl border border-emerald-500/35 bg-zinc-900/85 p-6 shadow-2xl shadow-black/40 backdrop-blur-sm sm:p-7">
              <h2 id="account-first" className="text-xl font-extrabold text-white">First, create your free account</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                You need a Velox Connect account to request a card. It keeps your request, your photo and your card in one
                place, and you can come back to change them.
              </p>
              <div className="mt-5 space-y-3">
                {google ? <GoogleSignInButton next="/request" /> : null}
                <Link href="/signup?next=/request" className={primary}>
                  <UserPlus className="h-4 w-4" />
                  Create free account
                </Link>
                <Link href="/login?next=/request" className={secondary}>
                  <LogIn className="h-4 w-4" />
                  I already have an account
                </Link>
              </div>
            </section>
          ) : isOwner ? (
            <section aria-label="Card request form" className={`${panel} space-y-5`}>
              <Notice tone="info">
                You are signed in as the site owner, so this is a preview of the form your customers fill in. Sending is
                switched off here.
              </Notice>
              <OnboardingForm defaultName={name} mode="preview" withPhoto={withPhoto} />
            </section>
          ) : tenant ? (
            <section aria-labelledby="have-card" className="mx-auto max-w-md rounded-3xl border border-zinc-800/90 bg-zinc-900/85 p-6 text-center backdrop-blur-sm sm:p-7">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
              <h2 id="have-card" className="mt-3 text-xl font-extrabold text-white">You already have a Velox card</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                Each account has one card. To change what it shows, or to ask for another one, write to us.
              </p>
              <div className="mt-5 space-y-3">
                <a href="/dashboard" className={primary}>Open dashboard</a>
                <Link href="/contact" className={secondary}>Contact Velox Connect</Link>
              </div>
            </section>
          ) : (
            <section aria-label="Card request form" className={panel}>
              <p className="mb-5 text-sm text-zinc-300">
                Signed in as <span className="break-words font-semibold text-white">{user.email}</span>
              </p>
              <OnboardingForm defaultName={name} withPhoto={withPhoto} />
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
