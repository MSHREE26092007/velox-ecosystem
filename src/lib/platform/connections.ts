import {
  mergeMemberConnections,
  normalizeCategory,
  type ContactCategory,
  type SearchableConnection,
} from '@/lib/contacts/filter';
import { getControlPlaneAdmin, type TenantWithSecret } from '@/lib/platform/control-plane';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadLeads, loadSavedContacts } from '@/lib/platform/workspace';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/connections is server-only.');
}

/**
 * Loads every person connected to a signed-in member's NFC card:
 * - saved_contacts (explicitly saved cards / vCards / sealed handshakes)
 * - connections (anyone who tapped their card & dropped details)
 * - digital_handshakes (anyone who offered or sealed a handshake)
 * Reads category safely for shared-DB tenants so dedicated DBs never break.
 */
export async function loadUnifiedConnections(tenant: TenantWithSecret): Promise<SearchableConnection[]> {
  const db = getTenantDb(tenant);
  const admin = getControlPlaneAdmin();

  const [savedRows, leadRows, handshakeRes, catRes] = await Promise.all([
    loadSavedContacts(db, tenant.owner_user_id).catch(() => []),
    loadLeads(db, tenant.owner_user_id, 500).catch(() => []),
    admin
      .from('digital_handshakes')
      .select('id, visitor_name, visitor_phone, visitor_email, visitor_note, owner_confirmed, created_at')
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false })
      .limit(300),
    tenant.database_mode === 'shared'
      ? admin.from('saved_contacts').select('id, category').eq('owner_id', tenant.owner_user_id).limit(500)
      : Promise.resolve({ data: null }),
  ]);

  const catMap = new Map<string, ContactCategory>();
  for (const row of catRes.data ?? []) {
    if (row.id) catMap.set(row.id as string, normalizeCategory(row.category));
  }

  const saved: SearchableConnection[] = savedRows.map((c) => ({
    id: c.id,
    name: c.full_name,
    company: c.business_name,
    jobTitle: c.job_title,
    phone: c.phone,
    email: c.email,
    websiteUrl: c.website_url,
    location: c.location,
    slug: c.slug,
    notes: c.notes,
    category: catMap.get(c.id) ?? 'client',
    source: 'saved',
    createdAt: c.created_at,
  }));

  const leads: SearchableConnection[] = leadRows.map((l) => ({
    id: l.id,
    name: l.customer_name,
    company: l.company_name,
    jobTitle: null,
    phone: l.customer_phone,
    email: l.customer_email,
    websiteUrl: null,
    location: null,
    slug: l.visitor_slug ?? null,
    notes: l.notes,
    category: l.visitor_slug ? 'founder' : 'customer',
    source: 'lead',
    createdAt: l.created_at,
  }));

  const handshakes: SearchableConnection[] = (handshakeRes.data ?? []).map((h) => ({
    id: h.id as string,
    name: String(h.visitor_name ?? ''),
    company: null,
    jobTitle: null,
    phone: (h.visitor_phone as string | null) ?? null,
    email: (h.visitor_email as string | null) ?? null,
    websiteUrl: null,
    location: null,
    slug: null,
    notes: (h.visitor_note as string | null) ?? (h.owner_confirmed ? 'Sealed digital handshake' : 'Pending handshake'),
    category: 'friend',
    source: 'handshake',
    createdAt: String(h.created_at ?? ''),
  }));

  return mergeMemberConnections({ saved, leads, handshakes });
}
