'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import {
  claimCardCode,
  claimMessage,
  createCardBatch,
  getCardCode,
  markCardWritten,
  MAX_BATCH_SIZE,
  setCardCodeOff,
  unlinkCardCode,
} from '@/lib/platform/card-codes';
import { getTenantById } from '@/lib/platform/control-plane';
import { loadPublicCard } from '@/lib/platform/cards';
import { ActionError, actionCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import { formatCardCode, normalizeCardCode } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';

const batchSchema = z.object({
  batch: z
    .string()
    .trim()
    .min(2, 'Give the batch a name, like "Dec 2026 PVC".')
    .max(60, 'Batch names can be at most 60 characters.'),
  count: z.coerce
    .number()
    .int('Enter a whole number of cards.')
    .min(1, 'Create at least 1 card.')
    .max(MAX_BATCH_SIZE, `Create at most ${MAX_BATCH_SIZE} cards at a time.`),
});

function validCode(raw: string): string {
  const code = normalizeCardCode(raw);
  if (!code) throw new ActionError('That is not a card code.');
  return code;
}

export async function ownerCreateCardBatchAction(input: { batch: string; count: number }): Promise<ActionResult<{ batch: string; codes: string[] }>> {
  return runAction('ownerCreateCardBatch', async () => {
    await actionCardOwner();
    const { batch, count } = batchSchema.parse(input);
    const codes = await createCardBatch(batch, count);
    revalidatePath('/owner/cards');
    return { batch, codes };
  });
}

export async function ownerCheckBatchWriteAction(code: string): Promise<ActionResult> {
  return runAction('ownerCheckBatchWrite', async () => {
    await actionCardOwner();
    const card = await getCardCode(validCode(code));
    if (!card || card.disabled_at || card.tenant_id || card.written_at) {
      throw new ActionError('This code is no longer available. Refresh the batch before writing.');
    }
    return undefined;
  });
}

/** Assign a code from inventory, including stock prepared offline from the batch CSV. */
export async function ownerAssignCardAction(tenantId: string, rawCode: string): Promise<ActionResult> {
  return runAction('ownerAssignCard', async () => {
    const user = await actionCardOwner();
    const code = validCode(rawCode);
    const tenant = await getTenantById(z.string().uuid().parse(tenantId));
    if (!tenant || tenant.provisioning_state !== 'active') throw new ActionError('This workspace is not ready yet.');
    const page = await loadPublicCard(tenant.slug);
    if (page.status !== 'ok' || page.tenant.id !== tenant.id) throw new ActionError('Check the client’s card page first.');
    await logSupportAccess({ adminUserId: user.id, tenantId: tenant.id, action: 'card_assign', query: formatCardCode(code) });
    const result = await claimCardCode(code, tenant.id);
    if (result !== 'claimed') throw new ActionError(claimMessage(result));
    revalidatePath('/owner/cards');
    revalidatePath(`/owner/clients/${tenant.id}`);
    revalidatePath('/owner/clients');
    return undefined;
  });
}

/** Called by the bulk writer after a card was written and read back. */
export async function ownerMarkCardWrittenAction(code: string, chipUid: string | null): Promise<ActionResult<null>> {
  return runAction('ownerMarkCardWritten', async () => {
    await actionCardOwner();
    const uid = chipUid && /^[0-9A-F:]{8,40}$/.test(chipUid.toUpperCase()) ? chipUid.toUpperCase() : null;
    await markCardWritten(validCode(code), uid);
    return null;
  });
}

// Switching or unlinking a member's card changes what their card does, so it goes in the support log.
export async function ownerSetCardOffAction(code: string, off: boolean): Promise<ActionResult<null>> {
  return runAction('ownerSetCardOff', async () => {
    const user = await actionCardOwner();
    const valid = validCode(code);
    const card = await getCardCode(valid);
    if (!card) throw new ActionError('That card code does not exist.');
    if (card.tenant_id) {
      await logSupportAccess({ adminUserId: user.id, tenantId: card.tenant_id, action: off ? 'card_off' : 'card_on', query: formatCardCode(valid) });
    }
    await setCardCodeOff(valid, z.boolean().parse(off));
    revalidatePath('/owner/cards');
    return null;
  });
}

export async function ownerUnlinkCardAction(code: string): Promise<ActionResult<null>> {
  return runAction('ownerUnlinkCard', async () => {
    const user = await actionCardOwner();
    const valid = validCode(code);
    const card = await getCardCode(valid);
    if (!card) throw new ActionError('That card code does not exist.');
    if (!card.tenant_id) return null;
    await logSupportAccess({ adminUserId: user.id, tenantId: card.tenant_id, action: 'card_unlink', query: formatCardCode(valid) });
    await unlinkCardCode(valid);
    revalidatePath('/owner/cards');
    return null;
  });
}
