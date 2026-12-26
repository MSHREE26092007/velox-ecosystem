import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { computeGstDocument, isValidGstin, isValidUdyam, normalizeTaxId, type GstLineItemInput } from '@/lib/billing/gst';
import { computeRelationshipScore, type PipelineStage } from '@/lib/networking/matching';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import {
  evaluateSmartLinkAccess,
  normalizePrivacyFlags,
  type CardTheme,
  type PrivacyFlags,
} from '@/lib/security/smart-links';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/saas is server-only.');
}

// ---------------------------------------------------------------------------
// Crypto helpers (passcodes, API keys, webhook HMAC signatures)
// ---------------------------------------------------------------------------

export function hashPasscode(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscode(pin: string, stored: string | null): boolean {
  if (!stored) return true;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actual = scryptSync(pin, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

export function signWebhookPayload(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

// ---------------------------------------------------------------------------
// Audit Logging
// ---------------------------------------------------------------------------

export async function logAudit(params: {
  actorUserId?: string | null;
  actorLabel?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await getControlPlaneAdmin().from('audit_logs').insert({
      actor_user_id: params.actorUserId ?? null,
      actor_label: params.actorLabel ?? null,
      action: params.action,
      target_type: params.targetType ?? null,
      target_id: params.targetId ?? null,
      details: params.details ?? {},
    });
  } catch (err) {
    console.error('[velox] audit log failed:', err);
  }
}

export interface AuditLogRow {
  id: string;
  actor_label: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export async function listAuditLogs(limit = 60): Promise<AuditLogRow[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('audit_logs')
    .select('id, actor_label, action, target_type, target_id, details, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load audit logs: ${error.message}`);
  return (data ?? []) as AuditLogRow[];
}

// ---------------------------------------------------------------------------
// Smart Share Links (revocable, expiring, view-limited, passcode, field privacy)
// ---------------------------------------------------------------------------

export interface SmartLinkRow {
  id: string;
  tenant_id: string;
  token: string;
  label: string;
  greeting: string | null;
  passcode_hash: string | null;
  privacy_flags: PrivacyFlags;
  expires_at: string | null;
  max_views: number | null;
  view_count: number;
  revoked_at: string | null;
  created_at: string;
}

function mapSmartLink(row: Record<string, unknown>): SmartLinkRow {
  return {
    ...(row as unknown as SmartLinkRow),
    privacy_flags: normalizePrivacyFlags(row.privacy_flags),
  };
}

export async function listSmartLinks(tenantId: string): Promise<SmartLinkRow[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('smart_links')
    .select('id, tenant_id, token, label, greeting, passcode_hash, privacy_flags, expires_at, max_views, view_count, revoked_at, created_at')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Could not load smart links: ${error.message}`);
  return (data ?? []).map((row) => mapSmartLink(row as Record<string, unknown>));
}

export async function createSmartLink(params: {
  tenantId: string;
  createdBy: string;
  label: string;
  greeting?: string;
  passcode?: string;
  expiresAt?: string;
  maxViews?: number | null;
  privacyFlags: PrivacyFlags;
}): Promise<SmartLinkRow> {
  const token = randomBytes(9).toString('base64url');
  const expiresIso = params.expiresAt?.trim() ? new Date(params.expiresAt).toISOString() : null;
  const { data, error } = await getControlPlaneAdmin()
    .from('smart_links')
    .insert({
      tenant_id: params.tenantId,
      token,
      label: params.label.trim().slice(0, 80),
      greeting: params.greeting?.trim().slice(0, 240) || null,
      passcode_hash: params.passcode?.trim() ? hashPasscode(params.passcode.trim()) : null,
      privacy_flags: params.privacyFlags,
      expires_at: expiresIso && Number.isFinite(new Date(expiresIso).getTime()) ? expiresIso : null,
      max_views: params.maxViews && params.maxViews > 0 ? Math.floor(params.maxViews) : null,
      created_by: params.createdBy,
    })
    .select('id, tenant_id, token, label, greeting, passcode_hash, privacy_flags, expires_at, max_views, view_count, revoked_at, created_at')
    .single();
  if (error) throw new Error(`Could not create smart link: ${error.message}`);
  await logAudit({
    actorUserId: params.createdBy,
    action: 'smart_link.created',
    targetType: 'smart_link',
    targetId: data.id as string,
    details: { tenant_id: params.tenantId, label: params.label },
  });
  return mapSmartLink(data as Record<string, unknown>);
}

export async function revokeSmartLink(tenantId: string, linkId: string, actorUserId: string): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('smart_links')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', linkId)
    .eq('tenant_id', tenantId);
  if (error) throw new Error(`Could not revoke link: ${error.message}`);
  await logAudit({
    actorUserId,
    action: 'smart_link.revoked',
    targetType: 'smart_link',
    targetId: linkId,
    details: { tenant_id: tenantId },
  });
}

export async function getSmartLinkByToken(token: string): Promise<SmartLinkRow | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('smart_links')
    .select('id, tenant_id, token, label, greeting, passcode_hash, privacy_flags, expires_at, max_views, view_count, revoked_at, created_at')
    .eq('token', token.trim())
    .maybeSingle();
  if (error) throw new Error(`Could not load share link: ${error.message}`);
  return data ? mapSmartLink(data as Record<string, unknown>) : null;
}

export async function recordSmartLinkView(link: SmartLinkRow): Promise<void> {
  if (evaluateSmartLinkAccess({ revokedAt: link.revoked_at, expiresAt: link.expires_at, maxViews: link.max_views, viewCount: link.view_count }) !== 'active') {
    return;
  }
  await getControlPlaneAdmin()
    .from('smart_links')
    .update({ view_count: link.view_count + 1 })
    .eq('id', link.id);
}

// ---------------------------------------------------------------------------
// Card Theme / Profile SaaS Metadata (Founder-editable)
// ---------------------------------------------------------------------------

export async function updateProfileTheme(tenantId: string, ownerUserId: string, theme: CardTheme): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('profiles')
    .update({ card_theme: theme })
    .eq('tenant_id', tenantId)
    .eq('id', ownerUserId);
  if (error) throw new Error(`Could not update theme: ${error.message}`);
}

// ---------------------------------------------------------------------------
// CRM Pipeline & Relationship Timeline
// ---------------------------------------------------------------------------

export interface CrmActivityRow {
  id: string;
  connection_id: string;
  kind: 'note' | 'call' | 'whatsapp' | 'email' | 'meeting' | 'quote' | 'stage';
  body: string;
  created_at: string;
}

export interface CrmPipelineInfo {
  connection_id: string;
  stage: PipelineStage;
  deal_value: number;
  follow_up_at: string | null;
  relationship_score: number;
  activities: CrmActivityRow[];
}

export async function loadCrmMap(tenantId: string): Promise<Record<string, CrmPipelineInfo>> {
  const admin = getControlPlaneAdmin();
  const [{ data: pipelines }, { data: activities }] = await Promise.all([
    admin.from('connection_pipeline').select('connection_id, stage, deal_value, follow_up_at, updated_at').eq('tenant_id', tenantId),
    admin.from('crm_activities').select('id, connection_id, kind, body, created_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(500),
  ]);
  const actMap = new Map<string, CrmActivityRow[]>();
  for (const act of (activities ?? []) as CrmActivityRow[]) {
    const list = actMap.get(act.connection_id) ?? [];
    list.push(act);
    actMap.set(act.connection_id, list);
  }
  const result: Record<string, CrmPipelineInfo> = {};
  for (const p of pipelines ?? []) {
    const acts = actMap.get(p.connection_id as string) ?? [];
    const lastMs = acts[0] ? new Date(acts[0].created_at).getTime() : new Date(p.updated_at as string).getTime();
    const days = Math.max(0, Math.floor((Date.now() - lastMs) / 86_400_000));
    const dealValue = Number(p.deal_value ?? 0);
    const stage = p.stage as PipelineStage;
    result[p.connection_id as string] = {
      connection_id: p.connection_id as string,
      stage,
      deal_value: dealValue,
      follow_up_at: (p.follow_up_at as string | null) ?? null,
      relationship_score: computeRelationshipScore({ stage, activityCount: acts.length, daysSinceLastTouch: days, dealValue }),
      activities: acts,
    };
  }
  for (const [connId, acts] of actMap.entries()) {
    if (!result[connId]) {
      const days = acts[0] ? Math.max(0, Math.floor((Date.now() - new Date(acts[0].created_at).getTime()) / 86_400_000)) : 7;
      result[connId] = {
        connection_id: connId,
        stage: 'new',
        deal_value: 0,
        follow_up_at: null,
        relationship_score: computeRelationshipScore({ stage: 'new', activityCount: acts.length, daysSinceLastTouch: days, dealValue: 0 }),
        activities: acts,
      };
    }
  }
  return result;
}

export async function upsertCrmPipeline(params: {
  tenantId: string;
  connectionId: string;
  stage: PipelineStage;
  dealValue: number;
  followUpAt?: string | null;
  actorUserId: string;
}): Promise<void> {
  const admin = getControlPlaneAdmin();
  const { error } = await admin.from('connection_pipeline').upsert(
    {
      connection_id: params.connectionId,
      tenant_id: params.tenantId,
      stage: params.stage,
      deal_value: Math.max(0, Number.isFinite(params.dealValue) ? params.dealValue : 0),
      follow_up_at: params.followUpAt || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'connection_id' }
  );
  if (error) throw new Error(`Could not save pipeline stage: ${error.message}`);
  await admin.from('crm_activities').insert({
    tenant_id: params.tenantId,
    connection_id: params.connectionId,
    kind: 'stage',
    body: `Stage set to ${params.stage.toUpperCase()}${params.dealValue > 0 ? ` · Deal ₹${params.dealValue.toLocaleString('en-IN')}` : ''}`,
    created_by: params.actorUserId,
  });
}

export async function addCrmActivity(params: {
  tenantId: string;
  connectionId: string;
  kind: CrmActivityRow['kind'];
  body: string;
  actorUserId: string;
}): Promise<void> {
  const { error } = await getControlPlaneAdmin().from('crm_activities').insert({
    tenant_id: params.tenantId,
    connection_id: params.connectionId,
    kind: params.kind,
    body: params.body.trim().slice(0, 1000),
    created_by: params.actorUserId,
  });
  if (error) throw new Error(`Could not save activity note: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Appointment Booking (Conflict-Free Slot Generation)
// ---------------------------------------------------------------------------

export interface BookingSettingsRow {
  tenant_id: string;
  enabled: boolean;
  slot_minutes: number;
  start_hour: number;
  end_hour: number;
  weekdays: number[];
  timezone: string;
  meeting_note: string | null;
}

export interface AppointmentRow {
  id: string;
  tenant_id: string;
  visitor_name: string;
  visitor_email: string | null;
  visitor_phone: string;
  topic: string | null;
  scheduled_start: string;
  duration_minutes: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  created_at: string;
}

export async function getBookingSettings(tenantId: string): Promise<BookingSettingsRow> {
  const { data } = await getControlPlaneAdmin()
    .from('booking_settings')
    .select('tenant_id, enabled, slot_minutes, start_hour, end_hour, weekdays, timezone, meeting_note')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  return (
    (data as BookingSettingsRow | null) ?? {
      tenant_id: tenantId,
      enabled: false,
      slot_minutes: 30,
      start_hour: 10,
      end_hour: 18,
      weekdays: [1, 2, 3, 4, 5],
      timezone: 'Asia/Kolkata',
      meeting_note: null,
    }
  );
}

export async function saveBookingSettings(settings: BookingSettingsRow): Promise<void> {
  const { error } = await getControlPlaneAdmin().from('booking_settings').upsert(
    {
      ...settings,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'tenant_id' }
  );
  if (error) throw new Error(`Could not save booking settings: ${error.message}`);
}

export async function listAppointments(tenantId: string): Promise<AppointmentRow[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('appointments')
    .select('id, tenant_id, visitor_name, visitor_email, visitor_phone, topic, scheduled_start, duration_minutes, status, created_at')
    .eq('tenant_id', tenantId)
    .order('scheduled_start', { ascending: true })
    .limit(100);
  if (error) throw new Error(`Could not load appointments: ${error.message}`);
  return (data ?? []) as AppointmentRow[];
}

export async function getOpenBookingSlots(tenantId: string, daysAhead = 7): Promise<string[]> {
  const settings = await getBookingSettings(tenantId);
  if (!settings.enabled || settings.start_hour >= settings.end_hour) return [];
  const existing = await listAppointments(tenantId);
  const taken = new Set(
    existing
      .filter((a) => a.status !== 'cancelled')
      .map((a) => new Date(a.scheduled_start).getTime())
  );

  // Generate slots in IST (+05:30) cleanly without relying on host timezone.
  const istOffsetMs = 330 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const slots: string[] = [];

  for (let d = 0; d < daysAhead && slots.length < 36; d += 1) {
    const day = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + d));
    const weekday = day.getUTCDay();
    if (!settings.weekdays.includes(weekday)) continue;
    for (let h = settings.start_hour; h < settings.end_hour; h += 1) {
      for (let m = 0; m < 60; m += settings.slot_minutes) {
        const utcMs =
          Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), h, m) - istOffsetMs;
        if (utcMs <= Date.now() + 30 * 60 * 1000) continue;
        if (!taken.has(utcMs)) slots.push(new Date(utcMs).toISOString());
        if (slots.length >= 36) break;
      }
      if (slots.length >= 36) break;
    }
  }
  return slots;
}

export async function createPublicAppointment(params: {
  tenantId: string;
  visitorName: string;
  visitorEmail?: string;
  visitorPhone: string;
  topic?: string;
  scheduledStart: string;
}): Promise<AppointmentRow> {
  const settings = await getBookingSettings(params.tenantId);
  if (!settings.enabled) throw new ActionError('Appointment booking is currently paused for this card.');
  const { data, error } = await getControlPlaneAdmin()
    .from('appointments')
    .insert({
      tenant_id: params.tenantId,
      visitor_name: params.visitorName.trim().slice(0, 120),
      visitor_email: params.visitorEmail?.trim() || null,
      visitor_phone: params.visitorPhone.trim().slice(0, 30),
      topic: params.topic?.trim().slice(0, 240) || null,
      scheduled_start: new Date(params.scheduledStart).toISOString(),
      duration_minutes: settings.slot_minutes,
      status: 'pending',
    })
    .select('id, tenant_id, visitor_name, visitor_email, visitor_phone, topic, scheduled_start, duration_minutes, status, created_at')
    .single();
  if (error) {
    if (error.code === '23505') throw new ActionError('That time slot was just booked. Please pick another slot.');
    throw new Error(`Could not book appointment: ${error.message}`);
  }
  return data as AppointmentRow;
}

export async function updateAppointmentStatus(
  tenantId: string,
  appointmentId: string,
  status: AppointmentRow['status']
): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('appointments')
    .update({ status })
    .eq('id', appointmentId)
    .eq('tenant_id', tenantId);
  if (error) throw new Error(`Could not update appointment: ${error.message}`);
}

// ---------------------------------------------------------------------------
// GST Quotations & Invoices
// ---------------------------------------------------------------------------

export interface SalesDocumentRow {
  id: string;
  tenant_id: string;
  doc_type: 'quotation' | 'invoice';
  doc_number: string;
  status: 'draft' | 'sent' | 'accepted' | 'paid' | 'cancelled';
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  customer_gstin: string | null;
  place_of_supply: string | null;
  inter_state: boolean;
  seller_gstin: string | null;
  items: Array<{
    name: string;
    hsn_code?: string;
    quantity: number;
    unit_price: number;
    discount_pct?: number;
    gst_rate?: number;
    gross: number;
    discount: number;
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
  }>;
  subtotal: number;
  discount_total: number;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  grand_total: number;
  notes: string | null;
  due_date: string | null;
  created_at: string;
}

export async function listSalesDocuments(tenantId: string): Promise<SalesDocumentRow[]> {
  const { data, error } = await getControlPlaneAdmin()
    .from('sales_documents')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`Could not load documents: ${error.message}`);
  return (data ?? []) as SalesDocumentRow[];
}

export async function getSalesDocument(tenantId: string, docId: string): Promise<SalesDocumentRow | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('sales_documents')
    .select('*')
    .eq('tenant_id', tenantId)
    .eq('id', docId)
    .maybeSingle();
  if (error) throw new Error(`Could not load document: ${error.message}`);
  return data as SalesDocumentRow | null;
}

