import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

// Not a server action: only called after verifying the card administrator.

export interface EncoderCard {
  id: string;
  full_name: string;
  business_name: string | null;
  slug: string;
  card_uid: string | null;
}

export function toEncoderCard(tenant: EncoderCard): EncoderCard {
  return {
    id: tenant.id,
    full_name: tenant.full_name,
    business_name: tenant.business_name,
    slug: tenant.slug,
    card_uid: tenant.card_uid,
  };
}

export async function listEncoderCards(userId: string) {
  const cards: EncoderCard[] = [];
  let ownCardId: string | null = null;
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await getControlPlaneAdmin().from('tenants')
      .select('id, owner_user_id, full_name, business_name, slug, card_uid')
      .eq('provisioning_state', 'active')
      .order('full_name').order('id')
      .range(start, start + pageSize - 1);
    if (error) throw new Error(`Could not list cards: ${error.message}`);
    for (const row of data) {
      if (row.owner_user_id === userId) ownCardId = row.id;
      cards.push(toEncoderCard(row));
    }
    if (data.length < pageSize) return { cards, ownCardId };
  }
}
