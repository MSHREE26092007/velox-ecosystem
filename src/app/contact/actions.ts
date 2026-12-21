'use server';

import { runAction } from '@/lib/platform/action-result';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { getSessionUser } from '@/lib/platform/session';
import { createSupportMessage } from '@/lib/platform/support-inbox';
import { supportMessageSchema, type SupportMessageInput } from '@/lib/validators/support';
import type { ActionResult } from '@/types/platform';

/** The "Send us a message" form on the Contact us page. */
export async function sendSupportMessageAction(input: SupportMessageInput & { website?: string }): Promise<ActionResult<null>> {
  return runAction('sendSupportMessage', async () => {
    // Bots fill the hidden "website" field; people never see it.
    if (input.website) return null;
    await enforceRateLimit('support-message', 5, 10 * 60_000);
    const values = supportMessageSchema.parse(input);
    const user = await getSessionUser();
    await createSupportMessage(values, user?.id ?? null);
    return null;
  });
}
