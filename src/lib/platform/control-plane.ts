import { cache } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getControlPlaneEnv } from '@/lib/platform/env';
import type { DirectoryListing, ProvisioningState, TenantRecord } from '@/types/platform';

// The central Supabase project: accounts, the tenant registry, admins and the
// founder directory. Server code uses the service role; nothing here reaches a browser.

export class PlatformNotConfiguredError extends Error {
  constructor() {
    super('The Velox control plane is not configured yet (Supabase URL, anon key and service role key).');
    this.name = 'PlatformNotConfiguredError';
  }
}

let adminClient: SupabaseClient | null = null;
let anonClient: SupabaseClient | null = null;

const SERVER_CLIENT_OPTIONS = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

export function getControlPlaneAdmin(): SupabaseClient {
  const env = getControlPlaneEnv();
  if (!env) throw new PlatformNotConfiguredError();
  adminClient ??= createClient(env.url, env.serviceRoleKey, SERVER_CLIENT_OPTIONS);
  return adminClient;
}

/** Anonymous control-plane client for public reads (the founder directory). */
export function getControlPlaneAnon(): SupabaseClient {
  const env = getControlPlaneEnv();
  if (!env) throw new PlatformNotConfiguredError();
  anonClient ??= createClient(env.url, env.anonKey, SERVER_CLIENT_OPTIONS);
  return anonClient;
}

export const TENANT_COLUMNS =
  'id, owner_user_id, owner_email, slug, full_name, business_name, job_title, phone, card_uid, database_mode, database_owner, project_ref, project_name, project_region, project_status, project_url, publishable_key, schema_version, provisioning_state, provisioning_error, provisioning_attempts, created_at, updated_at, activated_at, card_model, card_given_on, owner_note, usage_database_bytes, usage_file_bytes, usage_file_count, usage_checked_at, database_check_error';

/** Server-only view of a tenant that also carries the encrypted database key. */
export interface TenantWithSecret extends TenantRecord {
  secret_key_ciphertext: string | null;
}

const TENANT_WITH_SECRET_COLUMNS = `${TENANT_COLUMNS}, secret_key_ciphertext`;

function fail(context: string, error: { message: string } | null): never {
  throw new Error(`${context}: ${error?.message ?? 'unknown error'}`);
}

export async function getTenantForOwner(userId: string): Promise<TenantWithSecret | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select(TENANT_WITH_SECRET_COLUMNS)
    .eq('owner_user_id', userId)
    .maybeSingle();
  if (error) fail('Could not load your workspace', error);
  return data as TenantWithSecret | null;
}

export async function getTenantById(id: string): Promise<TenantWithSecret | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select(TENANT_WITH_SECRET_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) fail('Could not load the customer', error);
  return data as TenantWithSecret | null;
}

/** Live card lookup for /c/[slug]; deduplicated within one request. */
export const getActiveTenantBySlug = cache(async (slug: string): Promise<TenantWithSecret | null> => {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select(TENANT_WITH_SECRET_COLUMNS)
    .eq('slug', slug.trim().toLowerCase())
    .eq('provisioning_state', 'active')
    .maybeSingle();
  if (error) fail('Could not look up the card', error);
  return data as TenantWithSecret | null;
});

/** Lists all dedicated tenant projects configured with encrypted credentials for platform operations such as verified DPDP erasure. */
export async function listDedicatedTenantsWithSecrets(): Promise<TenantWithSecret[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select(TENANT_WITH_SECRET_COLUMNS)
    .eq('database_mode', 'dedicated')
    .not('project_ref', 'is', null)
    .not('secret_key_ciphertext', 'is', null);
  if (error) fail('Could not list dedicated tenant databases', error);
  return (data ?? []) as TenantWithSecret[];
}

/** The setup state behind a card address, if any; lets the card page explain a paused or unfinished card. */
export async function getTenantStateBySlug(slug: string): Promise<ProvisioningState | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select('provisioning_state')
    .eq('slug', slug.trim().toLowerCase())
    .maybeSingle();
  if (error) fail('Could not look up the card', error);
  return ((data as { provisioning_state: ProvisioningState } | null)?.provisioning_state ?? null);
}

export async function isSlugTaken(slug: string, exceptTenantId?: string): Promise<boolean> {
  let query = getControlPlaneAdmin().from('tenants').select('id').eq('slug', slug.trim().toLowerCase());
  if (exceptTenantId) query = query.neq('id', exceptTenantId);
  const { data, error } = await query.limit(1);
  if (error) fail('Could not check the card address', error);
  return (data ?? []).length > 0;
}

export async function isCardUidTaken(cardUid: string, exceptTenantId?: string): Promise<boolean> {
  let query = getControlPlaneAdmin().from('tenants').select('id').eq('card_uid', cardUid.trim().toUpperCase());
  if (exceptTenantId) query = query.neq('id', exceptTenantId);
  const { data, error } = await query.limit(1);
  if (error) fail('Could not check the card', error);
  return (data ?? []).length > 0;
}

