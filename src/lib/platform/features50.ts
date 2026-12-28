import { createHash, randomBytes } from 'node:crypto';
import { computeCompatibilityScore } from '@/lib/networking/matching';
import { fetchTenantConnectionsForHub, type ScopedConnectionsQueryClient } from '@/lib/networking/hub-queries';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret, encryptSecret } from '@/lib/platform/crypto';
import { hashPasscode, logAudit } from '@/lib/platform/saas';
import { ActionError } from '@/lib/platform/session';
import { detectImpersonationRisks } from '@/lib/security/impersonation';
import { generateCredentialKeyPair, signCredentialPayload, verifyCredentialSignature } from '@/lib/security/signed-credentials';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/features50 is server-only.');
}

// ---------------------------------------------------------------------------
// 1. Relationship Memories (#4)
// ---------------------------------------------------------------------------

export async function listRelationshipMemories(tenantId: string) {
  const { data, error } = await getControlPlaneAdmin()
    .from('relationship_memories')
    .select('id, connection_id, category, memory_text, source, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load relationship memories: ${error.message}`);
  return data ?? [];
}

export async function addRelationshipMemory(params: {
  tenantId: string;
  connectionId: string;
  category: 'fact' | 'preference' | 'objection' | 'milestone' | 'next_step';
  memoryText: string;
  source?: 'manual' | 'ai';
  actorUserId: string;
}) {
  const { error } = await getControlPlaneAdmin().from('relationship_memories').insert({
    tenant_id: params.tenantId,
    connection_id: params.connectionId,
    category: params.category,
    memory_text: params.memoryText.trim().slice(0, 500),
    source: params.source ?? 'manual',
    created_by: params.actorUserId,
  });
  if (error) throw new Error(`Could not save memory: ${error.message}`);
}

// ---------------------------------------------------------------------------
// 2. Heatmap (#13), Mutual Connections (#11), Recommendations (#9, #10), Timeline (#16)
// ---------------------------------------------------------------------------

export async function recordHeatmapHit(tenantId: string, now = Date.now()) {
  const ist = new Date(now + 330 * 60 * 1000);
  const weekday = ist.getUTCDay();
  const hour = ist.getUTCHours();
  const admin = getControlPlaneAdmin();
  const { data: existing } = await admin
    .from('card_tap_heatmap')
    .select('hits')
    .eq('tenant_id', tenantId)
    .eq('weekday_ist', weekday)
    .eq('hour_ist', hour)
    .maybeSingle();
  await admin.from('card_tap_heatmap').upsert(
    {
      tenant_id: tenantId,
      weekday_ist: weekday,
      hour_ist: hour,
      hits: Number(existing?.hits ?? 0) + 1,
    },
    { onConflict: 'tenant_id,weekday_ist,hour_ist' }
  );
}

export async function loadNetworkingHubData(tenantId: string) {
  const admin = getControlPlaneAdmin();
  const [heatmap, timeline, offers, intents, intros, dirAll, myLeads] = await Promise.all([
    admin.from('card_tap_heatmap').select('weekday_ist, hour_ist, hits').eq('tenant_id', tenantId),
    admin.from('crm_activities').select('id, connection_id, kind, body, created_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(30),
    admin.from('referral_offers').select('*, tenants(full_name, business_name, slug)').eq('is_active', true).order('created_at', { ascending: false }).limit(30),
    admin.from('marketplace_intents').select('*, tenants(full_name, business_name, slug)').eq('is_active', true).order('created_at', { ascending: false }).limit(50),
    admin.from('business_introductions').select('*').eq('introducer_tenant_id', tenantId).order('created_at', { ascending: false }).limit(20),
    admin.from('directory_listings').select('tenant_id, industry, city, bio, looking_for, tenants(full_name, business_name, slug)').limit(80),
    fetchTenantConnectionsForHub(admin as unknown as ScopedConnectionsQueryClient, tenantId),
  ]);

  const myDir = (dirAll.data ?? []).find((d) => d.tenant_id === tenantId);
  const myDirTags = (d: { bio?: unknown; looking_for?: unknown } | undefined) =>
    [...String(d?.bio ?? '').split(/\W+/), String(d?.looking_for ?? '')]
      .map((w) => w.trim().toLowerCase())
      .filter((w) => w.length >= 4);

  const recommendations = (dirAll.data ?? [])
    .filter((d) => d.tenant_id !== tenantId)
    .map((d) => {
      const tObj = (Array.isArray(d.tenants) ? d.tenants[0] : d.tenants) as { full_name?: string; business_name?: string; slug?: string } | null;
      const scored = computeCompatibilityScore(
        { industry: myDir?.industry as string, city: myDir?.city as string, tags: myDirTags(myDir) },
        { industry: d.industry as string, city: d.city as string, tags: myDirTags(d) }
      );
      return {
        tenant_id: d.tenant_id as string,
        full_name: tObj?.full_name ?? 'Member',
        business_name: tObj?.business_name ?? null,
        slug: tObj?.slug ?? '',
        industry: (d.industry as string | null) ?? null,
        city: (d.city as string | null) ?? null,
        score: scored.score,
        reasons: scored.reasons,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  const myEmails = new Set((myLeads.data ?? []).map((l) => String(l.customer_email ?? '').toLowerCase()).filter(Boolean));
  const myPhones = new Set((myLeads.data ?? []).map((l) => String(l.customer_phone ?? '').replace(/[^\d]/g, '').slice(-10)).filter((p) => p.length === 10));

  return {
    heatmap: (heatmap.data ?? []) as Array<{ weekday_ist: number; hour_ist: number; hits: number }>,
    timeline: (timeline.data ?? []) as Array<{ id: string; connection_id: string; kind: string; body: string; created_at: string }>,
    offers: (offers.data ?? []).map((o) => {
      const tObj = (Array.isArray(o.tenants) ? o.tenants[0] : o.tenants) as { full_name?: string; slug?: string } | null;
      return {
        id: o.id as string,
        title: o.title as string,
        description: (o.description as string | null) ?? null,
        reward_type: o.reward_type as 'percent' | 'flat_inr',
        reward_value: Number(o.reward_value),
        category: (o.category as string | null) ?? null,
        owner_name: tObj?.full_name ?? 'Member',
        owner_slug: tObj?.slug ?? '',
      };
    }),
    intents: (intents.data ?? []).map((i) => {
      const tObj = (Array.isArray(i.tenants) ? i.tenants[0] : i.tenants) as { full_name?: string; business_name?: string; slug?: string } | null;
      return {
        id: i.id as string,
        tenant_id: i.tenant_id as string,
        kind: i.kind as 'investor' | 'founder' | 'buyer' | 'supplier',
        title: i.title as string,
        industry: (i.industry as string | null) ?? null,
        city: (i.city as string | null) ?? null,
        ticket_or_moq: (i.ticket_or_moq as string | null) ?? null,
        owner_name: tObj?.full_name ?? 'Member',
        owner_slug: tObj?.slug ?? '',
      };
    }),
    introductions: (intros.data ?? []) as Array<{
      id: string;
      token: string;
      party_a_name: string;
      party_a_status: string;
      party_b_name: string;
      party_b_status: string;
      context_note: string;
      created_at: string;
    }>,
    recommendations,
    knownNetworkCount: myEmails.size + myPhones.size,
  };
}

// ---------------------------------------------------------------------------
// 3. Revenue Attribution (#37) & Quote -> Invoice (#32)
// ---------------------------------------------------------------------------

export async function loadRevenueAttribution(tenantId: string) {
  const admin = getControlPlaneAdmin();
  const [docs, orders, stats] = await Promise.all([
    admin.from('sales_documents').select('doc_type, status, grand_total, attribution_channel').eq('tenant_id', tenantId),
    admin.from('payment_orders').select('amount_inr, status, provider').eq('tenant_id', tenantId).eq('status', 'paid'),
    admin.from('card_view_stats').select('views, nfc_taps, qr_scans').eq('tenant_id', tenantId),
  ]);

  const byChannel: Record<string, number> = {};
  let invoicedTotal = 0;
  let quotedTotal = 0;
  for (const d of docs.data ?? []) {
    const val = Number(d.grand_total || 0);
    if (d.doc_type === 'invoice' && d.status !== 'cancelled') {
      invoicedTotal += val;
      const ch = String(d.attribution_channel || 'direct');
      byChannel[ch] = (byChannel[ch] ?? 0) + val;
    } else if (d.doc_type === 'quotation' && d.status !== 'cancelled') {
      quotedTotal += val;
    }
  }
  const onlinePaidTotal = (orders.data ?? []).reduce((s, o) => s + Number(o.amount_inr || 0), 0);
  const views = (stats.data ?? []).reduce((s, r) => s + Number(r.views || 0), 0);
  const nfcTaps = (stats.data ?? []).reduce((s, r) => s + Number(r.nfc_taps || 0), 0);
  const qrScans = (stats.data ?? []).reduce((s, r) => s + Number(r.qr_scans || 0), 0);

  return { invoicedTotal, quotedTotal, onlinePaidTotal, byChannel, views, nfcTaps, qrScans };
}

export async function convertQuoteToInvoice(tenantId: string, quoteId: string) {
  const admin = getControlPlaneAdmin();
  const { data: quote, error } = await admin
    .from('sales_documents')
    .select('*')
    .eq('id', quoteId)
    .eq('tenant_id', tenantId)
    .eq('doc_type', 'quotation')
    .single();
  if (error || !quote) throw new ActionError('Quotation not found.');

  const { count } = await admin
    .from('sales_documents')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', tenantId)
    .eq('doc_type', 'invoice');
  const docNumber = `VLX-INV-${String((count ?? 0) + 1).padStart(4, '0')}`;

  const { data: inv, error: insertErr } = await admin
    .from('sales_documents')
    .insert({
      tenant_id: tenantId,
      doc_type: 'invoice',
      doc_number: docNumber,
      source_quote_id: quote.id,
      attribution_channel: quote.attribution_channel || 'direct',
      status: 'draft',
      customer_name: quote.customer_name,
      customer_phone: quote.customer_phone,
      customer_email: quote.customer_email,
      customer_gstin: quote.customer_gstin,
      place_of_supply: quote.place_of_supply,
      inter_state: quote.inter_state,
      seller_gstin: quote.seller_gstin,
      items: quote.items,
      subtotal: quote.subtotal,
      discount_total: quote.discount_total,
      taxable_total: quote.taxable_total,
      cgst_total: quote.cgst_total,
      sgst_total: quote.sgst_total,
      igst_total: quote.igst_total,
      grand_total: quote.grand_total,
      notes: quote.notes,
      due_date: quote.due_date,
    })
    .select('id, doc_number')
    .single();
  if (insertErr) throw new Error(`Could not convert quote: ${insertErr.message}`);
  await admin.from('sales_documents').update({ status: 'accepted' }).eq('id', quote.id);
  return { id: inv.id as string, docNumber: inv.doc_number as string };
}

// ---------------------------------------------------------------------------
// 4. Ed25519 Signed Credentials (#42, #48)
// ---------------------------------------------------------------------------

async function getOrCreateSigningKey(): Promise<{ keyId: string; publicKeyPem: string; privateKeyPem: string }> {
  const admin = getControlPlaneAdmin();
  const { data: active } = await admin
    .from('signing_keys')
    .select('key_id, public_key_pem, private_key_ciphertext')
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();

  if (active) {
    return {
      keyId: active.key_id as string,
      publicKeyPem: active.public_key_pem as string,
      privateKeyPem: decryptSecret(active.private_key_ciphertext as string, `signing-key:${active.key_id}`),
    };
  }

  const pair = generateCredentialKeyPair();
  const keyId = `vlx-ed25519-${randomBytes(4).toString('hex')}`;
  await admin.from('signing_keys').insert({
    key_id: keyId,
    algorithm: 'Ed25519',
    public_key_pem: pair.publicKeyPem,
    private_key_ciphertext: encryptSecret(pair.privateKeyPem, `signing-key:${keyId}`),
    is_active: true,
  });
  return { keyId, ...pair };
}

export async function signAndVerifyCredential(credentialId: string, actorUserId: string) {
  const admin = getControlPlaneAdmin();
  const { data: cred } = await admin
    .from('professional_credentials')
    .select('*, tenants(slug, full_name, business_name)')
    .eq('id', credentialId)
    .single();
  if (!cred) throw new ActionError('Credential not found.');

  const key = await getOrCreateSigningKey();
  const tObj = (Array.isArray(cred.tenants) ? cred.tenants[0] : cred.tenants) as { slug?: string; full_name?: string; business_name?: string } | null;
  const now = new Date().toISOString();
  const payload = {
    credential_id: cred.id,
    tenant_slug: tObj?.slug ?? '',
    holder: tObj?.full_name ?? '',
    business: tObj?.business_name ?? '',
    title: cred.title,
    issuer: cred.issuer,
    credential_code: cred.credential_code ?? null,
    verified_at: now,
    key_id: key.keyId,
  };
  const signatureB64 = signCredentialPayload(payload, key.privateKeyPem);

  await admin
    .from('professional_credentials')
    .update({
      status: 'verified',
      signature_payload: payload,
      signature_b64: signatureB64,
      signer_key_id: key.keyId,
      verified_at: now,
    })
    .eq('id', credentialId);

  await logAudit({ actorUserId, action: 'credential.signed_verified', targetType: 'credential', targetId: credentialId });
  return { signatureB64, keyId: key.keyId };
}

export async function verifyPublicCredential(credentialId: string) {
  const admin = getControlPlaneAdmin();
  const { data: cred } = await admin
    .from('professional_credentials')
    .select('id, title, issuer, credential_code, status, verified_at, signature_payload, signature_b64, signer_key_id, tenants(full_name, business_name, slug)')
    .eq('id', credentialId)
    .maybeSingle();
  if (!cred) return null;

  let cryptoValid = false;
  if (cred.status === 'verified' && cred.signature_payload && cred.signature_b64 && cred.signer_key_id) {
    const { data: key } = await admin
      .from('signing_keys')
      .select('public_key_pem')
      .eq('key_id', cred.signer_key_id)
      .maybeSingle();
    if (key?.public_key_pem) {
      cryptoValid = verifyCredentialSignature(
        cred.signature_payload as Record<string, unknown>,
        cred.signature_b64 as string,
        key.public_key_pem as string
      );
    }
  }
  return { cred, cryptoValid };
}

// ---------------------------------------------------------------------------
// 5. Secure Document Exchange (#49)
// ---------------------------------------------------------------------------

export async function createSecureDocument(params: {
  tenantId: string;
  title: string;
  documentUrl: string;
  mimeLabel?: string;
  passcode?: string;
  watermarkText?: string;
  maxDownloads?: number | null;
  expiresAt?: string;
}) {
  const token = randomBytes(12).toString('base64url');
  const sha256 = createHash('sha256').update(`${params.title}|${params.documentUrl}|${Date.now()}`).digest('hex');
  const { data, error } = await getControlPlaneAdmin()
    .from('secure_documents')
    .insert({
      tenant_id: params.tenantId,
      token,
      title: params.title.trim().slice(0, 120),
      document_url: params.documentUrl.trim(),
      mime_label: params.mimeLabel?.trim().slice(0, 20) || 'PDF',
      sha256_hex: sha256,
      passcode_hash: params.passcode?.trim() ? hashPasscode(params.passcode.trim()) : null,
      watermark_text: params.watermarkText?.trim().slice(0, 80) || null,
      max_downloads: params.maxDownloads && params.maxDownloads > 0 ? params.maxDownloads : null,
      expires_at: params.expiresAt ? new Date(params.expiresAt).toISOString() : null,
    })
    .select('id, token')
    .single();
  if (error) throw new Error(`Could not create secure document: ${error.message}`);
  return data;
}

// ---------------------------------------------------------------------------
// 6. Impersonation Scan (#50)
// ---------------------------------------------------------------------------

export async function runImpersonationScan(actorUserId: string) {
  const admin = getControlPlaneAdmin();
  const [tenantsRes, requestsRes, profilesRes] = await Promise.all([
    admin.from('tenants').select('id, slug, full_name, business_name, phone').limit(500),
    admin.from('card_requests').select('id, requested_slug, full_name, business_name, phone, upi_id, status').eq('status', 'pending').limit(200),
    admin.from('profiles').select('tenant_id, upi_id, gst_number').limit(500),
  ]);

  const profMap = new Map<string, { upi_id?: string | null; gst_number?: string | null }>();
  for (const p of profilesRes.data ?? []) {
    if (p.tenant_id) profMap.set(p.tenant_id as string, { upi_id: p.upi_id as string | null, gst_number: p.gst_number as string | null });
  }

  const existing = (tenantsRes.data ?? []).map((t) => ({
    id: t.id as string,
    slug: t.slug as string,
    full_name: t.full_name as string,
    business_name: t.business_name as string | null,
    phone: t.phone as string | null,
    upi_id: profMap.get(t.id as string)?.upi_id ?? null,
    gst_number: profMap.get(t.id as string)?.gst_number ?? null,
  }));

  let created = 0;
  for (const req of requestsRes.data ?? []) {
    const matches = detectImpersonationRisks(
      {
        slug: req.requested_slug as string,
        full_name: req.full_name as string,
        business_name: req.business_name as string | null,
        phone: req.phone as string | null,
        upi_id: req.upi_id as string | null,
      },
      existing
    );
    for (const m of matches.slice(0, 2)) {
      await admin.from('impersonation_alerts').insert({
        source_type: 'card_request',
        source_id: req.id as string,
        candidate_slug: req.requested_slug as string,
        candidate_name: (req.business_name || req.full_name) as string,
        matched_tenant_id: m.matchedTenantId,
        matched_slug: m.matchedSlug,
        risk_score: m.riskScore,
        reasons: m.reasons,
        status: 'open',
      });
      created += 1;
    }
  }

  await logAudit({ actorUserId, action: 'security.impersonation_scan', details: { alerts_created: created } });
  return { scannedRequests: (requestsRes.data ?? []).length, alertsCreated: created };
}
