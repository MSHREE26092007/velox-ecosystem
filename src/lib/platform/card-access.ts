import { z } from 'zod';
import { listMemberCards } from '@/lib/platform/card-codes';
import { getControlPlaneAdmin, getTenantById, type TenantWithSecret } from '@/lib/platform/control-plane';
import { ActionError, actionCardOwner, actionTenant, getIsCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';

export async function canEditCard(tenant: TenantWithSecret, linkedCards: number | undefined, cardOwner: boolean) {
  // Fail closed when the assignment list is unavailable. Switched-off cards still belong to the client.
  if (cardOwner) return true;
  if (tenant.card_uid || tenant.card_given_on || linkedCards !== 0) return false;
  // A shipped card may have been programmed outside Web NFC with no chip ID on file.
  const { data, error } = await getControlPlaneAdmin().from('shop_orders')
    .select('id').eq('user_id', tenant.owner_user_id).in('status', ['shipped', 'delivered']).limit(1);
  if (error) throw new ActionError('Could not verify card status. Try again later.');
  return data.length === 0;
}

/** Never accept a target workspace from the browser without checking the card administrator. */
export async function cardEditTenant(clientId?: string): Promise<TenantWithSecret> {
  if (clientId !== undefined) {
    const user = await actionCardOwner();
    const tenant = await getTenantById(z.string().uuid().parse(clientId));
    if (!tenant || tenant.provisioning_state !== 'active') throw new ActionError('This workspace is not ready yet.');
    await logSupportAccess({ adminUserId: user.id, tenantId: tenant.id, action: 'card_edit' });
    return tenant;
  }

  const { tenant } = await actionTenant();
  if (await getIsCardOwner()) return tenant;
  const cards = await listMemberCards(tenant.id);
  if (!(await canEditCard(tenant, cards.length, false))) {
    throw new ActionError('Your NFC card is managed by Velox. Contact support to change your card page.');
  }
  return tenant;
}
