import type { CardLink } from '@/lib/card-links';
import {
  claimProvisioningLease,
  connectionOf,
  getTenantById,
  releaseProvisioningLease,
  renewProvisioningLease,
  updateTenantRecord,
  updateTenantRecordIf,
  type ProvisioningLease,
  type TenantPatch,
  type TenantWithSecret,
} from '@/lib/platform/control-plane';
import { encryptSecret, generateDatabasePassword } from '@/lib/platform/crypto';
import { tenantProjectUrl, type ProvisioningEnv } from '@/lib/platform/env';
import { loadProvisioningEnv } from '@/lib/platform/platform-settings';
import {
  createManagementClient,
  ManagementApiError,
  type ManagementApiKey,
  type ManagementClient,
} from '@/lib/platform/management-api';
import { ActionError } from '@/lib/platform/session';
import { getTenantDb, isCustomerOwned, isSharedTenant } from '@/lib/platform/tenant-db';
import { loadTenantMigrations } from '@/lib/platform/tenant-schema';
import type { ProvisioningState, ProvisioningStatus } from '@/types/platform';

// Shared members (the default) need no project: their card profile is created in
// the central project and they are active right away.
//
// Members with a database of their own account wait in 'waiting_for_owner' until the
// owner connects it from the owner console (src/lib/platform/customer-db.ts).
//
// Dedicated members get their own Supabase project, step by step:
//   pending -> creating_project -> waiting_for_project -> applying_schema
//           -> storing_keys -> seeding -> active
// Every call does as much as it can within a short time budget and then
// returns; the onboarding page and the owner console call it again until the
// workspace is active. A lease in the control plane keeps two requests from
// running the same customer at once, and every step is safe to repeat. A request frees only the
// lease it took, so one that ran past its lease never frees the lease of the request that took over.

export const MAX_AUTOMATIC_ATTEMPTS = 6;
const LEASE_SECONDS = 60;
const BUSY = 'This member is busy with another setup step. Try again in a minute.';
const DEFAULT_BUDGET_MS = 8_000;

const SETUP_ORDER: ProvisioningState[] = [
  'pending',
  'creating_project',
  'waiting_for_project',
  'applying_schema',
  'storing_keys',
  'seeding',
  'active',
];
const TERMINAL_PROJECT_STATUSES = new Set(['INIT_FAILED', 'REMOVED', 'RESTORE_FAILED', 'PAUSE_FAILED']);

export function setupProgress(state: ProvisioningState): number {
  const index = SETUP_ORDER.indexOf(state);
  return index < 0 ? 0 : index / (SETUP_ORDER.length - 1);
}

export function projectNameFor(tenant: Pick<TenantWithSecret, 'slug' | 'id'>, attempt = 0): string {
  const base = `velox-${tenant.slug}-${tenant.id.slice(0, 8)}`;
  return attempt > 0 ? `${base}-${attempt + 1}` : base;
}

export function toProvisioningStatus(tenant: TenantWithSecret): ProvisioningStatus {
  return {
    state: tenant.provisioning_state,
    error: tenant.provisioning_error,
    stalled: tenant.provisioning_attempts >= MAX_AUTOMATIC_ATTEMPTS,
    slug: tenant.slug,
    shared: isSharedTenant(tenant),
    ownDatabase: isCustomerOwned(tenant),
  };
}

function isSettled(tenant: TenantWithSecret): boolean {
  return tenant.provisioning_state === 'active' || tenant.provisioning_state === 'failed' || tenant.provisioning_state === 'suspended';
}

function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 500);
}

function requireRef(tenant: TenantWithSecret): string {
  if (!tenant.project_ref) throw new Error('The customer project has not been created yet.');
  return tenant.project_ref;
}

/** Whether the saved Supabase access token can manage this project (its owner gave it access). */
export async function canManageProject(env: ProvisioningEnv, ref: string): Promise<boolean> {
  try {
    await createManagementClient(env).getProject(ref);
    return true;
  } catch (error) {
    if (error instanceof ManagementApiError && [401, 403, 404].includes(error.status)) return false;
    throw error;
  }
}

function usableKey(key: ManagementApiKey | undefined): key is ManagementApiKey & { api_key: string } {
  return Boolean(key?.api_key && /^[A-Za-z0-9._-]{20,}$/.test(key.api_key));
}

