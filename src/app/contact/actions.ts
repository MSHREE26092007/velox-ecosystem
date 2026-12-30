'use server';

import { runAction } from '@/lib/platform/action-result';
import { alertOwner } from '@/lib/platform/email-alerts';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { getSessionUser } from '@/lib/platform/session';
import { createSupportMessage } from '@/lib/platform/support-inbox';
import { shopEnquirySchema, supportMessageSchema, type SupportMessageInput } from '@/lib/validators/support';
import type { ActionResult } from '@/types/platform';

/** Public contact and shop quote forms share validation, abuse protection and the owner inbox. */
export async function sendSupportMessageAction(input: SupportMessageInput & { website?: string; shopEnquiry?: boolean }): Promise<ActionResult<null>> {
  return runAction('sendSupportMessage', async () => {
    // Bots fill the hidden "website" field; people never see it.
    if (input.website) return null;
    await enforceRateLimit('support-message', 5, 10 * 60_000);
    const values = (input.shopEnquiry === true ? shopEnquirySchema : supportMessageSchema).parse(input);
    const user = await getSessionUser();
    await createSupportMessage(values, user?.id ?? null);
    alertOwner({ title: `New message from ${values.name}`, body: values.message, href: '/owner/support' });
    return null;
  });
}
