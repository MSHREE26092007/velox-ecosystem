import { getControlPlaneAdmin, listActiveTenants, type TenantWithSecret } from '@/lib/platform/control-plane';
import { getTenantDb } from '@/lib/platform/tenant-db';
import type { TenantRecord } from '@/types/platform';
import type { ConnectionLead, Wallet, WalletTransaction } from '@/types/velox';

// Owner-console helpers for Velox staff helping customers. Reading inside a
// customer's own database is always written to support_access_log first.

export interface SupportSearchResult {
  leads: ConnectionLead[];
  saved_contacts: Array<{ id: string; full_name: string; business_name: string | null; phone: string | null; email: string | null; slug: string | null }>;
  products: Array<{ id: string; name: string; sku: string | null; price: number }>;
  wallets: Wallet[];
  transactions: WalletTransaction[];
}

export type SupportAction =
  | 'deep_search'
  | 'tenant_search'
  | 'suspend'
  | 'reactivate'
  | 'setup_continue'
  | 'setup_recheck'
  | 'setup_new_project'
  | 'schema_update'
  | 'card_bind'
  | 'card_assign'
  | 'card_create'
  | 'card_profile'
  | 'card_edit'
  | 'card_off'
  | 'card_on'
  | 'card_unlink'
  | 'database_connect'
  | 'database_shared'
  | 'usage_check'
  | 'card_details'
  | 'card_approve'
  | 'card_reject';

export interface SupportAccessEntry {
  id: number;
  admin_user_id: string;
  tenant_id: string | null;
  action: string;
  query: string | null;
  created_at: string;
  /** The member's name from the registry; null when the entry has no member or the member was removed. */
  member_name: string | null;
}

export async function logSupportAccess(entry: {
  adminUserId: string;
  tenantId: string | null;
  action: SupportAction;
  query?: string;
}): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('support_access_log')
    .insert({
      admin_user_id: entry.adminUserId,
      tenant_id: entry.tenantId,
      action: entry.action,
      query: entry.query?.slice(0, 200) ?? null,
    });
  // No log, no access.
  if (error) throw new Error(`Could not record support access: ${error.message}`);
}

export async function recentSupportAccess(limit = 15, tenantId?: string): Promise<SupportAccessEntry[]> {
  const admin = getControlPlaneAdmin();
  let query = admin
    .from('support_access_log')
    .select('id, admin_user_id, tenant_id, action, query, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (tenantId) query = query.eq('tenant_id', tenantId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the support log: ${error.message}`);
  const rows = (data ?? []) as Array<Omit<SupportAccessEntry, 'member_name'>>;

  const memberIds = [...new Set(rows.map((row) => row.tenant_id).filter((id): id is string => Boolean(id)))];
  const names = new Map<string, string>();
  if (memberIds.length > 0) {
    const { data: members, error: membersError } = await admin.from('tenants').select('id, full_name').in('id', memberIds);
    if (membersError) throw new Error(`Could not load the support log: ${membersError.message}`);
    for (const member of (members ?? []) as Array<{ id: string; full_name: string }>) names.set(member.id, member.full_name);
  }
  return rows.map((row) => ({ ...row, member_name: row.tenant_id ? (names.get(row.tenant_id) ?? null) : null }));
}

export async function searchOneTenant(tenant: TenantWithSecret, query: string, timeoutMs = 8000): Promise<SupportSearchResult> {
  const { data, error } = await getTenantDb(tenant)
    .rpc('search_workspace', { p_query: query, p_limit: 10 })
    .abortSignal(AbortSignal.timeout(timeoutMs));
  if (error) throw new Error(error.message || 'search failed');
  return data as SupportSearchResult;
}

export interface DeepSearchHit {
  tenant: TenantRecord;
  result: SupportSearchResult | null;
  error: string | null;
  total: number;
}

function stripSecret(tenant: TenantWithSecret): TenantRecord {
  const { secret_key_ciphertext: _secret, ...rest } = tenant;
  void _secret;
  return rest;
}

/** Searches every active customer database, a few at a time, each with a short timeout. */
export async function deepSearchAllTenants(query: string, concurrency = 5, timeoutMs = 4000): Promise<DeepSearchHit[]> {
  const tenants = await listActiveTenants();
  const hits: DeepSearchHit[] = [];
  let next = 0;

  async function worker() {
    while (next < tenants.length) {
      const tenant = tenants[next++];
      try {
        const result = await searchOneTenant(tenant, query, timeoutMs);
        const total =
          result.leads.length + result.saved_contacts.length + result.products.length + result.wallets.length + result.transactions.length;
        if (total > 0) hits.push({ tenant: stripSecret(tenant), result, error: null, total });
      } catch (error) {
        hits.push({
          tenant: stripSecret(tenant),
          result: null,
          error: error instanceof Error ? error.message : 'unreachable',
          total: 0,
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, tenants.length) }, worker));
  return hits.sort((a, b) => b.total - a.total || a.tenant.full_name.localeCompare(b.tenant.full_name));
}

/** Row counts in one customer database, for the owner console. */
export async function tenantStats(tenant: TenantWithSecret): Promise<Record<'leads' | 'products' | 'wallets' | 'contacts', number> | null> {
  try {
    const db = getTenantDb(tenant);
    const count = async (table: string) => {
      const { count: rows, error } = await db.from(table).select('id', { count: 'exact', head: true });
      if (error) throw error;
      return rows ?? 0;
    };
    const [leads, products, wallets, contacts] = await Promise.all([
      count('connections'),
      count('products'),
      count('wallets'),
      count('saved_contacts'),
    ]);
    return { leads, products, wallets, contacts };
  } catch {
    return null;
  }
}
