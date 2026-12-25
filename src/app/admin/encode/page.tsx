import { notFound } from 'next/navigation';
import { CardEncoder } from '@/components/admin/CardEncoder';
import { listEncoderCards } from '@/lib/platform/encoder';
import { requireCardOwner } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NFC Card Encoder | Velox Connect' };

export default async function AdminEncodePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const user = await requireCardOwner('/admin/encode');
  const { client } = await searchParams;
  const { cards, ownCardId } = await listEncoderCards(user.id);
  // Never fall back to a different client when an old link names an inactive account.
  if (client !== undefined && !cards.some((card) => card.id === client)) notFound();
  return <CardEncoder key={client} initialCards={cards} ownCardId={ownCardId} initialId={client ?? ownCardId} />;
}