export async function createSalesDocument(params: {
  tenantId: string;
  docType: 'quotation' | 'invoice';
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  interState: boolean;
  sellerGstin?: string;
  items: GstLineItemInput[];
  notes?: string;
  dueDate?: string;
}): Promise<SalesDocumentRow> {
  if (params.customerGstin?.trim() && !isValidGstin(params.customerGstin)) {
    throw new ActionError('Customer GSTIN must be a valid 15-character Indian GST number.');
  }
  const totals = computeGstDocument({ items: params.items, interState: params.interState });
  const admin = getControlPlaneAdmin();
  const { count } = await admin
    .from('sales_documents')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', params.tenantId)
    .eq('doc_type', params.docType);
  const seq = String((count ?? 0) + 1).padStart(4, '0');
  const prefix = params.docType === 'invoice' ? 'INV' : 'QT';
  const docNumber = `VLX-${prefix}-${seq}`;

  const { data, error } = await admin
    .from('sales_documents')
    .insert({
      tenant_id: params.tenantId,
      doc_type: params.docType,
      doc_number: docNumber,
      status: 'draft',
      customer_name: params.customerName.trim().slice(0, 120),
      customer_phone: params.customerPhone?.trim() || null,
      customer_email: params.customerEmail?.trim() || null,
      customer_gstin: params.customerGstin?.trim() ? normalizeTaxId(params.customerGstin) : null,
      place_of_supply: params.placeOfSupply?.trim() || null,
      inter_state: params.interState,
      seller_gstin: params.sellerGstin?.trim() ? normalizeTaxId(params.sellerGstin) : null,
      items: totals.items,
      subtotal: totals.subtotal,
      discount_total: totals.discount_total,
      taxable_total: totals.taxable_total,
      cgst_total: totals.cgst_total,
      sgst_total: totals.sgst_total,
      igst_total: totals.igst_total,
      grand_total: totals.grand_total,
      notes: params.notes?.trim().slice(0, 500) || null,
      due_date: params.dueDate || null,
    })
    .select('*')
    .single();
  if (error) throw new Error(`Could not create ${params.docType}: ${error.message}`);
  return data as SalesDocumentRow;
}

