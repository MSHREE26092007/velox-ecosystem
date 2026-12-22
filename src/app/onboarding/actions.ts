'use server';

import { runAction } from '@/lib/platform/action-result';
import { createTenantRecord, getTenantForOwner, isPlatformAdmin, isSlugTaken } from '@/lib/platform/control-plane';
import { DEFAULT_TENANT_REGION, getProvisioningBase, getTenantDatabaseMode } from '@/lib/platform/env';
import { advanceProvisioning, toProvisioningStatus } from '@/lib/platform/provisioning';
import { ActionError, actionUser } from '@/lib/platform/session';
import { ntag213SlugSchema, workspaceSchema } from '@/lib/validators/velox';
import type { ActionResult, ProvisioningStatus } from '@/types/platform';

export async function checkSlugAction(rawSlug: string): Promise<ActionResult<{ slug: string; available: boolean }>> {
  return runAction('checkSlug', async () => {
    const user = await actionUser();
    const slug = ntag213SlugSchema.parse(rawSlug);
    const mine = await getTenantForOwner(user.id);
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
    if (await isSlugTaken(values.slug)) throw new ActionError('That card address is already taken. Try another.');

    const tenant = await createTenantRecord({
      ownerUserId: user.id,
      ownerEmail: user.email,
      slug: values.slug,
      fullName: values.full_name,
      businessName: values.business_name || null,
      jobTitle: values.job_title || null,
      phone: values.phone || null,
      region: getProvisioningBase()?.region ?? DEFAULT_TENANT_REGION,
      databaseMode: await databaseModeFor(user.id),
    });
    return toProvisioningStatus(await advanceProvisioning(tenant.id));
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
