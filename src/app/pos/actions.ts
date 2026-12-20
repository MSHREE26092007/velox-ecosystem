'use server';

import { z } from 'zod';
import { dbError, runAction } from '@/lib/platform/action-result';
import { actionTenant } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { posPaymentSchema } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';
import type { NfcPaymentRpcResult } from '@/types/velox';

/** Charges a closed-loop wallet card in the signed-in merchant's own database. */
export async function chargeCardAction(input: {
  cardUid: string;
  amount: number | string;
  note?: string;
}): Promise<ActionResult<NfcPaymentRpcResult>> {
  return runAction('chargeCard', async () => {
    const { tenant } = await actionTenant();
    const { amount, note } = posPaymentSchema.parse({ amount: input.amount, note: input.note ?? '' });
    const cardUid = z.string().trim().min(4, 'Enter a valid card UID.').max(64).parse(input.cardUid).toUpperCase();

    const { data, error } = await getTenantDb(tenant).rpc('process_nfc_payment', {
      p_card_uid: cardUid,
      p_merchant_id: tenant.owner_user_id,
      p_amount: amount,
      p_note: note || null,
    });
    if (error) dbError('Payment failed', error);
    return data as NfcPaymentRpcResult;
  });
}
