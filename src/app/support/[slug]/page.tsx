import Link from 'next/link';
import { ServicePortalClient } from '@/components/experience/ServicePortalClient';
import { loadPublicCard } from '@/lib/platform/cards';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Service Portal | Velox Connect' };

export default async function SupportPortalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-zinc-200">
        <Link href="/" className="text-sm text-amber-300 underline">Card not found — Back Home</Link>
      </main>
    );
  }
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black p-4">
      <ServicePortalClient slug={card.tenant.slug} ownerName={card.profile.full_name} />
      <Link href={`/c/${card.tenant.slug}`} className="text-xs text-zinc-400 underline">← Back to card</Link>
    </main>
  );
}
