import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import type { ProvisioningState } from '@/types/platform';

// Not a server action: only called after verifying the card administrator.

export interface EncoderCard {
  id: string;
  full_name: string;
  business_name: string | null;
  owner_email: string;
  phone: string | null;
  slug: string;
  card_uid: string | null;
  provisioning_state: ProvisioningState;
  database_mode: 'shared' | 'dedicated';
  database_owner: 'velox' | 'customer';
  card_model: string | null;
  card_given_on: string | null;
  owner_note: string | null;
}

export function toEncoderCard(tenant: EncoderCard): EncoderCard {
  return {
    id: tenant.id,
    full_name: tenant.full_name,
    business_name: tenant.business_name,
    owner_email: tenant.owner_email,
    phone: tenant.phone,
    slug: tenant.slug,
    card_uid: tenant.card_uid,
    provisioning_state: tenant.provisioning_state,
    database_mode: tenant.database_mode,
    database_owner: tenant.database_owner,
    card_model: tenant.card_model,
    card_given_on: tenant.card_given_on,
    owner_note: tenant.owner_note,
  };
}

export async function listEncoderCards(userId: string) {
  const cards: EncoderCard[] = [];
  let ownCardId: string | null = null;
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await getControlPlaneAdmin()
      .from('tenants')
      .select(
        'id, owner_user_id, full_name, business_name, owner_email, phone, slug, card_uid, provisioning_state, database_mode, database_owner, card_model, card_given_on, owner_note'
      )
      .in('provisioning_state', ['active', 'waiting_for_owner'])
      .order('full_name')
      .order('id')
      .range(start, start + pageSize - 1);
    if (error) throw new Error(`Could not list cards: ${error.message}`);
    for (const row of data) {
      if (row.owner_user_id === userId) ownCardId = row.id;
      cards.push(toEncoderCard(row as EncoderCard));
    }
    if (data.length < pageSize) {
      // Surface submissions awaiting founder approval first, then alphabetical by name.
      cards.sort((a, b) => {
        if (a.provisioning_state !== b.provisioning_state) {
          return a.provisioning_state === 'waiting_for_owner' ? -1 : 1;
        }
        return a.full_name.localeCompare(b.full_name);
      });
      return { cards, ownCardId };
    }
  }
}
