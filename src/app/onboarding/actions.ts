'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { buyerForSetup } from '@/lib/platform/card-clients';
import { logSupportAccess } from '@/lib/platform/support';
import { runAction } from '@/lib/platform/action-result';
import {
  createTenantRecord,
  getTenantForOwner,
  isPlatformAdmin,
  isSlugTaken,
  updateTenantRecord,
  type TenantWithSecret,
} from '@/lib/platform/control-plane';
import { alertOwner } from '@/lib/platform/email-alerts';
import { DEFAULT_TENANT_REGION, getProvisioningBase, getTenantDatabaseMode } from '@/lib/platform/env';
import {
  advanceProvisioning,
  toProvisioningStatus,
  upsertSubmittedCardProfile,
  type SubmittedCardDetails,
} from '@/lib/platform/provisioning';
import { createMediaUpload, setProfileMedia } from '@/lib/platform/profile-media';
import { withinSiteLimit } from '@/lib/platform/rate-limit';
import { emailRequestReceipt } from '@/lib/platform/request-receipt';
import { dispatchWebhookEvent, logAudit } from '@/lib/platform/saas';
import { ActionError, actionCardOwner, actionUser } from '@/lib/platform/session';
import { createSupportMessage } from '@/lib/platform/support-inbox';
import { isSharedTenant } from '@/lib/platform/tenant-db';
import { cardSubmissionSchema, ntag213SlugSchema, workspaceSchema } from '@/lib/validators/velox';
import type { ActionResult, ProvisioningStatus, SignedUploadTarget } from '@/types/platform';

export async function checkSlugAction(rawSlug: string, forBuyer = false): Promise<ActionResult<{ slug: string; available: boolean }>> {
  return runAction('checkSlug', async () => {
    const user = await actionUser();
    const slug = ntag213SlugSchema.parse(rawSlug);
    const mine = forBuyer ? null : await getTenantForOwner(user.id);
    const available = mine?.slug === slug || !(await isSlugTaken(slug));
    return { slug, available };
  });
}

function submissionDetailsMessage(values: z.infer<typeof cardSubmissionSchema>): string {
  const lines = [
    `Card submission (/c/${values.slug})`,
    `Name: ${values.full_name}`,
    values.business_name ? `Business: ${values.business_name}` : null,
    values.job_title ? `Role: ${values.job_title}` : null,
    values.phone ? `Phone: ${values.phone}` : null,
    values.whatsapp_number ? `WhatsApp: ${values.whatsapp_number}` : null,
    values.email ? `Card email: ${values.email}` : null,
    values.location ? `City: ${values.location}` : null,
    values.industry ? `Industry: ${values.industry}` : null,
    values.website_url ? `Website: ${values.website_url}` : null,
    values.linkedin_handle ? `LinkedIn: ${values.linkedin_handle}` : null,
    values.instagram_handle ? `Instagram: ${values.instagram_handle}` : null,
    values.upi_id ? `UPI ID: ${values.upi_id}` : null,
    values.catalog_pdf_url ? `Catalog: ${values.catalog_pdf_url}` : null,
    ...values.links.map((link) => `${link.label}: ${link.url}`),
    values.bio ? `Bio: ${values.bio}` : null,
  ].filter(Boolean);
  return lines.join('\n').slice(0, 2000);
}

async function syncPendingSubmission(
  tenant: TenantWithSecret,
  values: z.infer<typeof cardSubmissionSchema>,
  userId: string
): Promise<void> {
  const details: SubmittedCardDetails = {
    full_name: values.full_name,
    business_name: values.business_name || null,
    job_title: values.job_title || null,
    phone: values.phone || null,
    whatsapp_number: values.whatsapp_number || values.phone || null,
    email: values.email || tenant.owner_email,
    bio: values.bio || null,
    website_url: values.website_url || null,
    linkedin_handle: values.linkedin_handle || null,
    instagram_handle: values.instagram_handle || null,
    location: values.location || null,
    industry: values.industry || null,
    upi_id: values.upi_id || null,
    catalog_pdf_url: values.catalog_pdf_url || null,
    links: values.links,
  };
  if (isSharedTenant(tenant)) {
    await upsertSubmittedCardProfile(tenant, details);
    await updateTenantRecord(tenant.id, { schema_version: 'shared' });
    return;
  }
  // In dedicated / customer-owned DB modes the profile table doesn't exist yet,
  // so copy the submitted details to the founder's inbox so nothing is lost.
  const hasExtra = Boolean(
    values.bio || values.website_url || values.linkedin_handle || values.instagram_handle || values.location || values.industry || values.upi_id || values.whatsapp_number || values.catalog_pdf_url || values.links.length
  );
  if (hasExtra) {
    await createSupportMessage(
      {
        topic: 'card',
        name: values.full_name.slice(0, 80),
        email: tenant.owner_email,
        phone: values.phone || '',
        order_number: '',
        message: submissionDetailsMessage(values),
      },
      userId
    ).catch((err) => console.error('[velox] saving submission note failed:', err));
  }
}