type StepResult = { waiting: boolean; patch: TenantPatch };

/**
 * Creates the member's card profile from what they typed at sign-up (safe to repeat: a profile that is
 * already there keeps what it holds). In a member's own database an existing profile is touched first,
 * which changes its updated_at, so a late removal of an older copy no longer matches it
 * (removeCardProfileCopy).
 */
export async function seedCardProfile(tenant: TenantWithSecret): Promise<void> {
  const db = getTenantDb(tenant);
  if (isCustomerOwned(tenant)) {
    // The profile's update trigger sets updated_at to the database's own time.
    const touched = await db.from('profiles').update({ updated_at: new Date().toISOString() }).eq('id', tenant.owner_user_id);
    if (touched.error) throw new Error(`Could not prepare the card profile: ${touched.error.message}`);
  }
  const { error } = await db.from('profiles').upsert(
    {
      id: tenant.owner_user_id,
      slug: tenant.slug,
      full_name: tenant.full_name,
      business_name: tenant.business_name,
      job_title: tenant.job_title,
      phone: tenant.phone,
      whatsapp_number: tenant.phone,
      email: tenant.owner_email,
      card_uid: tenant.card_uid,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );
  if (error) throw new Error(`Could not prepare the card profile: ${error.message}`);
}

export interface SubmittedCardDetails {
  full_name: string;
  business_name?: string | null;
  job_title?: string | null;
  phone?: string | null;
  whatsapp_number?: string | null;
  email?: string | null;
  bio?: string | null;
  website_url?: string | null;
  linkedin_handle?: string | null;
  instagram_handle?: string | null;
  location?: string | null;
  industry?: string | null;
  upi_id?: string | null;
  catalog_pdf_url?: string | null;
  links?: CardLink[];
}

/** Saves a customer's submitted card details into their profile row while awaiting founder approval. */
export async function upsertSubmittedCardProfile(
  tenant: TenantWithSecret,
  details: SubmittedCardDetails
): Promise<void> {
  const db = getTenantDb(tenant);
  const { error } = await db.from('profiles').upsert(
    {
      id: tenant.owner_user_id,
      slug: tenant.slug,
      full_name: details.full_name,
      business_name: details.business_name || null,
      job_title: details.job_title || null,
      phone: details.phone || null,
      whatsapp_number: details.whatsapp_number || details.phone || null,
      email: details.email || tenant.owner_email,
      bio: details.bio || null,
      website_url: details.website_url || null,
      linkedin_handle: details.linkedin_handle || null,
      instagram_handle: details.instagram_handle || null,
      location: details.location || null,
      industry: details.industry || null,
      upi_id: details.upi_id || null,
      catalog_pdf_url: details.catalog_pdf_url || null,
      links: details.links ?? [],
      card_uid: tenant.card_uid,
    },
    { onConflict: 'id' }
  );
  if (error) throw new Error(`Could not save submitted card details: ${error.message}`);
}

/** Frees the lease if this request still holds it. Returns the latest record, or null. Never throws. */
async function releaseLease(lease: ProvisioningLease): Promise<TenantWithSecret | null> {
  try {
    return await releaseProvisioningLease(lease);
  } catch (error) {
    console.error(`[velox] could not release provisioning lease for ${lease.tenant.id}:`, messageOf(error));
    return null;
  }
}

/**
 * Makes sure this request holds the member's lease for the next LEASE_SECONDS: renews it, or takes it
 * again if it ran out and nobody else holds it now. Returns the member's latest record, or null when
 * another request holds the lease.
 */
async function holdLease(lease: ProvisioningLease): Promise<TenantWithSecret | null> {
  const renewed = await renewProvisioningLease(lease, LEASE_SECONDS);
  if (renewed) return renewed;
  const claimed = await claimProvisioningLease(lease.tenant.id, LEASE_SECONDS);
  if (!claimed) return null;
  lease.lockedUntil = claimed.lockedUntil;
  return claimed.tenant;
}

/**
 * Runs `task` while holding the member's provisioning lease, so it never overlaps another setup
 * step for that member (another connection, the member's own setup page, installing updates).
 */
export async function withProvisioningLease<T>(tenantId: string, task: (lease: ProvisioningLease) => Promise<T>): Promise<T> {
  const lease = await claimProvisioningLease(tenantId, LEASE_SECONDS);
  if (!lease) throw new ActionError(BUSY);
  try {
    return await task(lease);
  } finally {
    await releaseLease(lease);
  }
}

/**
 * Best effort: deletes the card profile published in a project this member no longer uses, while this
 * request holds the member's lease (renewed just before) and only if the project is not in use. If
 * another request holds the lease, the copy stays.
 *
 * Any step here can run late: an answer about the lease can be slow, the request can pause, and a delete
 * that gets no answer may still run in that project after it is connected again. So:
 * - the copy's updated_at is read, and the delete names that exact copy. Connecting a project touches the
 *   profile first (seedCardProfile), and the member's own edits change updated_at too, so a delete that
 *   runs late finds nothing to remove;
 * - after the read, the lease must still be this request's, unchanged since it was renewed (no taking it
 *   back here). Then no other request can have connected the project again before the read, so the read
 *   saw the old copy and not a card that is back in use.
 */
export async function removeCardProfileCopy(stale: TenantWithSecret, lease: ProvisioningLease): Promise<void> {
  try {
    const current = await holdLease(lease);
    if (!current) {
      console.warn(`[velox] left ${stale.id}'s card profile in project ${stale.project_ref}: another setup step holds the lease`);
      return;
    }
    if (current.project_ref === stale.project_ref) return;
    const db = getTenantDb(stale);
    const { data, error: readError } = await db.from('profiles').select('updated_at').eq('id', stale.owner_user_id).maybeSingle();
    if (readError) throw new Error(readError.message);
    const copy = data as { updated_at: string } | null;
    if (!copy) return;
    const still = await renewProvisioningLease(lease, LEASE_SECONDS);
    if (!still || still.project_ref === stale.project_ref) {
      console.warn(`[velox] left ${stale.id}'s card profile in project ${stale.project_ref}: the lease changed hands during the clean-up`);
      return;
    }
    const { error } = await db.from('profiles').delete().eq('id', stale.owner_user_id).eq('updated_at', copy.updated_at);
    if (error) throw new Error(error.message);
  } catch (error) {
    console.warn(`[velox] could not remove ${stale.id}'s card profile from project ${stale.project_ref}:`, messageOf(error));
  }
}

/** Shared members: create the card profile and go live, no Supabase project needed. */
async function advanceSharedProvisioning(current: TenantWithSecret): Promise<TenantWithSecret> {
  const lease = await claimProvisioningLease(current.id, LEASE_SECONDS);
  if (!lease) return current;
  let tenant = lease.tenant;
  try {
    await seedCardProfile(tenant);
    tenant = await updateTenantRecord(tenant.id, {
      provisioning_state: 'active',
      provisioning_error: null,
      provisioning_attempts: 0,
      schema_version: 'shared',
      activated_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[velox] setting up shared workspace ${tenant.id} failed:`, messageOf(error));
    tenant = await updateTenantRecord(tenant.id, {
      provisioning_error: messageOf(error),
      provisioning_attempts: tenant.provisioning_attempts + 1,
    });
  } finally {
    tenant = (await releaseLease(lease)) ?? tenant;
  }
  return tenant;
}

export async function applyMissingMigrations(api: ManagementClient, ref: string): Promise<string> {
  const migrations = await loadTenantMigrations();
  const applied = new Set((await api.listMigrations(ref)).map((migration) => migration.name).filter(Boolean));
  for (const migration of migrations) {
    if (applied.has(migration.name)) continue;
    try {
      await api.applyMigration(ref, migration);
    } catch (error) {
      // Older API deployments without the migrations endpoint: run the SQL directly.
      // Every migration is written to be safe to run twice.
      if (error instanceof ManagementApiError && error.status === 404) {
        await api.runSql(ref, migration.query);
      } else {
        throw error;
      }
    }
  }
  return migrations[migrations.length - 1].name;
}

async function runStep(tenant: TenantWithSecret, api: ManagementClient, env: ProvisioningEnv): Promise<StepResult> {
  switch (tenant.provisioning_state) {
    case 'pending':
      return {
        waiting: false,
        patch: { provisioning_state: 'creating_project', project_name: tenant.project_name ?? projectNameFor(tenant) },
      };

    case 'creating_project': {
      const name = tenant.project_name ?? projectNameFor(tenant);
      // Looking the name up first makes a retry after a timeout reuse the project instead of creating a second one.
      const project =
        (await api.findProjectByName(name)) ??
        (await api.createProject({
          name,
          dbPass: generateDatabasePassword(),
          region: tenant.project_region || env.region,
        }));
      return {
        waiting: false,
        patch: {
          project_name: name,
          project_ref: project.ref,
          project_url: tenantProjectUrl(project.ref),
          project_status: project.status,
          provisioning_state: 'waiting_for_project',
        },
      };
    }

    case 'waiting_for_project': {
      const project = await api.getProject(requireRef(tenant));
      if (project.status === 'ACTIVE_HEALTHY') {
        return { waiting: false, patch: { project_status: project.status, provisioning_state: 'applying_schema' } };
      }
      if (TERMINAL_PROJECT_STATUSES.has(project.status)) {
        return {
          waiting: true,
          patch: {
            project_status: project.status,
            provisioning_state: 'failed',
            provisioning_error: `Supabase reported the customer project as ${project.status}.`,
          },
        };
      }
      if (project.status === 'INACTIVE') {
        return {
          waiting: true,
          patch: {
            project_status: project.status,
            provisioning_state: 'failed',
            provisioning_error: 'The customer project is paused. Restore it in the Supabase dashboard, then retry.',
          },
        };
      }
      return { waiting: true, patch: { project_status: project.status } };
    }

    case 'applying_schema': {
      const version = await applyMissingMigrations(api, requireRef(tenant));
      return { waiting: false, patch: { schema_version: version, provisioning_state: 'storing_keys' } };
    }

    case 'storing_keys': {
      const ref = requireRef(tenant);
      const keys = await api.listApiKeys(ref);
      let secret =
        keys.find((key) => key.type === 'secret' && usableKey(key)) ??
        keys.find((key) => key.type === 'legacy' && key.name === 'service_role' && usableKey(key));
      if (!secret) {
        secret = await api.createApiKey(ref, {
          type: 'secret',
          name: 'velox_server',
          description: 'Velox Connect server access',
        });
      }
      let publishable =
        keys.find((key) => key.type === 'publishable' && usableKey(key)) ??
        keys.find((key) => key.type === 'legacy' && key.name === 'anon' && usableKey(key));
      if (!publishable) {
        publishable = await api.createApiKey(ref, {
          type: 'publishable',
          name: 'velox_browser',
          description: 'Velox Connect signed uploads',
        });
      }
      if (!usableKey(secret) || !usableKey(publishable)) {
        throw new Error('Supabase did not return usable API keys for the customer project.');
      }
      return {
        waiting: false,
        patch: {
          secret_key_ciphertext: encryptSecret(secret.api_key, tenant.id),
          publishable_key: publishable.api_key,
          provisioning_state: 'seeding',
        },
      };
    }

    case 'seeding': {
      await seedCardProfile(tenant);
      return { waiting: false, patch: { provisioning_state: 'active', activated_at: new Date().toISOString() } };
    }

    default:
      return { waiting: true, patch: {} };
  }
}

/**
 * Members with a database of their own: nothing happens until the owner connects it. A connection
 * that stopped while publishing the card is finished here.
 */
async function advanceCustomerOwnedProvisioning(current: TenantWithSecret): Promise<TenantWithSecret> {
  if (current.provisioning_state === 'pending') {
    // Only while still pending: a slow request must not undo the owner connecting the member,
    // or a move to the shared database.
    return (
      (await updateTenantRecordIf(
        current.id,
        { provisioning_state: 'pending', database_owner: 'customer' },
        { provisioning_state: 'waiting_for_owner', provisioning_error: null }
      )) ??
      (await getTenantById(current.id)) ??
      current
    );
  }
  if (current.provisioning_state !== 'seeding') return current;
  const lease = await claimProvisioningLease(current.id, LEASE_SECONDS);
  if (!lease) return current;
  const tried = lease.tenant;
  let tenant = tried;
  try {
    // The owner console may have switched on the member, or saved another project, before the lease was taken.
    if (tried.provisioning_state === 'seeding') {
      await seedCardProfile(tried);
      // Switch the card on only while the member still uses the project just published.
      tenant =
        (await updateTenantRecordIf(
          tried.id,
          { provisioning_state: 'seeding', ...connectionOf(tried) },
          { provisioning_state: 'active', provisioning_error: null, provisioning_attempts: 0, activated_at: new Date().toISOString() }
        )) ??
        (await getTenantById(tried.id)) ??
        tried;
      if (tenant.project_ref !== tried.project_ref) await removeCardProfileCopy(tried, lease);
    }
  } catch (error) {
    console.error(`[velox] publishing the card in ${tried.id}'s own database failed:`, messageOf(error));
    // Count the failure only against the connection that was tried.
    tenant =
      (await updateTenantRecordIf(
        tried.id,
        { provisioning_state: 'seeding', ...connectionOf(tried) },
        { provisioning_error: messageOf(error), provisioning_attempts: tried.provisioning_attempts + 1 }
      )) ??
      (await getTenantById(tried.id)) ??
      tried;
  } finally {
    tenant = (await releaseLease(lease)) ?? tenant;
  }
  return tenant;
}

/**
 * Moves a customer's workspace setup forward. Returns the latest record.
 * `force` retries even after repeated failures (a person pressed "Try again").
 */
export async function advanceProvisioning(
  tenantId: string,
  options: { force?: boolean; budgetMs?: number } = {}
): Promise<TenantWithSecret> {
  const current = await getTenantById(tenantId);
  if (!current) throw new Error('Workspace not found.');
  if (isSettled(current)) return current;
  // Submissions awaiting founder approval must never auto-activate through polling or retries.
  if (current.provisioning_state === 'waiting_for_owner') return current;
  if (!options.force && current.provisioning_attempts >= MAX_AUTOMATIC_ATTEMPTS) return current;
  if (isSharedTenant(current)) return advanceSharedProvisioning(current);
  if (isCustomerOwned(current)) return advanceCustomerOwnedProvisioning(current);

  const env = await loadProvisioningEnv();
  if (!env) {
    if (current.provisioning_error) return current;
    return updateTenantRecord(current.id, {
      provisioning_error: 'Waiting for the Velox team to finish platform setup (Supabase access token and organization).',
    });
  }

  const lease = await claimProvisioningLease(tenantId, LEASE_SECONDS);
  if (!lease) return current;
  let tenant = lease.tenant;

  const api = createManagementClient(env);
  const deadline = Date.now() + (options.budgetMs ?? DEFAULT_BUDGET_MS);
  try {
    while (!isSettled(tenant) && Date.now() < deadline) {
      const step = await runStep(tenant, api, env);
      tenant = await updateTenantRecord(tenant.id, {
        provisioning_error: null,
        provisioning_attempts: 0,
        ...step.patch,
      });
      if (step.waiting) break;
    }
  } catch (error) {
    console.error(`[velox] provisioning ${tenant.id} failed at ${tenant.provisioning_state}:`, messageOf(error));
    tenant = await updateTenantRecord(tenant.id, {
      provisioning_error: messageOf(error),
      provisioning_attempts: tenant.provisioning_attempts + 1,
    });
  } finally {
    tenant = (await releaseLease(lease)) ?? tenant;
  }
  return tenant;
}

/** Owner console: re-check a failed project, or start over with a brand-new project. */
export async function retryFailedProvisioning(tenantId: string, mode: 'recheck' | 'new_project'): Promise<TenantWithSecret> {
  const tenant = await getTenantById(tenantId);
  if (!tenant) throw new Error('Customer not found.');
  if (tenant.provisioning_state === 'active') return tenant;

  if (isCustomerOwned(tenant)) {
    // Their database is connected by the owner: go back to waiting for it, or finish publishing.
    // Only while still failed with the same connection, so two quick presses cannot undo a newer step.
    if (tenant.provisioning_state === 'failed') {
      await updateTenantRecordIf(
        tenant.id,
        { provisioning_state: 'failed', database_owner: 'customer', ...connectionOf(tenant) },
        { provisioning_state: tenant.secret_key_ciphertext ? 'seeding' : 'waiting_for_owner', provisioning_error: null, provisioning_attempts: 0 }
      );
    }
    return advanceProvisioning(tenant.id, { force: true });
  }

  if (isSharedTenant(tenant)) {
    // No project to re-check or replace: just run the one setup step again.
    if (tenant.provisioning_state === 'failed') {
      await updateTenantRecordIf(
        tenant.id,
        { provisioning_state: 'failed' },
        { provisioning_state: 'pending', provisioning_error: null, provisioning_attempts: 0 }
      );
    }
    return advanceProvisioning(tenant.id, { force: true });
  }

  if (mode === 'new_project') {
    const suffix = Math.floor(Date.now() / 1000) % 100000;
    await updateTenantRecord(tenant.id, {
      project_ref: null,
      project_url: null,
      project_status: null,
      publishable_key: null,
      secret_key_ciphertext: null,
      schema_version: null,
      project_name: projectNameFor(tenant, suffix),
      provisioning_state: 'creating_project',
      provisioning_error: null,
      provisioning_attempts: 0,
    });
  } else if (tenant.provisioning_state === 'failed') {
    await updateTenantRecord(tenant.id, {
      provisioning_state: tenant.project_ref ? 'waiting_for_project' : 'creating_project',
      provisioning_error: null,
      provisioning_attempts: 0,
    });
  }
  return advanceProvisioning(tenant.id, { force: true });
}

/** Applies any new files in supabase/tenant-migrations to an active customer database. */
export async function applySchemaUpdates(tenantId: string): Promise<TenantWithSecret> {
  const current = await getTenantById(tenantId);
  if (!current) throw new Error('Customer not found.');
  // Shared members' tables are updated with the central project's migrations.
  if (isSharedTenant(current)) return current;
  const env = await loadProvisioningEnv();
  const customerOwned = isCustomerOwned(current);
  const byHand = new ActionError(
    'Velox cannot install updates in this database by itself. Download the update SQL, run it in the SQL Editor of the member’s Supabase project, then press Check now.'
  );
  if (customerOwned && (!env || !current.project_ref || !(await canManageProject(env, current.project_ref).catch(() => false)))) {
    throw byHand;
  }
  if (!env) {
    throw new ActionError('Connect Supabase on the /setup page (or set SUPABASE_ACCESS_TOKEN) and set SUPABASE_ORG_SLUG to manage customer databases.');
  }
  const lease = await claimProvisioningLease(tenantId, LEASE_SECONDS);
  if (!lease) throw new ActionError(BUSY);
  const tenant = lease.tenant;
  try {
    // A suspended member's database stays as it was, so it can be updated too.
    if (tenant.provisioning_state !== 'active' && tenant.provisioning_state !== 'suspended') {
      throw new ActionError('Updates install only once the member’s setup has finished.');
    }
    const version = await applyMissingMigrations(createManagementClient(env), requireRef(tenant));
    return await updateTenantRecord(tenant.id, { schema_version: version });
  } catch (error) {
    // A member's own project may let the owner read it but not change it through the API.
    if (customerOwned && error instanceof ManagementApiError && [401, 403, 404].includes(error.status)) throw byHand;
    throw error;
  } finally {
    await releaseLease(lease);
  }
}

/**
 * Founder-only approval: moves a waiting_for_owner submission to active (shared mode)
 * or begins provisioning (dedicated mode). Customer-owned databases must be connected first.
 */
export async function approveTenantSubmission(tenantId: string): Promise<TenantWithSecret> {
  const current = await getTenantById(tenantId);
  if (!current) throw new ActionError('Submission not found.');
  if (current.provisioning_state === 'active') return current;
  if (current.provisioning_state !== 'waiting_for_owner' && current.provisioning_state !== 'suspended') {
    throw new ActionError('Only pending or paused submissions can be approved here.');
  }
  if (isCustomerOwned(current)) {
    throw new ActionError('Connect this client’s own Supabase database on their workspace page first.');
  }
  if (isSharedTenant(current)) {
    return advanceSharedProvisioning(current);
  }
  await updateTenantRecord(current.id, {
    provisioning_state: 'pending',
    provisioning_error: null,
    provisioning_attempts: 0,
  });
  return advanceProvisioning(current.id, { force: true, budgetMs: 15_000 });
}
