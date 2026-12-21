'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import {
  claimCardCode,
  claimMessage,
  listMemberCards,
  PENDING_CARD_COOKIE,
  setMemberCardOff,
  type CardCode,
} from '@/lib/platform/card-codes';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, actionTenant } from '@/lib/platform/session';
import { normalizeCardCode } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';

async function claim(rawCode: unknown): Promise<{ message: string; cards: CardCode[] }> {
  const { user, tenant } = await actionTenant();
  const code = normalizeCardCode(rawCode);
  if (!code) throw new ActionError('A card code has 8 letters and numbers, like ABCD-2345.');
  await enforceRateLimit(`card-claim:${user.id}`, 10, 10 * 60_000);
  const result = await claimCardCode(code, tenant.id);
  if (result !== 'claimed' && result !== 'already_yours') throw new ActionError(claimMessage(result));
  revalidatePath('/dashboard');
  return { message: claimMessage(result), cards: await listMemberCards(tenant.id) };
}

/** "Link a card": the member types the code printed on a pre-written card. */
export async function linkCardAction(code: string): Promise<ActionResult<{ message: string; cards: CardCode[] }>> {
  return runAction('linkCard', () => claim(code));
}

/** Links the card the member tapped before signing in (remembered in a cookie). */
export async function claimPendingCardAction(): Promise<ActionResult<{ message: string; cards: CardCode[] }>> {
  return runAction('claimPendingCard', async () => {
    const jar = await cookies();
    const pending = jar.get(PENDING_CARD_COOKIE)?.value;
    if (!pending) throw new ActionError('There is no card waiting to be linked.');
    try {
      return await claim(pending);
    } finally {
      jar.delete(PENDING_CARD_COOKIE);
    }
  });
}

export async function dismissPendingCardAction(): Promise<ActionResult<null>> {
  return runAction('dismissPendingCard', async () => {
    (await cookies()).delete(PENDING_CARD_COOKIE);
    return null;
  });
}

/** Switches one of the member's cards off (lost or stolen) or back on. */
export async function setMyCardOffAction(code: string, off: boolean): Promise<ActionResult<CardCode[]>> {
  return runAction('setMyCardOff', async () => {
    const { tenant } = await actionTenant();
    const valid = normalizeCardCode(code);
    if (!valid) throw new ActionError('Unknown card.');
    if (!(await setMemberCardOff(valid, tenant.id, z.boolean().parse(off)))) throw new ActionError('That card is not linked to you.');
    return listMemberCards(tenant.id);
  });
}
