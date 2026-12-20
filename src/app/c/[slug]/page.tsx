import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { VeloxProfileHub } from '@/components/profile/VeloxProfileHub';
import { loadPublicCard, toPublicProfile } from '@/lib/platform/cards';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { slug } = await params;
  const card = await loadPublicCard(slug);

  if (card.status === 'missing') return { title: 'Profile Not Found | Velox Connect' };
  if (card.status !== 'ok') return { title: 'Velox Connect' };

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

export default async function VendorCardPage({ params }: ProfilePageProps) {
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
        title="This card is almost ready"
        body="Its owner is still setting it up. Please tap again in a few minutes."
      />
    );
  }
  if (card.status === 'missing') {
    notFound();
  }

  const { profile } = card;

  // Server-side direct redirect for instant native app launch (LinkedIn, WhatsApp, Instagram, UPI)
  if (profile.tap_mode !== 'hub' && profile.direct_redirect_url) {
    redirect(profile.direct_redirect_url);
  }

  return <VeloxProfileHub profile={toPublicProfile(profile)} />;
}
