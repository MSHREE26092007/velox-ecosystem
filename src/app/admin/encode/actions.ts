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
import { listMemberCards, type CardCode } from '@/lib/platform/card-codes';
import { loadPublicCard } from '@/lib/platform/cards';
import { listEncoderCards, toEncoderCard, type EncoderCard } from '@/lib/platform/encoder';
import { ActionError, actionCardOwner } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import { getTenantDb, isSharedTenant } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import { normalizeCardUid } from '@/lib/nfc/web-nfc';
import { ntag213SlugSchema } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';
import type { VendorProfile } from '@/types/velox';

export interface EncoderClientDetails {
  card: EncoderCard;
  profile: VendorProfile | null;
  codes: CardCode[];
  profileUnavailable?: string | null;
}

export async function listEncoderCardsAction(): Promise<ActionResult<EncoderCard[]>> {
  return runAction('listEncoderCards', async () => {
    const user = await actionCardOwner();
    return (await listEncoderCards(user.id)).cards;
  });
}

/** Loads a client's editable profile, tap mode, and assigned card codes for the NFC Studio. */
export async function loadEncoderClientDetailsAction(tenantId: string): Promise<ActionResult<EncoderClientDetails>> {
  return runAction('loadEncoderClientDetails', async () => {
    const user = await actionCardOwner();
    const id = z.string().uuid().parse(tenantId);
    const tenant = await getTenantById(id);
    if (!tenant) throw new ActionError('That client no longer exists.');
    const canReadProfile =
      tenant.provisioning_state === 'active' ||
      (isSharedTenant(tenant) && tenant.provisioning_state === 'waiting_for_owner');
    await logSupportAccess({ adminUserId: user.id, tenantId: tenant.id, action: 'card_profile' });

    const codes = await listMemberCards(tenant.id).catch(() => [] as CardCode[]);
    let profile: VendorProfile | null = null;
    let profileUnavailable: string | null = null;
    if (canReadProfile) {
      try {
        profile = await loadProfile(getTenantDb(tenant), tenant.owner_user_id);
      } catch {
        profileUnavailable = 'Could not load this client’s profile database right now. Open their workspace page to check the connection.';
      }
    } else {
      profileUnavailable = 'Connect this client’s Supabase database first to view or edit their profile.';
    }
    return {
      card: toEncoderCard(tenant),
      profile,
      codes,
      profileUnavailable,
    };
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

export interface ScannedTagOwner {
  matchedBy: 'card_uid' | 'chip_uid' | 'card_code' | 'slug' | null;
  cardCode: string | null;
  cardCodeDisabled: boolean;
  member: {
    id: string;
    full_name: string;
    business_name: string | null;
    owner_email: string;
    slug: string;
    provisioning_state: string;
    card_uid: string | null;
    card_given_on: string | null;
    card_model: string | null;
  } | null;
}

/** Founder-only Read NFC lookup: finds who owns a tapped card by chip UID, /t/<code> or /c/<slug>. */
export async function lookupScannedTagAction(input: {
  cardUid: string;
  records: string[];
}): Promise<ActionResult<ScannedTagOwner>> {
  return runAction('lookupScannedTag', async () => {
    await actionCardOwner();
    const { getControlPlaneAdmin } = await import('@/lib/platform/control-plane');
    const { parseVeloxTagUrl } = await import('@/lib/nfc/tag-url');
    const admin = getControlPlaneAdmin();
    const uid = normalizeCardUid(z.string().max(80).parse(input.cardUid ?? ''));
    const records = z.array(z.string().max(500)).max(20).parse(input.records ?? []);

    const selectMember =
      'id, full_name, business_name, owner_email, slug, provisioning_state, card_uid, card_given_on, card_model';

    if (uid) {
      const { data: byUid, error: uidErr } = await admin.from('tenants').select(selectMember).eq('card_uid', uid).maybeSingle();
      if (uidErr) dbError('Could not look up chip UID', uidErr);
      if (byUid) {
        return { matchedBy: 'card_uid', cardCode: null, cardCodeDisabled: false, member: byUid };
      }
      const { data: codeByUid, error: codeUidErr } = await admin
        .from('card_codes')
        .select('code, tenant_id, disabled_at')
        .eq('chip_uid', uid)
        .maybeSingle();
      if (codeUidErr) dbError('Could not look up pre-written card UID', codeUidErr);
      if (codeByUid) {
        let member = null;
        if (codeByUid.tenant_id) {
          const { data: m, error: mErr } = await admin.from('tenants').select(selectMember).eq('id', codeByUid.tenant_id).maybeSingle();
          if (mErr) dbError('Could not load card owner', mErr);
          member = m;
        }
        return {
          matchedBy: 'chip_uid',
          cardCode: codeByUid.code,
          cardCodeDisabled: Boolean(codeByUid.disabled_at),
          member,
        };
      }
    }

    for (const record of records) {
      const parsed = parseVeloxTagUrl(record);
      if (!parsed) continue;
      if (parsed.kind === 'code') {
        const { data: codeRow, error: codeErr } = await admin
          .from('card_codes')
          .select('code, tenant_id, disabled_at')
          .eq('code', parsed.value)
          .maybeSingle();
        if (codeErr) dbError('Could not look up pre-written card code', codeErr);
        if (codeRow) {
          let member = null;
          if (codeRow.tenant_id) {
            const { data: m, error: mErr } = await admin.from('tenants').select(selectMember).eq('id', codeRow.tenant_id).maybeSingle();
            if (mErr) dbError('Could not load card owner', mErr);
            member = m;
          }
          return {
            matchedBy: 'card_code',
            cardCode: codeRow.code,
            cardCodeDisabled: Boolean(codeRow.disabled_at),
            member,
          };
        }
      } else {
        const { data: bySlug, error: slugErr } = await admin.from('tenants').select(selectMember).eq('slug', parsed.value).maybeSingle();
        if (slugErr) dbError('Could not look up card address', slugErr);
        if (bySlug) {
          return { matchedBy: 'slug', cardCode: null, cardCodeDisabled: false, member: bySlug };
        }
      }
    }

    return { matchedBy: null, cardCode: null, cardCodeDisabled: false, member: null };
  });
}
