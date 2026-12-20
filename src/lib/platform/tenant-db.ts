import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { decryptSecret } from '@/lib/platform/crypto';
import { tenantProjectUrl } from '@/lib/platform/env';
import type { TenantWithSecret } from '@/lib/platform/control-plane';

// One Supabase client per customer database, created from that customer's own
// project URL and secret key. Clients are cached per server instance; the cache
// key includes the stored ciphertext, so a rotated key is picked up at once.

export class TenantNotReadyError extends Error {
  constructor() {
    super('This workspace is still being set up.');
    this.name = 'TenantNotReadyError';
  }
}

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

export function getTenantDb(tenant: TenantWithSecret): SupabaseClient {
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

/** URL and publishable key a browser uses for signed uploads straight into this customer's storage. */
export function getTenantUploadTarget(tenant: TenantWithSecret): { url: string; publishableKey: string } {
  if (!tenant.publishable_key) throw new TenantNotReadyError();
  return { url: tenantUrl(tenant), publishableKey: tenant.publishable_key };
}
