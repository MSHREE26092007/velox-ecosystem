import { createClient } from '@supabase/supabase-js';
import {
  connectionOf,
  getControlPlaneAdmin,
  getTenantById,
  PROJECT_ALREADY_CONNECTED,
  updateTenantRecord,
  updateTenantRecordIf,
  type TenantPatch,
  type TenantWithSecret,
} from '@/lib/platform/control-plane';
import { encryptSecret } from '@/lib/platform/crypto';
import { getControlPlaneEnv, tenantProjectUrl } from '@/lib/platform/env';
import { createManagementClient } from '@/lib/platform/management-api';
import { loadProvisioningEnv } from '@/lib/platform/platform-settings';
import {
  advanceProvisioning,
  applyMissingMigrations,
  canManageProject,
  removeCardProfileCopy,
  seedCardProfile,
  withProvisioningLease,
} from '@/lib/platform/provisioning';
import { ActionError } from '@/lib/platform/session';
import { getTenantDb, isCustomerOwned, isSharedTenant } from '@/lib/platform/tenant-db';
import { loadTenantMigrations } from '@/lib/platform/tenant-schema';

// Members whose card data lives in a Supabase project of their own account.
//
// The owner creates the project (in the member's account), runs the setup SQL from the owner
// console in its SQL Editor, and pastes its address and two keys here. Velox checks them, keeps the
// secret key encrypted, publishes the member's card in that database and switches the member on.
// If the owner's saved Supabase access token can manage the project (the member invited the owner
// to their organization), Velox installs the tables and later updates by itself.

const REQUEST_TIMEOUT_MS = 10_000;
const PROJECT_REF = /^[a-z0-9]{20}$/;
const SECRET_KEY = /^(?:sb_secret_[A-Za-z0-9_-]{10,200}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;
const PUBLISHABLE_KEY = /^(?:sb_publishable_[A-Za-z0-9_-]{10,200}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/** Free-plan limits of a Supabase project, for the owner console's usage bars. */
export const FREE_PLAN_DATABASE_BYTES = 500 * 1024 * 1024;
export const FREE_PLAN_FILE_BYTES = 1024 * 1024 * 1024;

export interface CustomerDatabaseInput {
  /** Project URL (https://<ref>.supabase.co), its dashboard link, or the bare project ref. */
  project: string;
  secretKey: string;
  publishableKey: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Reads a project address in any of the forms the Supabase dashboard shows. */
export function parseProjectAddress(raw: string): { ref: string; url: string } {
  const value = raw.trim().replace(/\/+$/, '').replace(/\/(?:rest|auth|storage)\/v1(?:\/.*)?$/, '');
  if (PROJECT_REF.test(value)) return { ref: value, url: tenantProjectUrl(value) };
  const dashboard = value.match(/^https:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]{20})(?:\/.*)?$/);
  if (dashboard) return { ref: dashboard[1], url: tenantProjectUrl(dashboard[1]) };
  const pattern = new RegExp(`^${escapeRegExp(tenantProjectUrl('{ref}')).replace(escapeRegExp('{ref}'), '([a-z0-9]{20})')}$`);
  const match = value.match(pattern);
  if (match) return { ref: match[1], url: tenantProjectUrl(match[1]) };
  throw new ActionError('Paste the project URL from Supabase, like https://abcdefghijklmnopqrst.supabase.co');
}

/** True when an address points at the central Velox project, compared by project ref as well as by URL. */
function isCentralProject(ref: string, url: string): boolean {
  const central = getControlPlaneEnv();
  if (!central) return false;
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\/+$/, '');
  if (normalize(central.url) === normalize(url)) return true;
  try {
    return new URL(central.url).hostname.toLowerCase().split('.')[0] === ref;
  } catch {
    return false;
  }
}

const CHANGED_MEANWHILE =
  'Nothing was saved: this member was changed in the meantime (for example new keys were saved, or the member was suspended or moved to the shared database). Reload the page and try again.';
const REPLACED_MEANWHILE =
  'Another connection for this member was saved while this one was being set up, and that one is in use. Reload the page.';

