'use server';

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { dbError, runAction } from '@/lib/platform/action-result';
import { loadPublicCard } from '@/lib/platform/cards';
import { notifyVisitorContact } from '@/lib/platform/experience';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { recordConsent } from '@/lib/platform/saas';
import { ActionError, actionTenant, getMyTenant, getSessionUser } from '@/lib/platform/session';
import { getTenantDb, getTenantUploadTarget } from '@/lib/platform/tenant-db';
import {
  ALLOWED_CATALOG_MIME_TYPES,
  connectionDropSchema,
  RECEIVED_CATALOG_MAX_BYTES,
  safeFileName,
} from '@/lib/validators/velox';
import type { ActionResult, SignedUploadTarget } from '@/types/platform';

const LEAD_BUCKET = 'received-catalogs';
const LEAD_PATH_PATTERN = /^leads\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,80}$/;

async function requireLiveCard(slug: string) {
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') {
    throw new ActionError(card.status === 'unavailable' ? 'This card is temporarily unavailable.' : 'This card no longer exists.');
  }
  return card;
}

const uploadRequestSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(ALLOWED_CATALOG_MIME_TYPES, {
    errorMap: () => ({ message: 'Only PDF, PNG, JPEG, or WEBP brochures are allowed.' }),
  }),
  size: z.number().int().positive().max(RECEIVED_CATALOG_MAX_BYTES, 'Uploaded brochure exceeds the 15 MB limit.'),
});

/** Step 1 of sharing a brochure: a one-time upload slot in the card owner's private storage. */
export async function createLeadUploadAction(
  slug: string,
  file: { name: string; type: string; size: number }
): Promise<ActionResult<SignedUploadTarget>> {
  return runAction('createLeadUpload', async () => {
    // Generous: at events many visitors share one Wi-Fi or mobile-carrier IP address.
    await enforceRateLimit(`lead-upload:${slug}`, 30, 10 * 60_000);
    const meta = uploadRequestSchema.parse(file);
    const card = await requireLiveCard(slug);
    const path = `leads/${randomUUID()}/${safeFileName(meta.name)}`;
    const { data, error } = await getTenantDb(card.tenant).storage.from(LEAD_BUCKET).createSignedUploadUrl(path);
    if (error || !data) dbError('Could not prepare the upload', error);
    return {
      ...getTenantUploadTarget(card.tenant),
      bucket: LEAD_BUCKET,
      path,
      uploadPath: data.path,
      token: data.token,
    };
  });
}

/** Step 2: save the visitor's details (and brochure path) as a lead in the card owner's database. */
export async function submitLeadAction(
  slug: string,
  input: {
    customer_name: string;
    customer_phone: string;
    customer_email?: string;
    company_name?: string;
    catalog_url?: string;
    notes?: string;
    catalog_storage_path?: string | null;
    website?: string;
  }
): Promise<ActionResult> {
  return runAction('submitLead', async () => {
    // Bots fill the hidden "website" field; people never see it.
    if (input.website) return undefined;
    await enforceRateLimit(`lead:${slug}`, 30, 10 * 60_000);

    const values = connectionDropSchema.parse(input);
    const storagePath = input.catalog_storage_path || null;
    if (storagePath && !LEAD_PATH_PATTERN.test(storagePath)) {
      throw new ActionError('The brochure upload is invalid. Please attach it again.');
    }
    const card = await requireLiveCard(slug);

    // A signed-in Velox member is recorded with their own card address.
    const viewerTenant = (await getSessionUser()) ? await getMyTenant() : null;
    const visitorSlug =
      viewerTenant?.provisioning_state === 'active' && viewerTenant.id !== card.tenant.id ? viewerTenant.slug : null;

    const { error } = await getTenantDb(card.tenant).from('connections').insert({
      vendor_id: card.tenant.owner_user_id,
      customer_name: values.customer_name,
      customer_phone: values.customer_phone,
      customer_email: values.customer_email || null,
      company_name: values.company_name || null,
      catalog_url: values.catalog_url || null,
      catalog_storage_path: storagePath,
      notes: values.notes || null,
      visitor_slug: visitorSlug,
    });
    if (error) dbError('Could not send your details', error);
    await notifyVisitorContact(card.tenant, {
      kind: 'lead',
      name: values.customer_name,
      detail: [values.company_name, values.customer_phone, storagePath ? 'sent a brochure' : ''].filter(Boolean).join(' · '),
    });
    await recordConsent({
      tenantId: card.tenant.id,
      subjectEmail: values.customer_email || null,
      subjectPhone: values.customer_phone || null,
      purpose: 'lead_exchange',
      granted: true,
    }).catch(() => undefined);
    return undefined;
  });
}

export interface ViewerContext {
  signedIn: boolean;
  hasWorkspace: boolean;
  isOwner: boolean;
  saved: boolean;
  prefill: { name: string; phone: string; email: string; company: string } | null;
}

/** Lets a signed-in member's card page prefill "Connect back" and offer "Save to my contacts". */
export async function getViewerContextAction(slug: string): Promise<ActionResult<ViewerContext>> {
  return runAction('viewerContext', async () => {
    const empty: ViewerContext = { signedIn: false, hasWorkspace: false, isOwner: false, saved: false, prefill: null };
    if (!(await getSessionUser())) return empty;
    const tenant = await getMyTenant();
    if (!tenant || tenant.provisioning_state !== 'active') return { ...empty, signedIn: true };

    const normalized = slug.trim().toLowerCase();
    const isOwner = tenant.slug === normalized;
    const db = getTenantDb(tenant);
    const [{ data: me }, savedResult] = await Promise.all([
      db
        .from('profiles')
        .select('full_name, business_name, phone, whatsapp_number, email')
        .eq('id', tenant.owner_user_id)
        .maybeSingle(),
      isOwner
        ? Promise.resolve({ data: null })
        : db.from('saved_contacts').select('id').eq('owner_id', tenant.owner_user_id).eq('slug', normalized).maybeSingle(),
    ]);

    return {
      signedIn: true,
      hasWorkspace: true,
      isOwner,
      saved: Boolean(savedResult.data),
      prefill: me
        ? {
            name: me.full_name ?? '',
            phone: me.whatsapp_number || me.phone || '',
            email: me.email ?? '',
            company: me.business_name ?? '',
          }
        : null,
    };
  });
}

/** Copies a card's public details into the signed-in member's own saved contacts with category tag. */
export async function saveCardToContactsAction(
  slug: string,
  category?: 'friend' | 'client' | 'customer' | 'founder' | 'other'
): Promise<ActionResult> {
  return runAction('saveCardToContacts', async () => {
    const { tenant } = await actionTenant();
    const card = await requireLiveCard(slug);
    if (card.tenant.id === tenant.id) throw new ActionError('This is your own card.');
    const profile = card.profile;
    const validCategory = z
      .enum(['friend', 'client', 'customer', 'founder', 'other'])
      .optional()
      .parse(category) ?? 'founder';

    const row: Record<string, unknown> = {
      owner_id: tenant.owner_user_id,
      slug: profile.slug,
      full_name: profile.full_name,
      business_name: profile.business_name,
      job_title: profile.job_title,
      phone: profile.phone || profile.whatsapp_number,
      email: profile.email,
      website_url: profile.website_url,
      location: profile.location,
    };
    if (tenant.database_mode === 'shared') row.category = validCategory;

    const { error } = await getTenantDb(tenant)
      .from('saved_contacts')
      .upsert(row, { onConflict: 'owner_id,slug' });
    if (error) dbError('Could not save this contact', error);
    return undefined;
  });
}
