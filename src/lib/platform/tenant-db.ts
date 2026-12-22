import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { decryptSecret } from '@/lib/platform/crypto';
import { getControlPlaneEnv, tenantProjectUrl } from '@/lib/platform/env';
import { getControlPlaneAdmin, type TenantWithSecret } from '@/lib/platform/control-plane';

// The database client for one member's data. Two kinds of member exist:
//
// - shared (the default): the member's rows live in the central project next to
//   everyone else's, marked with tenant_id. The client returned here adds that
//   tenant_id to every read, update, delete, insert, upsert, function call and
//   file path, so code using it can only ever reach this member's data.
// - dedicated: the member has a Supabase project of their own. The client talks to
//   it with that project's secret key, cached per server instance.

export class TenantNotReadyError extends Error {
  constructor() {
    super('This workspace is still being set up.');
    this.name = 'TenantNotReadyError';
  }
}

type StorageBucket = ReturnType<SupabaseClient['storage']['from']>;

/** The parts of a Supabase client that member code may use. */
export interface TenantDb {
  from: SupabaseClient['from'];
  rpc: SupabaseClient['rpc'];
  storage: { from(bucket: string): StorageBucket };
}

const MEMBER_TABLES = new Set([
  'profiles',
  'products',
  'connections',
  'saved_contacts',
  'wallets',
  'wallet_transactions',
  'entry_passes',
  'entry_logs',
]);
const MEMBER_FUNCTIONS = new Set(['process_nfc_payment', 'topup_wallet', 'register_wallet', 'search_workspace']);
const MEMBER_BUCKETS = new Set(['public-media', 'received-catalogs']);

export function isSharedTenant(tenant: Pick<TenantWithSecret, 'database_mode'>): boolean {
  return tenant.database_mode !== 'dedicated';
}

/** The member's data is in a Supabase project of their own account, connected by the owner. */
export function isCustomerOwned(tenant: Pick<TenantWithSecret, 'database_owner'>): boolean {
  return tenant.database_owner === 'customer';
}

// ---------------------------------------------------------------------------
// Shared members
// ---------------------------------------------------------------------------

function withTenant<T>(values: T, tenantId: string): T {
  if (Array.isArray(values)) return values.map((row) => ({ ...row, tenant_id: tenantId })) as T;
  return { ...(values as Record<string, unknown>), tenant_id: tenantId } as T;
}

function withoutTenant<T>(values: T): T {
  const copy = { ...(values as Record<string, unknown>) };
  delete copy.tenant_id;
  return copy as T;
}