function jwtRole(key: string): string | null {
  if (!key.startsWith('eyJ')) return null;
  try {
    const payload = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')) as { role?: unknown };
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

/** Catches the usual copy-and-paste mix-ups before anything is sent. */
export function checkKeyShapes(secretKey: string, publishableKey: string): void {
  if (secretKey.startsWith('sb_publishable_') || jwtRole(secretKey) === 'anon') {
    throw new ActionError('The secret key box has the publishable (anon) key. Paste the secret (service_role) key there.');
  }
  if (publishableKey.startsWith('sb_secret_') || jwtRole(publishableKey) === 'service_role') {
    throw new ActionError('The publishable key box has the secret key. Paste the publishable (anon) key there.');
  }
  if (!SECRET_KEY.test(secretKey) || (secretKey.startsWith('eyJ') && jwtRole(secretKey) !== 'service_role')) {
    throw new ActionError('That secret key does not look right. Copy the secret key (sb_secret_…) or the service_role key again.');
  }
  if (!PUBLISHABLE_KEY.test(publishableKey) || (publishableKey.startsWith('eyJ') && jwtRole(publishableKey) !== 'anon')) {
    throw new ActionError('That publishable key does not look right. Copy the publishable key (sb_publishable_…) or the anon key again.');
  }
}

function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  return fetch(input, { ...init, cache: 'no-store', signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

const UNREACHABLE = 'Could not reach that project. Check the address, and that the project is not paused in Supabase.';
const NOT_INSTALLED = 'The Velox tables are not in this project yet. Run the setup SQL in its SQL Editor, then try again.';

/**
 * The setup files recorded in the member's database, in order, up to the first one missing; null while
 * the Velox tables are not there. Throws when the secret key does not belong to the project.
 */
async function readSchemaVersion(url: string, secretKey: string): Promise<string | null> {
  const client = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: timedFetch },
  });
  const result = await client
    .from('velox_schema_versions')
    .select('name')
    .then(
      (response) => response,
      () => null
    );
  if (!result) throw new ActionError(UNREACHABLE);
  const { data, error, status } = result;
  if (error) {
    if (status === 401 || status === 403 || error.code === '42501') {
      throw new ActionError('The secret key does not belong to this project. Copy it again from the project’s API keys page.');
    }
    if (status === 404 || error.code === 'PGRST205' || error.code === '42P01') return null;
    if (!status || /fetch failed|network|timeout|aborted/i.test(error.message)) throw new ActionError(UNREACHABLE);
    throw new ActionError(`The project answered with an error (${status}). Try again in a minute.`);
  }
  const applied = new Set(((data ?? []) as Array<{ name: string }>).map((row) => row.name));
  let version: string | null = null;
  for (const migration of await loadTenantMigrations()) {
    if (!applied.has(migration.name)) break;
    version = migration.name;
  }
  return version;
}

/** The publishable key is what browsers use to upload photos and files into the member's storage. */
async function checkPublishableKey(url: string, publishableKey: string): Promise<void> {
  let response: Response;
  try {
    response = await timedFetch(`${url}/auth/v1/settings`, { headers: { apikey: publishableKey } });
  } catch {
    throw new ActionError(UNREACHABLE);
  }
  if (response.status === 401 || response.status === 403) {
    throw new ActionError('The publishable key does not belong to this project. Copy it again from the project’s API keys page.');
  }
  if (!response.ok) throw new ActionError(`The project answered with an error (${response.status}). Try again in a minute.`);
}

/** Owner console: connects (or re-keys) a member's own database and switches the member on. */
export async function connectCustomerDatabase(
  tenantId: string,
  input: CustomerDatabaseInput
): Promise<{ tenant: TenantWithSecret; installedByVelox: boolean }> {
  const tenant = await getTenantById(tenantId);
  if (!tenant) throw new ActionError('Member not found.');
  if (!isCustomerOwned(tenant)) {
    throw new ActionError('This member’s card data is kept by Velox, not in a database of their own.');
  }
  const { ref, url } = parseProjectAddress(input.project);
  const secretKey = input.secretKey.trim();
  const publishableKey = input.publishableKey.trim();
  checkKeyShapes(secretKey, publishableKey);

  if (isCentralProject(ref, url)) {
    throw new ActionError('That is the main Velox database. Use the project made for this member.');
  }
  const live = tenant.provisioning_state === 'active' || tenant.provisioning_state === 'suspended';
  if (live && tenant.project_ref && tenant.project_ref !== ref) {
    throw new ActionError(
      `This member’s card already runs on project ${tenant.project_ref}. You can update its keys here, but moving a member to another project is not available.`
    );
  }
  const { data: others, error: othersError } = await getControlPlaneAdmin()
    .from('tenants')
    .select('id')
    .eq('project_ref', ref)
    .neq('id', tenant.id)
    .limit(1);
  if (othersError) throw new Error(`Could not check the project: ${othersError.message}`);
  if ((others ?? []).length > 0) throw new ActionError(PROJECT_ALREADY_CONNECTED);

  // Both keys must work in this project before Velox changes anything in it, so a wrong address
  // never touches a project the owner did not mean.
  await checkPublishableKey(url, publishableKey);
  let schemaVersion = await readSchemaVersion(url, secretKey);

  // With access to the project through the saved Supabase token, install or update the tables.
  // Best effort: without that access (or if it fails) the owner runs the setup SQL by hand.
  let installedByVelox = false;
  const env = await loadProvisioningEnv();
  if (env && (await canManageProject(env, ref).catch(() => false))) {
    try {
      await applyMissingMigrations(createManagementClient(env), ref);
      installedByVelox = true;
    } catch (error) {
      console.warn(`[velox] installing tables in ${tenant.id}'s own database failed:`, error instanceof Error ? error.message : error);
    }
  }
  if (installedByVelox) schemaVersion = await readSchemaVersion(url, secretKey);
  if (!schemaVersion) throw new ActionError(NOT_INSTALLED);
  const latest = (await loadTenantMigrations()).at(-1)?.name ?? null;
  if (!live && latest && schemaVersion !== latest) {
    throw new ActionError(
      'This project is missing the newest Velox tables. Download the setup SQL again, run all of it in the SQL Editor (it is safe to run twice), then press Connect.'
    );
  }

  // The checks above take a few seconds: save only if nobody suspended, moved or connected the member,
  // or saved other keys, meanwhile. New keys never change whether a live member's card is on or suspended.
  const patch: TenantPatch = {
    project_ref: ref,
    project_url: url,
    project_status: 'CONNECTED',
    publishable_key: publishableKey,
    secret_key_ciphertext: encryptSecret(secretKey, tenant.id),
    schema_version: schemaVersion,
    database_check_error: null,
    provisioning_error: null,
    provisioning_attempts: 0,
  };
  if (!live) patch.provisioning_state = 'seeding';
  // One connection change at a time for each member: saving, removing the card from a replaced project,
  // publishing and switching on all run under the member's provisioning lease. A request that runs past
  // its lease still cannot switch the card on for a project the member no longer uses, frees only its
  // own lease, and removes an old copy only if it held the lease from before reading that copy until
  // after, and only the exact copy it read (removeCardProfileCopy).
  let updated = await withProvisioningLease(tenant.id, async (lease) => {
    let saved: TenantWithSecret | null;
    try {
      saved = await updateTenantRecordIf(
        tenant.id,
        { provisioning_state: tenant.provisioning_state, database_owner: 'customer', ...connectionOf(tenant) },
        patch
      );
    } catch (error) {
      if (error instanceof Error && error.message === PROJECT_ALREADY_CONNECTED) throw new ActionError(PROJECT_ALREADY_CONNECTED);
      throw error;
    }
    if (!saved) throw new ActionError(CHANGED_MEANWHILE);
    // Before setup finished, the member's card may already have been published in the project replaced here.
    if (tenant.secret_key_ciphertext && tenant.project_ref && tenant.project_ref !== ref) await removeCardProfileCopy(tenant, lease);
    if (saved.provisioning_state !== 'seeding') return saved;
    const seeded = saved;
    await seedCardProfile(seeded);
    // Switch the card on only while the member still uses the project just published (a check that
    // matters only if the lease ran out meanwhile).
    const current =
      (await updateTenantRecordIf(
        seeded.id,
        { provisioning_state: 'seeding', ...connectionOf(seeded) },
        { provisioning_state: 'active', activated_at: new Date().toISOString() }
      )) ??
      (await getTenantById(seeded.id)) ??
      seeded;
    if (current.project_ref !== seeded.project_ref || current.secret_key_ciphertext !== seeded.secret_key_ciphertext) {
      if (current.project_ref !== seeded.project_ref) await removeCardProfileCopy(seeded, lease);
      throw new ActionError(REPLACED_MEANWHILE);
    }
    return current;
  });
  updated = await refreshTenantUsage(updated);
  return { tenant: updated, installedByVelox };
}

function usageReportMissing(error: { code?: string } | null, status?: number): boolean {
  return status === 404 || error?.code === 'PGRST202' || error?.code === 'PGRST205';
}

function describeCheckError(error: { message: string; code?: string } | null, status: number | undefined, customerOwned: boolean): string {
  if (status === 401 || status === 403) return 'The saved key no longer works. Paste the project’s current keys under Change keys.';
  if (usageReportMissing(error, status)) {
    return customerOwned
      ? 'The usage report is missing. Run the update SQL in the member’s SQL Editor, then check again.'
      : 'The usage report is missing. Press Apply schema updates, then check again.';
  }
  return 'Could not reach the member’s database. The project may be paused: restore it in their Supabase dashboard.';
}

/**
 * When a storage check is saved: now, but always later than the result it read (clocks differ between
 * servers, and a millisecond can repeat). `usage_checked_at` then works as a revision: each save changes
 * it, so a slower check that read an older result can tell that a newer one has been saved.
 */
function nextCheckTime(lastChecked: string | null): string {
  const last = lastChecked ? Date.parse(lastChecked) : Number.NaN;
  return new Date(Number.isNaN(last) ? Date.now() : Math.max(Date.now(), last + 1)).toISOString();
}

/**
 * Stores the latest database and file sizes for one member. Never throws when the member's own
 * database is unreachable: that is saved as `database_check_error`. (Shared members are measured in
 * the central project, and an error there is thrown.) If another check or an update install saved
 * first, the check runs once more (`retry`).
 */
export async function refreshTenantUsage(tenant: TenantWithSecret, retry = true): Promise<TenantWithSecret> {
  const now = nextCheckTime(tenant.usage_checked_at);
  if (isSharedTenant(tenant)) {
    const { data, error } = await getControlPlaneAdmin().rpc('tenant_file_usage', { p_tenant_id: tenant.id });
    if (error) throw new Error(`Could not read file usage: ${error.message}`);
    const row = ((data ?? []) as Array<{ file_bytes: number | string; file_count: number | string }>)[0];
    return updateTenantRecord(tenant.id, {
      usage_database_bytes: null,
      usage_file_bytes: Number(row?.file_bytes ?? 0),
      usage_file_count: Number(row?.file_count ?? 0),
      usage_checked_at: now,
      database_check_error: null,
    });
  }
  if (!tenant.secret_key_ciphertext || !tenant.project_ref) return tenant;

  const customerOwned = isCustomerOwned(tenant);
  const patch: TenantPatch = { usage_checked_at: now };
  try {
    const db = getTenantDb(tenant);
    const { data, error, status } = await db.rpc('velox_usage');
    if (error) {
      patch.database_check_error = describeCheckError(error, status, customerOwned);
      // The member can restore their project to before the report existed: forget the recorded
      // version, so the console offers every setup file again (each one can run twice).
      if (customerOwned && usageReportMissing(error, status)) patch.schema_version = null;
    } else {
      const usage = (data ?? {}) as { database_bytes?: number; file_bytes?: number; file_count?: number };
      patch.usage_database_bytes = Number(usage.database_bytes ?? 0);
      patch.usage_file_bytes = Number(usage.file_bytes ?? 0);
      patch.usage_file_count = Number(usage.file_count ?? 0);
      patch.database_check_error = null;
      if (customerOwned && tenant.project_url) {
        // The owner may have run update SQL by hand: pick up the version it recorded.
        const versions = await db.from('velox_schema_versions').select('name');
        if (!versions.error) {
          const applied = new Set(((versions.data ?? []) as Array<{ name: string }>).map((row) => row.name));
          let version: string | null = null;
          for (const migration of await loadTenantMigrations()) {
            if (!applied.has(migration.name)) break;
            version = migration.name;
          }
          if (version) patch.schema_version = version;
        }
      }
    }
  } catch (error) {
    console.warn(`[velox] usage check for ${tenant.id} failed:`, error instanceof Error ? error.message : error);
    patch.database_check_error = describeCheckError(null, undefined, customerOwned);
  }
  // Keep the result only if the member still uses the connection that was checked, and nothing has saved
  // another check result or database version (Install updates) since this check read the member.
  const saved = await updateTenantRecordIf(
    tenant.id,
    { ...connectionOf(tenant), usage_checked_at: tenant.usage_checked_at, schema_version: tenant.schema_version },
    patch
  );
  if (saved) return saved;
  const latest = (await getTenantById(tenant.id)) ?? tenant;
  // Something else saved first on the same connection, but this check may have measured later than it did:
  // measure once more from what is saved now, rather than show a result that may be older.
  const sameConnection = latest.project_ref === tenant.project_ref && latest.secret_key_ciphertext === tenant.secret_key_ciphertext;
  return retry && sameConnection ? refreshTenantUsage(latest, false) : latest;
}

/** The SQL a member's own database still needs: every setup file after `fromVersion` (all files if none). */
export async function customerDatabaseSql(fromVersion: string | null): Promise<{ sql: string; files: string[] }> {
  const migrations = await loadTenantMigrations();
  const index = fromVersion ? migrations.findIndex((migration) => migration.name === fromVersion) : -1;
  const pending = migrations.slice(index + 1);
  const files = pending.map((migration) => migration.name);
  const header = [
    `-- Velox Connect: ${fromVersion ? 'update for' : 'setup of'} a member's own database (${files.length} file${files.length === 1 ? '' : 's'}).`,
    "-- Paste all of this into the SQL Editor of the member's Supabase project and press Run.",
    '-- It is safe to run more than once.',
  ].join('\n');
  const body = pending.map((migration) => `-- ===== ${migration.name} =====\n\n${migration.query.trim()}\n`).join('\n\n');
  return { sql: files.length ? `${header}\n\n${body}` : `${header}\n\n-- Nothing to install: this database is up to date.\n`, files };
}

/** Owner console: a member waiting for their own database goes into the shared Velox database instead. */
export async function moveWaitingMemberToShared(tenantId: string): Promise<TenantWithSecret> {
  const tenant = await getTenantById(tenantId);
  if (!tenant) throw new ActionError('Member not found.');
  if (!isCustomerOwned(tenant) || tenant.secret_key_ciphertext || tenant.provisioning_state === 'active') {
    throw new ActionError('Only a member still waiting for a database can be moved to the shared database.');
  }
  const moved = await updateTenantRecordIf(
    tenant.id,
    { provisioning_state: tenant.provisioning_state, database_owner: 'customer', secret_key_ciphertext: null },
    {
      database_mode: 'shared',
      database_owner: 'velox',
      project_ref: null,
      project_url: null,
      project_status: null,
      publishable_key: null,
      secret_key_ciphertext: null,
      schema_version: null,
      provisioning_state: 'pending',
      provisioning_error: null,
      provisioning_attempts: 0,
    }
  );
  if (!moved) {
    throw new ActionError('Nothing was changed: this member was connected or changed in the meantime. Reload the page.');
  }
  return advanceProvisioning(tenant.id, { force: true });
}

/** Owner console: what card the member has, when they got it, and a private note. */
export async function saveCardDetails(
  tenantId: string,
  details: { card_model: string | null; card_given_on: string | null; owner_note: string | null }
): Promise<TenantWithSecret> {
  return updateTenantRecord(tenantId, details);
}
