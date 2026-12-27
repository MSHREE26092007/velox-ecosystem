import { NextResponse, type NextRequest } from 'next/server';
import { loadPublicCard } from '@/lib/platform/cards';
import { evaluateCardAccess } from '@/lib/platform/tap-gate';
import { buildVCard } from '@/lib/vcard';

export const dynamic = 'force-dynamic';

// "Save contact" on a card page: the card's details as a contact file. iPhones show it as a
// contact to add; Android phones download it and open it in Contacts.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await loadPublicCard(slug);
  const noStore = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

  if (card.status !== 'ok') {
    const unavailable = card.status === 'unavailable' || card.status === 'unconfigured';
    return new NextResponse(unavailable ? 'This card could not be loaded. Please try again in a minute.' : 'This card is not available.', {
      status: unavailable ? 503 : 404,
      headers: { ...noStore, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const access = await evaluateCardAccess({
    tenantId: card.tenant.id,
    slug: card.profile.slug,
    ownerUserId: card.tenant.owner_user_id,
  });
  if (!access.allowed) {
    return new NextResponse('Tap the physical Velox NFC card to download this contact.', {
      status: 403,
      headers: { ...noStore, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return new NextResponse(buildVCard(card.profile), {
    headers: {
      ...noStore,
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${card.profile.slug}.vcf"`,
    },
  });
}
