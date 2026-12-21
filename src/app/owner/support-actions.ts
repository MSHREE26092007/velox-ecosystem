'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { actionPlatformAdmin } from '@/lib/platform/session';
import { saveSiteContact, setSupportMessageStatus } from '@/lib/platform/support-inbox';
import { siteContactSchema, SUPPORT_MESSAGE_STATUSES, type SiteContactInput } from '@/lib/validators/support';
import type { ActionResult } from '@/types/platform';

/** The owner's contact details shown on the Contact us page. */
export async function ownerSaveSiteContactAction(input: SiteContactInput): Promise<ActionResult<null>> {
  return runAction('ownerSaveSiteContact', async () => {
    await actionPlatformAdmin();
    await saveSiteContact(siteContactSchema.parse(input));
    revalidatePath('/contact');
    revalidatePath('/owner/support');
    return null;
  });
}

export async function ownerSetMessageStatusAction(messageId: string, status: string): Promise<ActionResult<null>> {
  return runAction('ownerSetMessageStatus', async () => {
    await actionPlatformAdmin();
    const id = z.string().uuid().parse(messageId);
    await setSupportMessageStatus(id, z.enum(SUPPORT_MESSAGE_STATUSES).parse(status));
    revalidatePath('/owner/support');
    revalidatePath('/owner');
    return null;
  });
}
