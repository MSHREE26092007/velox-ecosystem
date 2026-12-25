import { z } from 'zod';
import { getTenantById, type TenantWithSecret } from '@/lib/platform/control-plane';
import { ActionError, actionCardOwner, actionTenant, getIsCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import { isSharedTenant } from '@/lib/platform/tenant-db';

export async function canEditCard(tenant: TenantWithSecret, linkedCards: number | undefined, cardOwner: boolean) {
  // Only the founder/card administrator can edit live card profiles and tap destinations.
  // Customers submit their details during onboarding (while waiting_for_owner) or send a change request.
  void tenant;
  void linkedCards;
  return Boolean(cardOwner);
}

/** Never accept a target workspace from the browser without checking the card administrator. */
export async function cardEditTenant(clientId?: string): Promise<TenantWithSecret> {
  if (clientId !== undefined) {
    const user = await actionCardOwner();
    const tenant = await getTenantById(z.string().uuid().parse(clientId));
    const editablePending = tenant && isSharedTenant(tenant) && tenant.provisioning_state === 'waiting_for_owner';
    if (!tenant || (tenant.provisioning_state !== 'active' && !editablePending)) {
      throw new ActionError('This workspace is not ready yet.');
    }
    await logSupportAccess({ adminUserId: user.id, tenantId: tenant.id, action: 'card_edit' });
    return tenant;
  }

  const { tenant } = await actionTenant();
  if (await getIsCardOwner()) return tenant;
  throw new ActionError('Only the Velox Connect founder can update card profiles and tap destinations. Submit a change request instead.');
}