/** `emailed` says whether a confirmation email went out for a new request. */
export async function createWorkspaceAction(input: unknown): Promise<ActionResult<ProvisioningStatus & { emailed?: boolean }>> {
  return runAction('createWorkspace', async () => {
    const user = await actionUser();
    if (!user.email) throw new ActionError('Your account needs an email address to submit your card details.');
    const values = cardSubmissionSchema.parse(input);

    const existing = await getTenantForOwner(user.id);
    if (existing) {
      if (existing.provisioning_state === 'waiting_for_owner') return toProvisioningStatus(existing);
      return toProvisioningStatus(await advanceProvisioning(existing.id));
    }

    const admin = await isPlatformAdmin(user.id);
    const dbMode = await databaseModeFor(user.id);
    // Only the founder's own card activates immediately. Every customer submission waits for founder approval.
    const tenant = await startWorkspace(user.id, user.email, values, {
      databaseMode: dbMode,
      initialState: admin && dbMode === 'shared' ? 'pending' : 'waiting_for_owner',
    });

    if (admin && dbMode === 'shared') {
      const ready = await advanceProvisioning(tenant.id);
      if (isSharedTenant(ready)) await syncPendingSubmission(ready, values, user.id);
      return toProvisioningStatus(ready);
    }

    await syncPendingSubmission(tenant, values, user.id);
    alertOwner({ title: `New card request from ${tenant.full_name}`, body: tenant.business_name, href: '/owner/clients?view=pending' });
    const [emailed] = await Promise.all([
      emailRequestReceipt(),
      logAudit({
        actorUserId: user.id,
        actorLabel: user.email,
        action: 'card_request.created',
        targetType: 'tenant',
        targetId: tenant.id,
        details: { requested_slug: tenant.slug },
      }),
      dispatchWebhookEvent('card_request.created', {
        tenant_id: tenant.id,
        full_name: tenant.full_name,
        business_name: tenant.business_name,
        owner_email: tenant.owner_email,
        requested_slug: tenant.slug,
      }).catch((err) => console.error('[velox] webhook dispatch failed:', err)),
    ]);
    revalidatePath('/owner');
    revalidatePath('/owner/clients');
    revalidatePath('/owner/support');
    return { ...toProvisioningStatus(tenant), emailed };
  });
}

/** Customers can update their submitted details while waiting for founder approval; changes sync straight to admin. */
export async function updatePendingSubmissionAction(input: unknown): Promise<ActionResult<ProvisioningStatus>> {
  return runAction('updatePendingSubmission', async () => {
    const user = await actionUser();
    const tenant = await getTenantForOwner(user.id);
    if (!tenant) throw new ActionError('No submission found yet. Fill in the form first.');
    if (tenant.provisioning_state !== 'waiting_for_owner') {
      throw new ActionError('Your card is already under management by Velox Connect. Send a change request instead.');
    }
    const values = cardSubmissionSchema.parse(input);
    if (values.slug !== tenant.slug && (await isSlugTaken(values.slug, tenant.id))) {
      throw new ActionError('That card address is already taken. Try another.');
    }
    const updated = await updateTenantRecord(tenant.id, {
      slug: values.slug,
      full_name: values.full_name,
      business_name: values.business_name || null,
      job_title: values.job_title || null,
      phone: values.phone || null,
    });
    await syncPendingSubmission(updated, values, user.id);
    revalidatePath('/onboarding');
    revalidatePath('/owner');
    revalidatePath('/owner/clients');
    revalidatePath(`/owner/clients/${tenant.id}`);
    return toProvisioningStatus(updated);
  });
}

/** The signed-in customer's own request, while it waits for approval. Nobody else's card can be reached from here. */
async function myWaitingRequest(): Promise<TenantWithSecret> {
  const user = await actionUser();
  const tenant = await getTenantForOwner(user.id);
  if (!tenant) throw new ActionError('Send your card details first, then add the photo.');
  if (tenant.provisioning_state !== 'waiting_for_owner' || !isSharedTenant(tenant)) {
    throw new ActionError('Your card is already managed by Velox Connect. Send a change request to update the photo.');
  }
  return tenant;
}

