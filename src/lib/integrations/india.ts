import { isValidGstin, normalizeTaxId } from '@/lib/billing/gst';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { getControlPlaneAdmin, type TenantWithSecret } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/integrations/india is server-only.');
}

export async function lookupGstinLive(gstinInput: string): Promise<{
  gstin: string;
  legalName: string | null;
  tradeName: string | null;
  status: string | null;
  state: string | null;
  raw: Record<string, unknown>;
}> {
  const gstin = normalizeTaxId(gstinInput);
  if (!isValidGstin(gstin)) {
    throw new ActionError('Invalid GSTIN format. Expected 15 characters (e.g. 33AABCU9603R1ZM).');
  }

  const baseUrl = process.env.GST_API_BASE_URL?.trim().replace(/\/+$/, '');
  const apiKey = process.env.GST_API_KEY?.trim();
  const missing: string[] = [];
  if (!baseUrl) missing.push('GST_API_BASE_URL');
  if (!apiKey) missing.push('GST_API_KEY');
  if (missing.length > 0) {
    throw new IntegrationNotConfiguredError(
      'Live GSTIN lookup API credentials are not configured yet. Regex format check is valid; add GSP API credentials to fetch live government records.',
      missing
    );
  }

  const res = await fetch(`${baseUrl}/taxpayers/search?gstin=${encodeURIComponent(gstin)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'x-api-key': apiKey!,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GST lookup API failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const raw = (await res.json()) as Record<string, unknown>;
  const data = (raw.data as Record<string, unknown> | undefined) ?? raw;

  return {
    gstin,
    legalName: (data.lgnm ?? data.legal_name ?? null) as string | null,
    tradeName: (data.tradeNam ?? data.trade_name ?? null) as string | null,
    status: (data.sts ?? data.status ?? null) as string | null,
    state: (data.stj ?? data.state ?? null) as string | null,
    raw,
  };
}

interface IndiaMartLeadRow {
  UNIQUE_QUERY_ID?: string;
  SENDER_NAME?: string;
  SENDER_MOBILE?: string;
  SENDER_EMAIL?: string;
  SENDER_COMPANY?: string;
  QUERY_MESSAGE?: string;
  QUERY_PRODUCT_NAME?: string;
}

export async function syncIndiaMartLeads(tenant: TenantWithSecret): Promise<{ fetched: number; imported: number }> {
  const crmKey = process.env.INDIAMART_CRM_KEY?.trim();
  if (!crmKey) {
    throw new IntegrationNotConfiguredError(
      'IndiaMART CRM Pull API key is not configured yet.',
      ['INDIAMART_CRM_KEY']
    );
  }

  const url = `https://mapi.indiamart.com/wservce/crm/crmListing/v2/?glusr_crm_key=${encodeURIComponent(crmKey)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`IndiaMART API failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const payload = (await res.json()) as { RESPONSE?: IndiaMartLeadRow[] };
  const rows = Array.isArray(payload.RESPONSE) ? payload.RESPONSE : [];

  const admin = getControlPlaneAdmin();
  const db = getTenantDb(tenant);
  let imported = 0;

  for (const row of rows) {
    const extId = row.UNIQUE_QUERY_ID?.trim();
    if (!extId || !row.SENDER_NAME) continue;

    const { error: dedupeErr } = await admin.from('external_lead_imports').insert({
      tenant_id: tenant.id,
      source: 'indiamart',
      external_id: extId,
      payload: row as unknown as Record<string, unknown>,
    });
    if (dedupeErr) continue; // Already imported

    const notes = [row.QUERY_PRODUCT_NAME ? `Product: ${row.QUERY_PRODUCT_NAME}` : '', row.QUERY_MESSAGE ?? '']
      .filter(Boolean)
      .join(' — ')
      .slice(0, 500);

    const { error: insertErr } = await db.from('connections').insert({
      vendor_id: tenant.owner_user_id,
      customer_name: row.SENDER_NAME.slice(0, 120),
      customer_phone: (row.SENDER_MOBILE || '').slice(0, 30) || 'Not provided',
      customer_email: row.SENDER_EMAIL || null,
      company_name: row.SENDER_COMPANY || null,
      notes: `[IndiaMART] ${notes}`.trim(),
    });
    if (!insertErr) imported += 1;
  }

  return { fetched: rows.length, imported };
}