export async function createTenantRecord(input: {
  ownerUserId: string;
  ownerEmail: string;
  slug: string;
  fullName: string;
  businessName: string | null;
  jobTitle: string | null;
  phone: string | null;
  region: string;
  /** customer: the member's data goes into their own database, which the owner connects later. */
  databaseMode: 'shared' | 'dedicated' | 'customer';
  /** Defaults to waiting_for_owner when customer-owned; set explicitly for customer submissions awaiting approval. */
  initialState?: 'pending' | 'waiting_for_owner';
}): Promise<TenantWithSecret> {
  const state: ProvisioningState | undefined =
    input.initialState ?? (input.databaseMode === 'customer' ? 'waiting_for_owner' : undefined);
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .insert({
      owner_user_id: input.ownerUserId,
      owner_email: input.ownerEmail,
      slug: input.slug,
      full_name: input.fullName,
      business_name: input.businessName,
      job_title: input.jobTitle,
      phone: input.phone,
      project_region: input.region,
      database_mode: input.databaseMode === 'shared' ? 'shared' : 'dedicated',
      database_owner: input.databaseMode === 'customer' ? 'customer' : 'velox',
      // A member waiting for approval or their own database stays out of public view until approved.
      ...(state ? { provisioning_state: state } : {}),
    })
    .select(TENANT_WITH_SECRET_COLUMNS)
    .single();
  if (error) {
    if (error.code === '23505') {
      throw new Error(
        error.message.includes('slug')
          ? 'That card address is already taken. Try another.'
          : 'You already have a workspace.'
      );
    }
    fail('Could not create your workspace', error);
  }
  return data as TenantWithSecret;
}

export type TenantPatch = Partial<
  Pick<
    TenantWithSecret,
    | 'slug'
    | 'full_name'
    | 'business_name'
    | 'job_title'
    | 'phone'
    | 'card_uid'
    | 'project_ref'
    | 'project_name'
    | 'project_status'
    | 'project_url'
    | 'publishable_key'
    | 'secret_key_ciphertext'
    | 'schema_version'
    | 'provisioning_state'
    | 'provisioning_error'
    | 'provisioning_attempts'
    | 'activated_at'
    | 'database_mode'
    | 'database_owner'
    | 'card_model'
    | 'card_given_on'
    | 'owner_note'
    | 'usage_database_bytes'
    | 'usage_file_bytes'
    | 'usage_file_count'
    | 'usage_checked_at'
    | 'database_check_error'
  >
> & { provisioning_lock_until?: string | null };

export const PROJECT_ALREADY_CONNECTED = 'This project is already connected to another member.';

function failTenantUpdate(error: { message: string; code?: string }): never {
  if (error.code === '23505') {
    if (error.message.includes('card_uid')) throw new Error('That NFC card is already linked to another customer.');
    if (error.message.includes('project_ref')) throw new Error(PROJECT_ALREADY_CONNECTED);
    throw new Error('That card address is already taken.');
  }
  fail('Could not update the customer', error);
}

export async function updateTenantRecord(id: string, patch: TenantPatch): Promise<TenantWithSecret> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .update(patch)
    .eq('id', id)
    .select(TENANT_WITH_SECRET_COLUMNS)
    .single();
  if (error) failTenantUpdate(error);
  return data as TenantWithSecret;
}

/** Columns a conditional update can check. The encrypted key changes on every save, so with the
 * project ref it tells which connection a request read; `usage_checked_at` tells which check was last saved,
 * and `schema_version` which database version was last recorded (by a check or by installing updates). */
export type TenantRevision = Partial<
  Pick<
    TenantWithSecret,
    'provisioning_state' | 'database_owner' | 'project_ref' | 'secret_key_ciphertext' | 'usage_checked_at' | 'schema_version'
  >
>;

/**
 * Updates a customer only while their record still has the `expected` values (null: still empty),
 * so a slow request never overwrites a newer decision (a suspension, a move to the shared database,
 * newer keys). Returns null, and changes nothing, when the record no longer matches.
 */
export async function updateTenantRecordIf(
  id: string,
  expected: TenantRevision,
  patch: TenantPatch
): Promise<TenantWithSecret | null> {
  let query = getControlPlaneAdmin().from('tenants').update(patch).eq('id', id);
  for (const [column, value] of Object.entries(expected)) {
    if (value === undefined) continue;
    query = value === null ? query.is(column, null) : query.eq(column, value);
  }
  const { data, error } = await query.select(TENANT_WITH_SECRET_COLUMNS);
  if (error) failTenantUpdate(error);
  return ((data ?? []) as TenantWithSecret[])[0] ?? null;
}

/** The connection a request read: which project, and which saved key. */
export function connectionOf(tenant: TenantWithSecret): Pick<TenantRevision, 'project_ref' | 'secret_key_ciphertext'> {
  return { project_ref: tenant.project_ref, secret_key_ciphertext: tenant.secret_key_ciphertext };
}

/** A provisioning lease held by this request: the customer as claimed, and the lock time it set. */
export interface ProvisioningLease {
  tenant: TenantWithSecret;
  /** Set by each claim or renewal, and later than any earlier lock: it tells this request's lease from the next one's. */
  lockedUntil: string;
}

