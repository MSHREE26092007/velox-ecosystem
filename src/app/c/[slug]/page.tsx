import Link from 'next/link';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { VeloxProfileHub } from '@/components/profile/VeloxProfileHub';
import { cardViewSource, isCountableView, recordCardView } from '@/lib/platform/card-stats';
import { loadPublicCard, toPublicProfile } from '@/lib/platform/cards';
import { evaluateCardAccess } from '@/lib/platform/tap-gate';
import { getSessionUser } from '@/lib/platform/session';
import { BackButton } from '@/components/site/BackButton';
import { Lock, Nfc } from 'lucide-react';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ src?: string | string[]; view?: string | string[] }>;
}

/** Counts this visit in the member's card stats, unless it is a bot, a prefetch or the member themselves. */
async function countVisit(tenantId: string, ownerUserId: string, rawSource: unknown) {
  if (!isCountableView(await headers())) return;
  const signedIn = (await cookies()).getAll().some((cookie) => /^sb-.+-auth-token/.test(cookie.name));
  if (signedIn && (await getSessionUser())?.id === ownerUserId) return;
  const source = cardViewSource(rawSource);
  after(() => recordCardView(tenantId, source));
}

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { slug } = await params;
  const card = await loadPublicCard(slug);

  if (card.status === 'missing') return { title: 'Profile Not Found | Velox Connect' };
  if (card.status !== 'ok') return { title: 'Velox Connect' };

  const access = await evaluateCardAccess({
    tenantId: card.tenant.id,
    slug: card.profile.slug,
    ownerUserId: card.tenant.owner_user_id,
  });
  if (!access.allowed) {
    return {
      title: 'Protected NFC Card | Velox Connect',
      description: 'Tap the physical Velox Connect NFC card to unlock this profile.',
      robots: { index: false, follow: false },
    };
  }

  const { profile } = card;
  const title = profile.business_name
    ? `${profile.full_name} — ${profile.business_name} | Velox Connect`
    : `${profile.full_name} | Velox Connect`;
  const bio = profile.bio?.trim();
  const description = bio
    ? bio.length > 200
      ? `${bio.slice(0, 197).trimEnd()}…`
      : bio
    : `Connect with ${profile.full_name} on Velox Connect.`;
  // Link previews (WhatsApp, LinkedIn, iMessage) show the member's photo, or the Velox card image.
  const photo = profile.avatar_url?.startsWith('https://') ? profile.avatar_url : null;
  const image = photo
    ? { url: photo, alt: profile.full_name }
    : { url: '/og.png', width: 1200, height: 630, alt: 'Velox Connect' };

  return {
    title,
    description,
    robots: access.locked ? { index: false, follow: false } : undefined,
    openGraph: { type: 'profile', siteName: 'Velox Connect', url: `/c/${profile.slug}`, title, description, images: [image] },
    twitter: { card: photo ? 'summary' : 'summary_large_image', title, description, images: [image.url] },
  };
}

