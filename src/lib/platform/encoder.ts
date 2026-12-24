import { getTenantForOwner, listActiveTenants } from '@/lib/platform/control-plane';

// Not a server action: callers pass an already-verified user id and admin flag.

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

/** Platform admins see every active member; a member sees only their own card. */
export async function listEncoderCards(userId: string, isAdmin: boolean): Promise<EncoderCard[]> {
  if (isAdmin) {
    // The owner's own card comes first; the rest by name.
    const mine = (tenant: { owner_user_id: string }) => (tenant.owner_user_id === userId ? 1 : 0);
    return (await listActiveTenants())
      .sort((a, b) => mine(b) - mine(a) || a.full_name.localeCompare(b.full_name))
      .map(toEncoderCard);
  }
  const own = await getTenantForOwner(userId);
  return own && own.provisioning_state === 'active' ? [toEncoderCard(own)] : [];
}
