'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getTenantById } from '@/lib/platform/control-plane';
import { connectCustomerDatabase, moveWaitingMemberToShared, refreshTenantUsage, saveCardDetails } from '@/lib/platform/customer-db';
import { ActionError, actionCardOwner, actionPlatformAdmin } from '@/lib/platform/session';
import { logSupportAccess } from '@/lib/platform/support';
import type { ActionResult } from '@/types/platform';

const tenantIdSchema = z.string().uuid('Invalid member id.');

const connectSchema = z.object({
  project: z.string().trim().min(10, 'Paste the project URL.').max(300),
  publishableKey: z.string().trim().min(20, 'Paste the publishable key.').max(2000),
  secretKey: z.string().trim().min(20, 'Paste the secret key.').max(2000),
});

const cardDetailsSchema = z.object({
  card_model: z
    .string()
    .trim()
    .max(80, 'Keep the card model under 80 characters.')
    .transform((value) => value || null),
  card_given_on: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '2020-01-01' && value <= '2100-12-31'), 'Pick the date the card was given.')
    .transform((value) => value || null),
  owner_note: z
    .string()
    .trim()
    .max(500, 'Keep the note under 500 characters.')
    .transform((value) => value || null),
});

async function loadTenant(id: string) {
  const tenant = await getTenantById(tenantIdSchema.parse(id));
  if (!tenant) throw new ActionError('Member not found.');
  return tenant;
}

function refresh(tenantId: string) {
  revalidatePath(`/owner/t/${tenantId}`);
  revalidatePath('/owner');
}

/** Connects a member's own Supabase project (or replaces its keys) and switches the member on. */
export async function ownerConnectDatabaseAction(
  tenantId: string,
  input: unknown
): Promise<ActionResult<{ state: string; installedByVelox: boolean }>> {
  return runAction('ownerConnectDatabase', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    const values = connectSchema.parse(input);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'database_connect' });
    const result = await connectCustomerDatabase(tenant.id, values);
    refresh(tenant.id);
    return { state: result.tenant.provisioning_state, installedByVelox: result.installedByVelox };
  });
}

/** Reads the member's current database and file sizes. */
export async function ownerCheckUsageAction(tenantId: string): Promise<ActionResult<{ error: string | null }>> {
  return runAction('ownerCheckUsage', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'usage_check' });
    const updated = await refreshTenantUsage(tenant);
    refresh(tenant.id);
    return { error: updated.database_check_error };
  });
}

/** A member still waiting for their own database goes into the shared Velox database instead. */
export async function ownerUseSharedDatabaseAction(tenantId: string): Promise<ActionResult<string>> {
  return runAction('ownerUseSharedDatabase', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'database_shared' });
    const updated = await moveWaitingMemberToShared(tenant.id);
    refresh(tenant.id);
    return updated.provisioning_state;
  });
}

/** The owner's private record of the member's card: model, date given and a note. */
export async function ownerSaveCardDetailsAction(tenantId: string, input: unknown): Promise<ActionResult<null>> {
  return runAction('ownerSaveCardDetails', async () => {
    const admin = await actionCardOwner();
    const tenant = await loadTenant(tenantId);
    const values = cardDetailsSchema.parse(input);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'card_details' });
    await saveCardDetails(tenant.id, values);
    refresh(tenant.id);
    revalidatePath('/owner/clients');
    revalidatePath(`/owner/clients/${tenant.id}`);
    return null;
  });
}
