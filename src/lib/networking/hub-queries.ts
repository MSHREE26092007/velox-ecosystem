export interface ScopedConnectionsQueryClient {
  from(table: 'connections'): {
    select(columns: string): {
      eq(column: string, value: string): {
        limit(count: number): Promise<{ data: Array<{ customer_phone?: string | null; customer_email?: string | null }> | null; error?: unknown }>;
      };
    };
  };
}

/**
 * Loads connection emails/phones strictly scoped to the given tenant so
 * loadNetworkingHubData never reads another tenant's lead rows.
 */
export async function fetchTenantConnectionsForHub(client: ScopedConnectionsQueryClient, tenantId: string) {
  if (!tenantId || !tenantId.trim()) {
    throw new Error('tenantId is required to query connections.');
  }
  return client
    .from('connections')
    .select('customer_phone, customer_email')
    .eq('tenant_id', tenantId)
    .limit(100);
}
