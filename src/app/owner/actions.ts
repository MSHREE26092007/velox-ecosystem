'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getTenantById, updateTenantRecord } from '@/lib/platform/control-plane';
import { advanceProvisioning, applySchemaUpdates, retryFailedProvisioning } from '@/lib/platform/provisioning';
import { ActionError, actionPlatformAdmin } from '@/lib/platform/session';
import {
  deepSearchAllTenants,
  logSupportAccess,
  searchOneTenant,
  type DeepSearchHit,
  type SupportSearchResult,
} from '@/lib/platform/support';
import type { ActionResult } from '@/types/platform';

const tenantIdSchema = z.string().uuid('Invalid customer id.');
const querySchema = z.string().trim().min(2, 'Type at least 2 characters.').max(120);

async function loadTenant(id: string) {
  const tenant = await getTenantById(tenantIdSchema.parse(id));
  if (!tenant) throw new ActionError('Customer not found.');
  return tenant;
}

export async function ownerContinueSetupAction(tenantId: string): Promise<ActionResult<string>> {
  return runAction('ownerContinueSetup', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'setup_continue' });
    const result = await advanceProvisioning(tenant.id, { force: true, budgetMs: 15_000 });
    revalidatePath(`/owner/t/${tenant.id}`);
    return result.provisioning_state;
  });
}

export async function ownerRetryFailedAction(tenantId: string, mode: 'recheck' | 'new_project'): Promise<ActionResult<string>> {
  return runAction('ownerRetryFailed', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    const retryMode = z.enum(['recheck', 'new_project']).parse(mode);
    await logSupportAccess({
      adminUserId: admin.id,
      tenantId: tenant.id,
      action: retryMode === 'new_project' ? 'setup_new_project' : 'setup_recheck',
    });
    const result = await retryFailedProvisioning(tenant.id, retryMode);
    revalidatePath(`/owner/t/${tenant.id}`);
    return result.provisioning_state;
  });
}

export async function ownerApplySchemaAction(tenantId: string): Promise<ActionResult<string | null>> {
  return runAction('ownerApplySchema', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'schema_update' });
    const result = await applySchemaUpdates(tenant.id);
    revalidatePath(`/owner/t/${tenant.id}`);
    return result.schema_version;
  });
}

export async function ownerSetSuspendedAction(tenantId: string, suspended: boolean): Promise<ActionResult<string>> {
  return runAction('ownerSetSuspended', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    if (suspended && tenant.provisioning_state !== 'active') throw new ActionError('Only active workspaces can be suspended.');
    if (!suspended && tenant.provisioning_state !== 'suspended') throw new ActionError('This workspace is not suspended.');
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: suspended ? 'suspend' : 'reactivate' });
    const updated = await updateTenantRecord(tenant.id, { provisioning_state: suspended ? 'suspended' : 'active' });
    revalidatePath(`/owner/t/${tenant.id}`);
    return updated.provisioning_state;
  });
}

/** Searches inside one customer's own database (recorded in the support log). */
export async function ownerTenantSearchAction(tenantId: string, query: string): Promise<ActionResult<SupportSearchResult>> {
  return runAction('ownerTenantSearch', async () => {
    const admin = await actionPlatformAdmin();
    const tenant = await loadTenant(tenantId);
    if (tenant.provisioning_state !== 'active' && tenant.provisioning_state !== 'suspended') {
      throw new ActionError('This workspace has no database yet.');
    }
    const q = querySchema.parse(query);
    await logSupportAccess({ adminUserId: admin.id, tenantId: tenant.id, action: 'tenant_search', query: q });
    return searchOneTenant(tenant, q);
  });
}

/** Searches every active customer database at once (recorded in the support log). */
export async function ownerDeepSearchAction(query: string): Promise<ActionResult<DeepSearchHit[]>> {
  return runAction('ownerDeepSearch', async () => {
    const admin = await actionPlatformAdmin();
    const q = querySchema.parse(query);
    await logSupportAccess({ adminUserId: admin.id, tenantId: null, action: 'deep_search', query: q });
    return deepSearchAllTenants(q);
  });
}
