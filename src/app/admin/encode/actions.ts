'use server';

import { revalidatePath } from 'next/cache';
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
import { loadPublicCard } from '@/lib/platform/cards';
import { listEncoderCards, toEncoderCard, type EncoderCard } from '@/lib/platform/encoder';
import { ActionError, actionCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { normalizeCardUid } from '@/lib/nfc/web-nfc';
import { ntag213SlugSchema } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';

export async function listEncoderCardsAction(): Promise<ActionResult<EncoderCard[]>> {
  return runAction('listEncoderCards', async () => {
    const user = await actionCardOwner();
    return (await listEncoderCards(user.id)).cards;
  });
}

type Binding = { tenantId: string; cardUid: string; slug: string };

async function validateBinding(input: Binding) {
  const user = await actionCardOwner();
  const tenant = await getTenantById(z.string().uuid().parse(input.tenantId));
  if (!tenant) throw new ActionError('That member no longer exists.');
  if (tenant.provisioning_state !== 'active') throw new ActionError('This workspace is not ready yet.');

  const slug = ntag213SlugSchema.parse(input.slug);
  const cardUid = normalizeCardUid(z.string().trim().regex(/^[a-f0-9:]{4,64}$/i, 'The card UID was not read correctly.').parse(input.cardUid));
  if (slug !== tenant.slug && (await isSlugTaken(slug, tenant.id))) {
    throw new ActionError(`The address /c/${slug} is already taken.`);
  }
  if (await isCardUidTaken(cardUid, tenant.id)) {
    throw new ActionError('This NFC card is already linked to another member. Use a blank card.');
  }
  return { tenant, slug, cardUid, user };
}

/** Check the physical tag and card page before touching the tag's contents. */
export async function checkCardWriteAction(input: Binding): Promise<ActionResult> {
  return runAction('checkCardWrite', async () => {
    const { tenant } = await validateBinding(input);
    const card = await loadPublicCard(tenant.slug);
    if (card.status !== 'ok' || card.tenant.id !== tenant.id) {
      throw new ActionError('Your public card could not be opened. Check your profile before writing this card.');
    }
    return undefined;
  });
}

/** Recheck permissions and uniqueness after the physical write, even when preflight passed. */
export async function bindCardAction(input: Binding): Promise<ActionResult<EncoderCard>> {
  return runAction('bindCard', async () => {
    const { tenant, slug, cardUid, user } = await validateBinding(input);
    await logSupportAccess({ adminUserId: user.id, tenantId: tenant.id, action: 'card_bind', query: slug });

    // The registry decides routing, so update it first and roll it back if the member database fails.
    const previous = { slug: tenant.slug, card_uid: tenant.card_uid };
    const db = getTenantDb(tenant);
    const updated = await updateTenantRecord(tenant.id, { slug, card_uid: cardUid });
    const { error } = await db
      .from('profiles')
      .update({ slug, card_uid: cardUid })
      .eq('id', tenant.owner_user_id)
      .select('id')
      .single();
    if (error) {
      await updateTenantRecord(tenant.id, previous).catch((cause) => console.error('[velox] card rollback failed:', cause));
      dbError('Card written, but linking it failed', error);
    }

    if (slug !== previous.slug) {
      const listing = await getDirectoryListing(tenant.id);
      if (listing) await upsertDirectoryListing({ ...listing, slug });
    }
    revalidatePath('/owner/clients');
    revalidatePath(`/owner/clients/${tenant.id}`);
    return toEncoderCard(updated);
  });
}
