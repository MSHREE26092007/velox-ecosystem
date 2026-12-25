'use server';

import { z } from 'zod';
import { buyerForSetup } from '@/lib/platform/card-clients';
import { logSupportAccess } from '@/lib/platform/support';
import { runAction } from '@/lib/platform/action-result';
import { createTenantRecord, getTenantForOwner, isPlatformAdmin, isSlugTaken } from '@/lib/platform/control-plane';
import { DEFAULT_TENANT_REGION, getProvisioningBase, getTenantDatabaseMode } from '@/lib/platform/env';
import { advanceProvisioning, toProvisioningStatus } from '@/lib/platform/provisioning';
import { ActionError, actionCardOwner, actionUser } from '@/lib/platform/session';
import { ntag213SlugSchema, workspaceSchema } from '@/lib/validators/velox';
import type { ActionResult, ProvisioningStatus } from '@/types/platform';

export async function checkSlugAction(rawSlug: string, forBuyer = false): Promise<ActionResult<{ slug: string; available: boolean }>> {
  return runAction('checkSlug', async () => {
    const user = await actionUser();
    const slug = ntag213SlugSchema.parse(rawSlug);
    const mine = forBuyer ? null : await getTenantForOwner(user.id);
    const available = mine?.slug === slug || !(await isSlugTaken(slug));
    return { slug, available };
  });
}

export async function createWorkspaceAction(input: unknown): Promise<ActionResult<ProvisioningStatus>> {
  return runAction('createWorkspace', async () => {
    const user = await actionUser();
    if (!user.email) throw new ActionError('Your account needs an email address to create a workspace.');
    const values = workspaceSchema.parse(input);

    const existing = await getTenantForOwner(user.id);
    if (existing) return toProvisioningStatus(await advanceProvisioning(existing.id));
    const tenant = await startWorkspace(user.id, user.email, values);
    return toProvisioningStatus(await advanceProvisioning(tenant.id));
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
    const tenant = await startWorkspace(buyer.id, buyer.email, values);
    await advanceProvisioning(tenant.id);
    return tenant.id;
  });
}

async function startWorkspace(userId: string, email: string, values: z.infer<typeof workspaceSchema>) {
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
    databaseMode: await databaseModeFor(userId),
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

/** Called by the onboarding screen every few seconds until the workspace is ready. */
export async function pollWorkspaceAction(): Promise<ActionResult<ProvisioningStatus>> {
  return runAction('pollWorkspace', async () => {
    const user = await actionUser();
    const tenant = await getTenantForOwner(user.id);
    if (!tenant) throw new ActionError('No workspace found. Please fill in the form again.');
    return toProvisioningStatus(await advanceProvisioning(tenant.id));
  });
}

export async function retryWorkspaceAction(): Promise<ActionResult<ProvisioningStatus>> {
  return runAction('retryWorkspace', async () => {
    const user = await actionUser();
    const tenant = await getTenantForOwner(user.id);
    if (!tenant) throw new ActionError('No workspace found. Please fill in the form again.');
    return toProvisioningStatus(await advanceProvisioning(tenant.id, { force: true }));
  });
}
