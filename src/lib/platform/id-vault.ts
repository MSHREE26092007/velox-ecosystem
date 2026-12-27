import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import type { IdDocType } from '@/lib/security/id-vault';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/id-vault is server-only.');
}

export interface PublicLockedIdBadge {
  id: string;
  doc_type: IdDocType;
  doc_label: string;
}

export interface OwnerIdDocumentRow {
  id: string;
  doc_type: IdDocType;
  doc_label: string;
  holder_name: string | null;
  issuer: string | null;
  masked_hint: string;
  has_file: boolean;
  has_notes: boolean;
  is_shareable: boolean;
  created_at: string;
}

export interface OwnerIdAccessRequestRow {
  id: string;
  token: string;
  document_id: string;
  doc_label: string;
  doc_type: string;
  requester_name: string;
  requester_phone: string | null;
  requester_email: string | null;
  purpose: string;
  status: 'pending' | 'approved' | 'denied' | 'revoked';
  approved_at: string | null;
  expires_at: string | null;
  view_count: number;
  max_views: number;
  last_viewed_at: string | null;
  created_at: string;
}

/**
 * Returns ONLY public lock badges (id, doc_type, doc_label) for a card.
 * NEVER returns ID numbers, masked digits, files, or notes.
 */
export async function listPublicLockedIdLabels(tenantId: string): Promise<PublicLockedIdBadge[]> {
  try {
    const { data, error } = await getControlPlaneAdmin()
      .from('id_vault_documents')
      .select('id, doc_type, doc_label')
      .eq('tenant_id', tenantId)
      .eq('is_shareable', true)
      .order('created_at', { ascending: true })
      .limit(20);
    if (error || !data) return [];
    return data as PublicLockedIdBadge[];
  } catch {
    return [];
  }
}

export async function listOwnerIdVaultData(tenantId: string): Promise<{
  documents: OwnerIdDocumentRow[];
  requests: OwnerIdAccessRequestRow[];
}> {
  const admin = getControlPlaneAdmin();
  const [docsRes, reqsRes] = await Promise.all([
    admin
      .from('id_vault_documents')
      .select('id, doc_type, doc_label, holder_name, issuer, masked_hint, file_url_ciphertext, notes_ciphertext, is_shareable, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(50),
    admin
      .from('id_access_requests')
      .select('id, token, document_id, requester_name, requester_phone, requester_email, purpose, status, approved_at, expires_at, view_count, max_views, last_viewed_at, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const docRows = (docsRes.data ?? []) as Array<Record<string, unknown>>;
  const docMap = new Map<string, { label: string; type: string }>();
  const documents: OwnerIdDocumentRow[] = docRows.map((d) => {
    const id = String(d.id);
    const label = String(d.doc_label);
    const type = String(d.doc_type);
    docMap.set(id, { label, type });
    return {
      id,
      doc_type: type as IdDocType,
      doc_label: label,
      holder_name: d.holder_name ? String(d.holder_name) : null,
      issuer: d.issuer ? String(d.issuer) : null,
      masked_hint: String(d.masked_hint),
      has_file: Boolean(d.file_url_ciphertext),
      has_notes: Boolean(d.notes_ciphertext),
      is_shareable: Boolean(d.is_shareable),
      created_at: String(d.created_at),
    };
  });

  const requests: OwnerIdAccessRequestRow[] = ((reqsRes.data ?? []) as Array<Record<string, unknown>>).map((r) => {
    const docId = String(r.document_id);
    const doc = docMap.get(docId);
    return {
      id: String(r.id),
      token: String(r.token),
      document_id: docId,
      doc_label: doc?.label ?? 'ID Document',
      doc_type: doc?.type ?? 'other',
      requester_name: String(r.requester_name),
      requester_phone: r.requester_phone ? String(r.requester_phone) : null,
      requester_email: r.requester_email ? String(r.requester_email) : null,
      purpose: String(r.purpose),
      status: String(r.status) as OwnerIdAccessRequestRow['status'],
      approved_at: r.approved_at ? String(r.approved_at) : null,
      expires_at: r.expires_at ? String(r.expires_at) : null,
      view_count: Number(r.view_count ?? 0),
      max_views: Number(r.max_views ?? 3),
      last_viewed_at: r.last_viewed_at ? String(r.last_viewed_at) : null,
      created_at: String(r.created_at),
    };
  });

  return { documents, requests };
}