function CardNotice({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
      <div className="max-w-md rounded-3xl border border-amber-500/40 bg-zinc-900 p-6 text-center">
        <h1 className="text-lg font-bold text-white">{title}</h1>
        <p className="mt-2 text-sm text-zinc-400">{body}</p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}

function NfcTapRequiredScreen({ slug }: { slug: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-100">
      <div className="w-full max-w-md space-y-5 rounded-[2rem] border border-amber-400/40 bg-zinc-900/90 p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
          <Lock className="h-8 w-8" />
        </div>
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-emerald-400">
            <Nfc className="h-3.5 w-3.5" /> Velox Connect
          </p>
          <h1 className="text-2xl font-extrabold text-white">Tap the NFC Card to Unlock</h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            This member&apos;s contact details are protected by cryptographic NFC-only access and cannot be opened by typing the link directly in a browser.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 pt-2 text-xs font-bold">
          <Link href="/" className="rounded-xl bg-emerald-500 px-4 py-2.5 text-zinc-950 hover:bg-emerald-400">
            Velox Home
          </Link>
          <Link href="/request" className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-amber-200 hover:bg-amber-500/20">
            Get Your Own Card
          </Link>
        </div>
        <p className="border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
          Own this card?{' '}
          <Link href={`/login?next=${encodeURIComponent(`/c/${slug}`)}`} className="font-semibold text-zinc-300 underline">
            Sign in to preview
          </Link>
        </p>
      </div>
    </main>
  );
}

export default async function VendorCardPage({ params, searchParams }: ProfilePageProps) {
  const { slug } = await params;
  const card = await loadPublicCard(slug);

  if (card.status === 'unconfigured') {
    return (
      <CardNotice
        title="Platform setup needed"
        body={`Configure the Velox control plane (see docs/PLATFORM_SETUP.md) to serve live /c/${slug} NFC profiles.`}
      />
    );
  }
  if (card.status === 'unavailable') {
    return (
      <CardNotice
        title="Card temporarily unavailable"
        body="This Velox card could not be loaded right now. Please tap again in a minute."
      />
    );
  }
  if (card.status === 'paused') {
    return (
      <CardNotice
        title="This card is paused"
        body="This Velox card is not active right now. Please reach its owner another way for now."
      />
    );
  }
  if (card.status === 'setting_up') {
    return (
      <CardNotice
        title="This card is awaiting approval"
        body="This card submission is being reviewed by Velox Connect. Please tap again after it has been approved and activated."
      />
    );
  }
  if (card.status === 'missing') {
    notFound();
  }

  const access = await evaluateCardAccess({
    tenantId: card.tenant.id,
    slug: card.profile.slug,
    ownerUserId: card.tenant.owner_user_id,
  });
  if (!access.allowed) {
    return <NfcTapRequiredScreen slug={card.profile.slug} />;
  }

  const resolvedSearch = await searchParams;
  const { profile } = card;
  await countVisit(card.tenant.id, card.tenant.owner_user_id, resolvedSearch?.src);

  const viewMode = Array.isArray(resolvedSearch?.view) ? resolvedSearch?.view[0] : resolvedSearch?.view;

  // Button-first splash for Direct UPI Pay so Android/iOS browsers never block payment links.
  if (viewMode !== 'hub' && profile.tap_mode === 'upi' && profile.upi_id) {
    const { DirectUpiSplash } = await import('@/components/profile/DirectUpiSplash');
    return (
      <DirectUpiSplash
        slug={profile.slug}
        fullName={profile.full_name}
        businessName={profile.business_name}
        avatarUrl={profile.avatar_url}
        upiId={profile.upi_id}
      />
    );
  }

  // Server-side direct redirect for instant native app launch (LinkedIn, WhatsApp, Instagram, Link)
  if (viewMode !== 'hub' && profile.tap_mode !== 'hub' && profile.tap_mode !== 'upi' && profile.direct_redirect_url) {
    redirect(profile.direct_redirect_url);
  }

  const hdrs = await headers();
  const { detectCardLang } = await import('@/lib/i18n/card-labels');
  const lang = detectCardLang(hdrs.get('accept-language'));
  const visitorCity = hdrs.get('x-vercel-ip-city') ?? undefined;
  const { recordHeatmapHit } = await import('@/lib/platform/features50');
  after(() => recordHeatmapHit(card.tenant.id).catch(() => undefined));

  const { loadPublicCardExperience } = await import('@/lib/platform/experience');
  const { loadPublicOwnerLocation } = await import('@/lib/platform/network');
  const { listPublicLockedIdLabels } = await import('@/lib/platform/id-vault');
  const [experience, ownerLoc, lockedIds] = await Promise.all([
    loadPublicCardExperience(card.tenant.id),
    loadPublicOwnerLocation(card.tenant.id),
    listPublicLockedIdLabels(card.tenant.id),
  ]);

  const statuses = (await import('@/lib/integrations/status')).getIntegrationStatuses();
  const aiConfigured = Boolean(statuses.find((s) => s.id === 'ai')?.configured);
  const googleWalletConfigured = Boolean(statuses.find((s) => s.id === 'google_wallet')?.configured);

  return (
    <>
      <div className="fixed left-3 top-3 z-40 sm:left-5 sm:top-5">
        <BackButton href="/dashboard" onlyWithHistory />
      </div>
      <VeloxProfileHub
        profile={toPublicProfile(profile)}
        aiConfigured={aiConfigured}
        googleWalletConfigured={googleWalletConfigured}
        lang={lang}
        visitorCity={visitorCity}
        experience={experience}
        lockedIds={lockedIds}
        ownerLocation={
          ownerLoc
            ? {
                token: ownerLoc.token,
                label: ownerLoc.label,
                note: ownerLoc.note,
                lat: ownerLoc.lat,
                lng: ownerLoc.lng,
                expires_at: ownerLoc.expires_at,
                created_at: ownerLoc.created_at,
              }
            : null
        }
      />
    </>
  );
}