function sharedTenantDb(tenant: TenantWithSecret): TenantDb {
  const admin = getControlPlaneAdmin();
  const tenantId = tenant.id;

  const from = ((table: string) => {
    if (!MEMBER_TABLES.has(table)) throw new Error(`"${table}" is not a member table.`);
    const query = admin.from(table);
    const select = query.select.bind(query);
    const insert = query.insert.bind(query);
    const upsert = query.upsert.bind(query);
    const update = query.update.bind(query);
    const remove = query.delete.bind(query);
    return Object.assign(query, {
      select: (...args: Parameters<typeof select>) => select(...args).eq('tenant_id', tenantId),
      insert: (...args: Parameters<typeof insert>) => insert(withTenant(args[0], tenantId), args[1]),
      upsert: (...args: Parameters<typeof upsert>) => {
        const options = args[1];
        // Conflicts are matched within this member only (the unique keys all start with tenant_id).
        if (!options?.onConflict) throw new Error('Shared member upserts must name their conflict columns.');
        return upsert(withTenant(args[0], tenantId), { ...options, onConflict: `tenant_id,${options.onConflict}` });
      },
      update: (...args: Parameters<typeof update>) => update(withoutTenant(args[0]), args[1]).eq('tenant_id', tenantId),
      delete: (...args: Parameters<typeof remove>) => remove(...args).eq('tenant_id', tenantId),
    });
  }) as SupabaseClient['from'];

  const rpc = ((fn: string, args: Record<string, unknown> = {}, options?: Parameters<SupabaseClient['rpc']>[2]) => {
    if (!MEMBER_FUNCTIONS.has(fn)) throw new Error(`"${fn}" is not a member function.`);
    return admin.rpc(fn, { ...args, p_tenant_id: tenantId }, options);
  }) as SupabaseClient['rpc'];

  const storage = {
    from(bucket: string): StorageBucket {
      if (!MEMBER_BUCKETS.has(bucket)) throw new Error(`"${bucket}" is not a member bucket.`);
      const files = admin.storage.from(bucket);
      // Each member's files sit under a folder named after their tenant id.
      const scoped = (path: string) => `${tenantId}/${path.replace(/^\/+/, '')}`;
      const createSignedUploadUrl = files.createSignedUploadUrl.bind(files);
      const createSignedUrl = files.createSignedUrl.bind(files);
      const getPublicUrl = files.getPublicUrl.bind(files);
      const removeFiles = files.remove.bind(files);
      const unsupported = () => {
        throw new Error('This storage call is not available for shared workspaces.');
      };
      return Object.assign(files, {
        createSignedUploadUrl: (path: string, options?: Parameters<typeof createSignedUploadUrl>[1]) =>
          createSignedUploadUrl(scoped(path), options),
        createSignedUrl: (path: string, expiresIn: number, options?: Parameters<typeof createSignedUrl>[2]) =>
          createSignedUrl(scoped(path), expiresIn, options),
        getPublicUrl: (path: string, options?: Parameters<typeof getPublicUrl>[1]) => getPublicUrl(scoped(path), options),
        remove: (paths: string[]) => removeFiles(paths.map(scoped)),
        upload: unsupported,
        update: unsupported,
        move: unsupported,
        copy: unsupported,
        download: unsupported,
        list: unsupported,
        createSignedUrls: unsupported,
        uploadToSignedUrl: unsupported,
      });
    },
  };

  return { from, rpc, storage };
}

// ---------------------------------------------------------------------------
// Dedicated members
// ---------------------------------------------------------------------------

const MAX_CACHED_CLIENTS = 250;
const TENANT_REQUEST_TIMEOUT_MS = 10_000;
const clients = new Map<string, { fingerprint: string; client: SupabaseClient }>();

function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  return fetch(input, {
    ...init,
    cache: 'no-store',
    signal: init?.signal ?? AbortSignal.timeout(TENANT_REQUEST_TIMEOUT_MS),
  });
}

export function tenantUrl(tenant: Pick<TenantWithSecret, 'project_url' | 'project_ref'>): string {
  if (tenant.project_url) return tenant.project_url;
  if (!tenant.project_ref) throw new TenantNotReadyError();
  return tenantProjectUrl(tenant.project_ref);
}

function dedicatedTenantDb(tenant: TenantWithSecret): SupabaseClient {
  if (!tenant.project_ref || !tenant.secret_key_ciphertext) {
    throw new TenantNotReadyError();
  }

  const fingerprint = `${tenantUrl(tenant)}|${tenant.secret_key_ciphertext}`;
  const cached = clients.get(tenant.id);
  if (cached && cached.fingerprint === fingerprint) {
    clients.delete(tenant.id);
    clients.set(tenant.id, cached);
    return cached.client;
  }

  const secretKey = decryptSecret(tenant.secret_key_ciphertext, tenant.id);
  const client = createClient(tenantUrl(tenant), secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: timedFetch },
  });

  clients.set(tenant.id, { fingerprint, client });
  if (clients.size > MAX_CACHED_CLIENTS) {
    const oldest = clients.keys().next().value;
    if (oldest) clients.delete(oldest);
  }
  return client;
}

// ---------------------------------------------------------------------------

export function getTenantDb(tenant: TenantWithSecret): TenantDb {
  return isSharedTenant(tenant) ? sharedTenantDb(tenant) : dedicatedTenantDb(tenant);
}

/** URL and publishable key a browser uses for signed uploads straight into this member's storage. */
export function getTenantUploadTarget(tenant: TenantWithSecret): { url: string; publishableKey: string } {
  if (isSharedTenant(tenant)) {
    const env = getControlPlaneEnv();
    if (!env) throw new TenantNotReadyError();
    return { url: env.url, publishableKey: env.anonKey };
  }
  if (!tenant.publishable_key) throw new TenantNotReadyError();
  return { url: tenantUrl(tenant), publishableKey: tenant.publishable_key };
}