export async function updateSalesDocumentStatus(
  tenantId: string,
  docId: string,
  status: SalesDocumentRow['status']
): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('sales_documents')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', docId)
    .eq('tenant_id', tenantId);
  if (error) throw new Error(`Could not update status: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Consent, Data Deletion & Business Verification (GST / MSME)
// ---------------------------------------------------------------------------

export async function recordConsent(params: {
  tenantId: string;
  subjectEmail?: string | null;
  subjectPhone?: string | null;
  purpose: string;
  granted?: boolean;
}): Promise<void> {
  await getControlPlaneAdmin()
    .from('consent_records')
    .insert({
      tenant_id: params.tenantId,
      subject_email: params.subjectEmail || null,
      subject_phone: params.subjectPhone || null,
      purpose: params.purpose,
      granted: params.granted !== false,
    });
}

export async function listTenantPrivacyData(tenantId: string) {
  const admin = getControlPlaneAdmin();
  const [{ data: consents }, { data: deletions }, { data: verifications }] = await Promise.all([
    admin.from('consent_records').select('id, subject_email, subject_phone, purpose, policy_version, granted, created_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(50),
    admin.from('data_deletion_requests').select('id, reason, status, created_at, reviewed_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(20),
    admin.from('verification_requests').select('id, gst_number, msme_number, business_legal_name, status, reviewer_note, created_at, reviewed_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(10),
  ]);
  return {
    consents: consents ?? [],
    deletions: deletions ?? [],
    verifications: verifications ?? [],
  };
}

export async function submitDeletionRequest(tenantId: string, requestedBy: string, reason: string): Promise<void> {
  const { error } = await getControlPlaneAdmin().from('data_deletion_requests').insert({
    tenant_id: tenantId,
    requested_by: requestedBy,
    reason: reason.trim().slice(0, 500) || null,
    status: 'pending',
  });
  if (error) throw new Error(`Could not submit deletion request: ${error.message}`);
  await logAudit({ actorUserId: requestedBy, action: 'privacy.deletion_requested', targetType: 'tenant', targetId: tenantId });
}

export async function submitVerificationRequest(params: {
  tenantId: string;
  actorUserId: string;
  gstNumber?: string;
  msmeNumber?: string;
  businessLegalName: string;
}): Promise<void> {
  const gst = params.gstNumber?.trim() ? normalizeTaxId(params.gstNumber) : null;
  const msme = params.msmeNumber?.trim() ? normalizeTaxId(params.msmeNumber) : null;
  if (!gst && !msme) throw new ActionError('Provide at least a valid GSTIN or Udyam/MSME number.');
  if (gst && !isValidGstin(gst)) throw new ActionError('Invalid GSTIN format (expected 15 characters like 33AABCU9603R1ZM).');
  if (msme && !isValidUdyam(msme)) throw new ActionError('Invalid Udyam format (expected UDYAM-XX-00-0000000).');

  const admin = getControlPlaneAdmin();
  const { error } = await admin.from('verification_requests').insert({
    tenant_id: params.tenantId,
    gst_number: gst,
    msme_number: msme,
    business_legal_name: params.businessLegalName.trim().slice(0, 120),
    status: 'pending',
  });
  if (error) throw new Error(`Could not submit verification: ${error.message}`);
  await admin.from('profiles').update({ gst_number: gst, msme_number: msme, verification_status: 'pending' }).eq('tenant_id', params.tenantId);
  await logAudit({ actorUserId: params.actorUserId, action: 'verification.submitted', targetType: 'tenant', targetId: params.tenantId, details: { gst, msme } });
}

// ---------------------------------------------------------------------------
// SaaS Admin: Plans, API Keys, Outbound Webhooks, Queues
// ---------------------------------------------------------------------------

export async function loadSaasAdminOverview() {
  const admin = getControlPlaneAdmin();
  const [plans, subs, tenants, profileThemes, verifs, deletions, apiKeys, webhooks, deliveries, audit] = await Promise.all([
    admin.from('saas_plans').select('*').order('price_inr_monthly', { ascending: true }),
    admin.from('tenant_subscriptions').select('*'),
    admin.from('tenants').select('id, full_name, business_name, owner_email, slug, provisioning_state').order('created_at', { ascending: false }).limit(200),
    admin.from('profiles').select('tenant_id, card_theme'),
    admin.from('verification_requests').select('*, tenants(full_name, slug)').order('created_at', { ascending: false }).limit(100),
    admin.from('data_deletion_requests').select('*, tenants(full_name, slug, owner_email)').order('created_at', { ascending: false }).limit(100),
    admin.from('api_keys').select('id, name, key_prefix, scope, last_used_at, revoked_at, created_at').order('created_at', { ascending: false }),
    admin.from('webhooks').select('id, name, url, events, is_active, created_at').order('created_at', { ascending: false }),
    admin.from('webhook_deliveries').select('id, webhook_id, event_type, status_code, ok, error_text, created_at').order('created_at', { ascending: false }).limit(40),
    listAuditLogs(60),
  ]);
  const themeByTenant = new Map<string, string>();
  for (const row of profileThemes.data ?? []) {
    if (row.tenant_id && row.card_theme) {
      themeByTenant.set(row.tenant_id as string, row.card_theme as string);
    }
  }
  return {
    plans: plans.data ?? [],
    subscriptions: subs.data ?? [],
    tenants: (tenants.data ?? []).map((t) => ({
      ...t,
      card_theme: themeByTenant.get(t.id as string) ?? 'emerald',
    })),
    verifications: verifs.data ?? [],
    deletions: deletions.data ?? [],
    apiKeys: apiKeys.data ?? [],
    webhooks: webhooks.data ?? [],
    deliveries: deliveries.data ?? [],
    audit,
  };
}

export async function assignTenantPlan(tenantId: string, planId: string, actorUserId: string): Promise<void> {
  const { error } = await getControlPlaneAdmin().from('tenant_subscriptions').upsert(
    { tenant_id: tenantId, plan_id: planId, status: 'active', updated_at: new Date().toISOString() },
    { onConflict: 'tenant_id' }
  );
  if (error) throw new Error(`Could not update plan: ${error.message}`);
  await logAudit({ actorUserId, action: 'plan.assigned', targetType: 'tenant', targetId: tenantId, details: { plan_id: planId } });
}

export async function reviewVerificationRequest(params: {
  id: string;
  status: 'verified' | 'rejected';
  note?: string;
  actorUserId: string;
}): Promise<void> {
  const admin = getControlPlaneAdmin();
  const { data: req, error: loadErr } = await admin.from('verification_requests').select('tenant_id, gst_number, msme_number').eq('id', params.id).single();
  if (loadErr || !req) throw new ActionError('Verification request not found.');
  const now = new Date().toISOString();
  await admin.from('verification_requests').update({ status: params.status, reviewer_note: params.note?.trim() || null, reviewed_by: params.actorUserId, reviewed_at: now }).eq('id', params.id);
  await admin.from('profiles').update({ verification_status: params.status, gst_number: req.gst_number, msme_number: req.msme_number }).eq('tenant_id', req.tenant_id);
  await logAudit({ actorUserId: params.actorUserId, action: `verification.${params.status}`, targetType: 'tenant', targetId: req.tenant_id as string });
}

export async function reviewDeletionRequest(params: {
  id: string;
  status: 'approved' | 'dismissed';
  actorUserId: string;
}): Promise<void> {
  const admin = getControlPlaneAdmin();
  const { data: req } = await admin.from('data_deletion_requests').select('tenant_id').eq('id', params.id).single();
  if (!req) throw new ActionError('Deletion request not found.');
  await admin.from('data_deletion_requests').update({ status: params.status, reviewed_by: params.actorUserId, reviewed_at: new Date().toISOString() }).eq('id', params.id);
  if (params.status === 'approved') {
    // Soft-suspend immediately so public card access stops right away while preserving relational integrity.
    await admin.from('tenants').update({ provisioning_state: 'suspended' }).eq('id', req.tenant_id);
  }
  await logAudit({ actorUserId: params.actorUserId, action: `privacy.deletion_${params.status}`, targetType: 'tenant', targetId: req.tenant_id as string });
}

export async function createApiKey(name: string, actorUserId: string): Promise<{ id: string; key: string; prefix: string }> {
  const raw = `vlx_live_${randomBytes(24).toString('base64url')}`;
  const prefix = raw.slice(0, 16);
  const { data, error } = await getControlPlaneAdmin()
    .from('api_keys')
    .insert({ name: name.trim().slice(0, 80), key_prefix: prefix, key_hash: hashApiKey(raw), scope: 'read:clients', created_by: actorUserId })
    .select('id')
    .single();
  if (error) throw new Error(`Could not create API key: ${error.message}`);
  await logAudit({ actorUserId, action: 'api_key.created', targetType: 'api_key', targetId: data.id as string, details: { name, prefix } });
  return { id: data.id as string, key: raw, prefix };
}

export async function revokeApiKey(id: string, actorUserId: string): Promise<void> {
  await getControlPlaneAdmin().from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('id', id);
  await logAudit({ actorUserId, action: 'api_key.revoked', targetType: 'api_key', targetId: id });
}

export async function authenticateApiKey(authHeader: string | null): Promise<{ id: string; name: string } | null> {
  if (!authHeader?.startsWith('Bearer vlx_live_')) return null;
  const raw = authHeader.slice(7).trim();
  const hash = hashApiKey(raw);
  const admin = getControlPlaneAdmin();
  const { data } = await admin
    .from('api_keys')
    .select('id, name, revoked_at')
    .eq('key_hash', hash)
    .maybeSingle();
  if (!data || data.revoked_at) return null;
  await admin.from('api_keys').update({ last_used_at: new Date().toISOString() }).eq('id', data.id);
  return { id: data.id as string, name: data.name as string };
}

export async function createWebhook(params: { name: string; url: string; events: string[]; actorUserId: string }): Promise<{ id: string; secret: string }> {
  const url = params.url.trim();
  if (!/^https:\/\//i.test(url)) throw new ActionError('Webhook URL must start with https://');
  const secret = `whsec_${randomBytes(24).toString('base64url')}`;
  const { data, error } = await getControlPlaneAdmin()
    .from('webhooks')
    .insert({ name: params.name.trim().slice(0, 80), url, events: params.events.length ? params.events : ['card_request.created', 'card_request.approved'], signing_secret: secret, created_by: params.actorUserId })
    .select('id')
    .single();
  if (error) throw new Error(`Could not create webhook: ${error.message}`);
  await logAudit({ actorUserId: params.actorUserId, action: 'webhook.created', targetType: 'webhook', targetId: data.id as string, details: { name: params.name, url } });
  return { id: data.id as string, secret };
}

export async function deleteWebhook(id: string, actorUserId: string): Promise<void> {
  await getControlPlaneAdmin().from('webhooks').delete().eq('id', id);
  await logAudit({ actorUserId, action: 'webhook.deleted', targetType: 'webhook', targetId: id });
}

export async function dispatchWebhookEvent(eventType: string, payload: Record<string, unknown>, onlyWebhookId?: string): Promise<void> {
  const admin = getControlPlaneAdmin();
  let query = admin.from('webhooks').select('id, url, events, signing_secret').eq('is_active', true);
  if (onlyWebhookId) query = query.eq('id', onlyWebhookId);
  const { data: hooks } = await query;
  if (!hooks?.length) return;

  const body = JSON.stringify({ event: eventType, timestamp: new Date().toISOString(), data: payload });
  await Promise.all(
    hooks
      .filter((h) => onlyWebhookId || (h.events as string[]).includes(eventType))
      .map(async (hook) => {
        const sig = signWebhookPayload(hook.signing_secret as string, body);
        let statusCode: number | null = null;
        let ok = false;
        let errorText: string | null = null;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const res = await fetch(hook.url as string, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Velox-Event': eventType,
              'X-Velox-Signature': `sha256=${sig}`,
            },
            body,
            signal: controller.signal,
          });
          clearTimeout(timer);
          statusCode = res.status;
          ok = res.ok;
          if (!res.ok) errorText = `HTTP ${res.status}`;
        } catch (err) {
          errorText = err instanceof Error ? err.message.slice(0, 200) : 'Network error';
        }
        await admin.from('webhook_deliveries').insert({
          webhook_id: hook.id,
          event_type: eventType,
          status_code: statusCode,
          ok,
          error_text: errorText,
        });
      })
  );
}