const LEASE_COLUMNS = `${TENANT_WITH_SECRET_COLUMNS}, provisioning_lock_until`;

function leaseFrom(data: unknown): ProvisioningLease | null {
  const row = ((data ?? []) as Array<TenantWithSecret & { provisioning_lock_until: string }>)[0];
  if (!row) return null;
  const { provisioning_lock_until: lockedUntil, ...tenant } = row;
  return { tenant, lockedUntil };
}

/** Takes the provisioning lease; returns null when another request holds it. */
export async function claimProvisioningLease(tenantId: string, leaseSeconds: number): Promise<ProvisioningLease | null> {
  const { data, error } = await getControlPlaneAdmin()
    .rpc('claim_tenant_provisioning', { p_tenant_id: tenantId, p_lease_seconds: leaseSeconds })
    .select(LEASE_COLUMNS);
  if (error) fail('Could not start workspace setup', error);
  return leaseFrom(data);
}

/**
 * Extends this request's lease to `leaseSeconds` from now, while it is still this request's (also when
 * it ran out and nobody took it). Returns the member's latest record, or null when the lease moved on.
 */
export async function renewProvisioningLease(lease: ProvisioningLease, leaseSeconds: number): Promise<TenantWithSecret | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .update({ provisioning_lock_until: new Date(Date.now() + leaseSeconds * 1000).toISOString() })
    .eq('id', lease.tenant.id)
    .eq('provisioning_lock_until', lease.lockedUntil)
    .select(LEASE_COLUMNS);
  if (error) fail('Could not extend workspace setup', error);
  const renewed = leaseFrom(data);
  if (!renewed) return null;
  lease.lockedUntil = renewed.lockedUntil;
  return renewed.tenant;
}

/**
 * Gives the lease back only while it is still this request's: a request that ran past its lease must
 * not free the lease of the request that took over. Returns the latest record, or null (nothing
 * changed) when the lease had already moved on.
 */
export async function releaseProvisioningLease(lease: ProvisioningLease): Promise<TenantWithSecret | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .update({ provisioning_lock_until: null })
    .eq('id', lease.tenant.id)
    .eq('provisioning_lock_until', lease.lockedUntil)
    .select(TENANT_WITH_SECRET_COLUMNS);
  if (error) fail('Could not finish workspace setup', error);
  return ((data ?? []) as TenantWithSecret[])[0] ?? null;
}

export async function searchTenants(query: string, limit = 50): Promise<TenantRecord[]> {
  const { data, error } = await getControlPlaneAdmin()
    .rpc('search_tenants', { p_query: query, p_limit: limit })
    .select(TENANT_COLUMNS);
  if (error) fail('Could not search customers', error);
  return (data ?? []) as TenantRecord[];
}

export async function listActiveTenants(): Promise<TenantWithSecret[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select(TENANT_WITH_SECRET_COLUMNS)
    .eq('provisioning_state', 'active')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) fail('Could not list customers', error);
  return (data ?? []) as TenantWithSecret[];
}

export async function countTenantsByState(): Promise<Record<ProvisioningState, number>> {
  const { data, error } = await getControlPlaneAdmin().from('tenants').select('provisioning_state').limit(10000);
  if (error) fail('Could not count customers', error);
  const counts = {} as Record<ProvisioningState, number>;
  for (const row of (data ?? []) as Array<{ provisioning_state: ProvisioningState }>) {
    counts[row.provisioning_state] = (counts[row.provisioning_state] ?? 0) + 1;
  }
  return counts;
}

export async function countPendingApprovals(): Promise<number> {
  const { count, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select('id', { count: 'exact', head: true })
    .eq('provisioning_state', 'waiting_for_owner');
  if (error) fail('Could not count pending submissions', error);
  return count ?? 0;
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const { data, error } = await getControlPlaneAdmin()
    .from('platform_admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) fail('Could not check admin access', error);
  return Boolean(data);
}

export const DIRECTORY_COLUMNS =
  'tenant_id, slug, full_name, business_name, job_title, industry, city, bio, avatar_url, tags, is_listed, updated_at';

export async function getDirectoryListing(tenantId: string): Promise<DirectoryListing | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('directory_listings')
    .select(DIRECTORY_COLUMNS)
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (error) fail('Could not load your directory listing', error);
  return data as DirectoryListing | null;
}

export async function upsertDirectoryListing(
  listing: Omit<DirectoryListing, 'updated_at'>
): Promise<DirectoryListing> {
  const { data, error } = await getControlPlaneAdmin()
    .from('directory_listings')
    .upsert(listing, { onConflict: 'tenant_id' })
    .select(DIRECTORY_COLUMNS)
    .single();
  if (error) fail('Could not save your directory listing', error);
  return data as DirectoryListing;
}

export async function searchDirectory(query: string, limit = 30): Promise<DirectoryListing[]> {
  const { data, error } = await getControlPlaneAnon()
    .rpc('search_directory', { p_query: query, p_limit: limit })
    .select(DIRECTORY_COLUMNS);
  if (error) fail('Could not search the directory', error);
  return (data ?? []) as DirectoryListing[];
}
