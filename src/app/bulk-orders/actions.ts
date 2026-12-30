'use server';

import { todayInIndia } from '@/lib/format';
import { runAction } from '@/lib/platform/action-result';
import { alertOwner } from '@/lib/platform/email-alerts';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { getSessionUser } from '@/lib/platform/session';
import { createBulkQuote } from '@/lib/platform/support-inbox';
import { bulkQuoteSchema, type BulkQuoteInput } from '@/lib/validators/support';
import type { ActionResult } from '@/types/platform';

/** The team quote form on the Bulk & corporate orders page. Requests go to the owner console's Support inbox. */
export async function sendBulkQuoteAction(input: BulkQuoteInput & { website?: string }): Promise<ActionResult<null>> {
  return runAction('sendBulkQuote', async () => {
    // Bots fill the hidden "website" field; people never see it.
    if (input.website) return null;
    await enforceRateLimit('bulk-quote', 5, 10 * 60_000);
    const values = bulkQuoteSchema(todayInIndia()).parse(input);
    const user = await getSessionUser();
    await createBulkQuote(values, user?.id ?? null);
    alertOwner({ title: `Quote request from ${values.company}`, body: `${values.card_count} cards, asked for by ${values.name}`, href: '/owner/support' });
    return null;
  });
}