export async function createPhotoUploadAction(file: { name: string; type: string; size: number }): Promise<ActionResult<SignedUploadTarget>> {
  return runAction('createPhotoUpload', async () => {
    const tenant = await myWaitingRequest();
    if (!(await withinSiteLimit(`request-photo:${tenant.id}`, 20, 60 * 60_000))) {
      throw new ActionError('That is a lot of photos in one hour. Please try again later.');
    }
    return createMediaUpload(tenant, 'avatar', file);
  });
}

/** Puts the uploaded photo on the request; null takes it off. */
export async function savePhotoAction(path: string | null): Promise<ActionResult<{ url: string | null }>> {
  return runAction('savePhoto', async () => {
    const tenant = await myWaitingRequest();
    const profile = await setProfileMedia(tenant, 'avatar_url', path === null ? null : z.string().parse(path));
    revalidatePath('/onboarding');
    revalidatePath(`/owner/clients/${tenant.id}`);
    return { url: profile.avatar_url };
  });
}

export async function createBuyerWorkspaceAction(order: string, approvedEmail: string, input: unknown): Promise<ActionResult<string>> {
  return runAction('createBuyerWorkspace', async () => {
    const owner = await actionCardOwner();
    const buyer = await buyerForSetup(z.string().uuid().parse(order));
    if (!buyer || buyer.email !== approvedEmail) throw new ActionError('The order or buyer changed. Check the order again.');
    if (await getTenantForOwner(buyer.id)) throw new ActionError('The buyer has a profile already. Refresh the client list.');
    const values = workspaceSchema.parse(input);
    await logSupportAccess({ adminUserId: owner.id, tenantId: null, action: 'card_create', query: buyer.orderNumber });
    const dbMode = await databaseModeFor(buyer.id);
    const tenant = await startWorkspace(buyer.id, buyer.email, values, { databaseMode: dbMode });
    await advanceProvisioning(tenant.id);
    revalidatePath('/owner');
    revalidatePath('/owner/clients');
    return tenant.id;
  });
}

async function startWorkspace(
  userId: string,
  email: string,
  values: z.infer<typeof workspaceSchema>,
  options?: { databaseMode?: 'shared' | 'dedicated' | 'customer'; initialState?: 'pending' | 'waiting_for_owner' }
) {
  if (await isSlugTaken(values.slug)) throw new ActionError('That card address is already taken. Try another.');

  return createTenantRecord({
    ownerUserId: userId,
    ownerEmail: email,
    slug: values.slug,
    fullName: values.full_name,
    businessName: values.business_name || null,
    jobTitle: values.job_title || null,
    phone: values.phone || null,
    region: getProvisioningBase()?.region ?? DEFAULT_TENANT_REGION,
    databaseMode: options?.databaseMode ?? (await databaseModeFor(userId)),
    initialState: options?.initialState,
  });
}

/**
 * Members' cards go where TENANT_DATABASE_MODE says. A Velox owner's own card is Velox's own data,
 * so it always uses the shared database and works at once, with no member database to set up.
 */
async function databaseModeFor(userId: string): Promise<'shared' | 'dedicated' | 'customer'> {
  const mode = getTenantDatabaseMode();
  if (mode === 'shared') return mode;
  return (await isPlatformAdmin(userId)) ? 'shared' : mode;
}

/** Called by the onboarding screen every few seconds until the founder approves the submission. */
export async function pollWorkspaceAction(): Promise<ActionResult<ProvisioningStatus>> {
  return runAction('pollWorkspace', async () => {
    const user = await actionUser();
    const tenant = await getTenantForOwner(user.id);
    if (!tenant) throw new ActionError('No submission found. Please fill in the form again.');
    if (tenant.provisioning_state === 'waiting_for_owner') return toProvisioningStatus(tenant);
    return toProvisioningStatus(await advanceProvisioning(tenant.id));
  });
}

export async function retryWorkspaceAction(): Promise<ActionResult<ProvisioningStatus>> {
  return runAction('retryWorkspace', async () => {
    const user = await actionUser();
    const tenant = await getTenantForOwner(user.id);
    if (!tenant) throw new ActionError('No submission found. Please fill in the form again.');
    if (tenant.provisioning_state === 'waiting_for_owner') return toProvisioningStatus(tenant);
    return toProvisioningStatus(await advanceProvisioning(tenant.id, { force: true }));
  });
}
