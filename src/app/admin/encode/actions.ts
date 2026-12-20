'use server';

import { z } from 'zod';
import { dbError, runAction } from '@/lib/platform/action-result';
import {
  getDirectoryListing,
  getTenantById,
  isCardUidTaken,
  isSlugTaken,
  updateTenantRecord,
  upsertDirectoryListing,
} from '@/lib/platform/control-plane';
import { listEncoderCards, toEncoderCard, type EncoderCard } from '@/lib/platform/encoder';
import { ActionError, actionUser, getIsPlatformAdmin } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { normalizeCardUid } from '@/lib/nfc/web-nfc';
import { ntag213SlugSchema } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';

export async function listEncoderCardsAction(): Promise<ActionResult<EncoderCard[]>> {
  return runAction('listEncoderCards', async () => {
    const user = await actionUser();
    return listEncoderCards(user.id, await getIsPlatformAdmin());
  });
}

/** Links a freshly written NFC card (and its address) to a member, in the registry and in their database. */
export async function bindCardAction(input: {
  tenantId: string;
  cardUid: string;
  slug: string;
}): Promise<ActionResult<EncoderCard>> {
  return runAction('bindCard', async () => {
    const user = await actionUser();
    const tenant = await getTenantById(z.string().uuid().parse(input.tenantId));
    if (!tenant) throw new ActionError('That member no longer exists.');
    if (tenant.owner_user_id !== user.id && !(await getIsPlatformAdmin())) {
      throw new ActionError('You can only encode your own card.');
    }
    if (tenant.provisioning_state !== 'active') throw new ActionError('This workspace is not ready yet.');

    const slug = ntag213SlugSchema.parse(input.slug);
    const cardUid = normalizeCardUid(z.string().min(4, 'The card UID was not read correctly.').max(64).parse(input.cardUid));
    if (slug !== tenant.slug && (await isSlugTaken(slug, tenant.id))) {
      throw new ActionError(`The address /c/${slug} is already taken.`);
    }
    if (await isCardUidTaken(cardUid, tenant.id)) {
      throw new ActionError('This NFC card is already linked to another member. Use a blank card.');
    }

    // The registry decides routing, so update it first and roll it back if the member database fails.
    const previous = { slug: tenant.slug, card_uid: tenant.card_uid };
    const updated = await updateTenantRecord(tenant.id, { slug, card_uid: cardUid });
    const { error } = await getTenantDb(updated)
      .from('profiles')
      .update({ slug, card_uid: cardUid })
      .eq('id', tenant.owner_user_id);
    if (error) {
      await updateTenantRecord(tenant.id, previous).catch(() => undefined);
      dbError('Card written, but linking it failed', error);
    }

    if (slug !== previous.slug) {
      const listing = await getDirectoryListing(tenant.id);
      if (listing) await upsertDirectoryListing({ ...listing, slug });
    }
    return toEncoderCard(updated);
  });
}
