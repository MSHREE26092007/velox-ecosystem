import { notFound } from 'next/navigation';
import { CardEncoder } from '@/components/admin/CardEncoder';
import { getCustomerPortalUrl } from '@/lib/ecosystem';
import { listMemberCards, type CardCode } from '@/lib/platform/card-codes';
import { countPendingCardRequests } from '@/lib/platform/card-requests';
import { getTenantById } from '@/lib/platform/control-plane';
import { listEncoderCards } from '@/lib/platform/encoder';
import { requireCardOwner } from '@/lib/platform/session';
import { getTenantDb, isSharedTenant } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import type { VendorProfile } from '@/types/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NFC Read & Write Studio | Velox Connect' };

export default async function AdminEncodePage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; tab?: string }>;
}) {
  const user = await requireCardOwner('/admin/encode');
  const { client, tab } = await searchParams;
  const [{ cards, ownCardId }, pendingRequests] = await Promise.all([
    listEncoderCards(user.id),
    countPendingCardRequests().catch(() => 0),
  ]);
  const portalUrl = getCustomerPortalUrl();
  // Never fall back to a different client when an old link names an inactive account.
  if (client !== undefined && !cards.some((card) => card.id === client)) notFound();

  const initialId = client ?? ownCardId ?? cards[0]?.id ?? null;
  let initialProfile: VendorProfile | null = null;
  let initialCodes: CardCode[] = [];
  let initialProfileUnavailable: string | null = null;

  if (initialId) {
    const [tenant, codes] = await Promise.all([
      getTenantById(initialId).catch(() => null),
      listMemberCards(initialId).catch(() => [] as CardCode[]),
    ]);
    initialCodes = codes;
    if (tenant) {
      const canReadProfile =
        tenant.provisioning_state === 'active' ||
        (isSharedTenant(tenant) && tenant.provisioning_state === 'waiting_for_owner');
      if (canReadProfile) {
        try {
          initialProfile = await loadProfile(getTenantDb(tenant), tenant.owner_user_id);
        } catch {
          initialProfileUnavailable =
            'Could not load this client’s profile database right now. Open their workspace page to check the connection.';
        }
      } else {
        initialProfileUnavailable =
          'Connect this client’s Supabase database first to view or edit their profile.';
      }
    }
  }

  const initialTab = tab === 'details' || tab === 'tap' || tab === 'nfc' ? tab : 'nfc';

  return (
    <CardEncoder
      key={client ?? 'studio'}
      initialCards={cards}
      ownCardId={ownCardId}
      initialId={initialId}
      initialProfile={initialProfile}
      initialCodes={initialCodes}
      initialProfileUnavailable={initialProfileUnavailable}
      initialTab={initialTab}
      pendingRequests={pendingRequests}
      portalUrl={portalUrl}
    />
  );
}
