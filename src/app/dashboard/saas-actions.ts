'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import {
  addCrmActivity,
  createSalesDocument,
  createSmartLink,
  revokeSmartLink,
  saveBookingSettings,
  submitDeletionRequest,
  submitVerificationRequest,
  updateAppointmentStatus,
  updateSalesDocumentStatus,
  upsertCrmPipeline,
} from '@/lib/platform/saas';
import { actionTenant } from '@/lib/platform/session';
import { normalizePrivacyFlags } from '@/lib/security/smart-links';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function createSmartLinkAction(input: {
  label: string;
  greeting?: string;
  passcode?: string;
  expiresAt?: string;
  maxViews?: number | null;
  privacyFlags: unknown;
}): Promise<ActionResult<{ token: string; id: string }>> {
  return runAction('createSmartLink', async () => {
    const { user, tenant } = await actionTenant();
    const link = await createSmartLink({
      tenantId: tenant.id,
      createdBy: user.id,
      label: z.string().trim().min(1).max(80).parse(input.label),
      greeting: input.greeting,
      passcode: input.passcode,
      expiresAt: input.expiresAt,
      maxViews: input.maxViews,
      privacyFlags: normalizePrivacyFlags(input.privacyFlags),
    });
    revalidatePath('/dashboard');
    return { token: link.token, id: link.id };
  });
}

export async function revokeSmartLinkAction(linkId: string): Promise<ActionResult<true>> {
  return runAction('revokeSmartLink', async () => {
    const { user, tenant } = await actionTenant();
    await revokeSmartLink(tenant.id, uuidSchema.parse(linkId), user.id);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function saveBookingSettingsAction(input: {
  enabled: boolean;
  slot_minutes: number;
  start_hour: number;
  end_hour: number;
  weekdays: number[];
  meeting_note?: string;
}): Promise<ActionResult<true>> {
  return runAction('saveBookingSettings', async () => {
    const { tenant } = await actionTenant();
    const validSlot = [15, 30, 45, 60].includes(input.slot_minutes) ? input.slot_minutes : 30;
    const start = Math.max(0, Math.min(22, Math.floor(input.start_hour)));
    const end = Math.max(start + 1, Math.min(23, Math.floor(input.end_hour)));
    const weekdays = input.weekdays.filter((d) => d >= 0 && d <= 6);
    await saveBookingSettings({
      tenant_id: tenant.id,
      enabled: Boolean(input.enabled),
      slot_minutes: validSlot,
      start_hour: start,
      end_hour: end,
      weekdays: weekdays.length ? weekdays : [1, 2, 3, 4, 5],
      timezone: 'Asia/Kolkata',
      meeting_note: input.meeting_note?.trim().slice(0, 240) || null,
    });
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function updateAppointmentStatusAction(
  appointmentId: string,
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
): Promise<ActionResult<true>> {
  return runAction('updateAppointmentStatus', async () => {
    const { tenant } = await actionTenant();
    await updateAppointmentStatus(tenant.id, uuidSchema.parse(appointmentId), status);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function createSalesDocumentAction(input: {
  docType: 'quotation' | 'invoice';
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  interState: boolean;
  sellerGstin?: string;
  items: Array<{ name: string; hsn_code?: string; quantity: number; unit_price: number; discount_pct?: number; gst_rate?: number }>;
  notes?: string;
  dueDate?: string;
}): Promise<ActionResult<{ id: string; docNumber: string }>> {
  return runAction('createSalesDocument', async () => {
    const { tenant } = await actionTenant();
    const doc = await createSalesDocument({
      tenantId: tenant.id,
      ...input,
      customerName: z.string().trim().min(2).max(120).parse(input.customerName),
      items: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(120),
            hsn_code: z.string().trim().max(16).optional(),
            quantity: z.coerce.number().positive(),
            unit_price: z.coerce.number().min(0),
            discount_pct: z.coerce.number().min(0).max(100).optional(),
            gst_rate: z.coerce.number().min(0).max(28).optional(),
          })
        )
        .min(1)
        .parse(input.items),
    });
    revalidatePath('/dashboard');
    return { id: doc.id, docNumber: doc.doc_number };
  });
}

export async function updateSalesDocumentStatusAction(
  docId: string,
  status: 'draft' | 'sent' | 'accepted' | 'paid' | 'cancelled'
): Promise<ActionResult<true>> {
  return runAction('updateSalesDocumentStatus', async () => {
    const { tenant } = await actionTenant();
    await updateSalesDocumentStatus(tenant.id, uuidSchema.parse(docId), status);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function updateLeadPipelineAction(input: {
  connectionId: string;
  stage: 'new' | 'contacted' | 'qualified' | 'proposal' | 'won' | 'lost';
  dealValue: number;
  followUpAt?: string;
}): Promise<ActionResult<true>> {
  return runAction('updateLeadPipeline', async () => {
    const { user, tenant } = await actionTenant();
    await upsertCrmPipeline({
      tenantId: tenant.id,
      connectionId: uuidSchema.parse(input.connectionId),
      stage: input.stage,
      dealValue: Number(input.dealValue) || 0,
      followUpAt: input.followUpAt || null,
      actorUserId: user.id,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function addLeadActivityAction(input: {
  connectionId: string;
  kind: 'note' | 'call' | 'whatsapp' | 'email' | 'meeting' | 'quote' | 'stage';
  body: string;
}): Promise<ActionResult<true>> {
  return runAction('addLeadActivity', async () => {
    const { user, tenant } = await actionTenant();
    await addCrmActivity({
      tenantId: tenant.id,
      connectionId: uuidSchema.parse(input.connectionId),
      kind: input.kind,
      body: z.string().trim().min(1).max(1000).parse(input.body),
      actorUserId: user.id,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function submitVerificationAction(input: {
  gstNumber?: string;
  msmeNumber?: string;
  businessLegalName: string;
}): Promise<ActionResult<true>> {
  return runAction('submitVerification', async () => {
    const { user, tenant } = await actionTenant();
    await submitVerificationRequest({
      tenantId: tenant.id,
      actorUserId: user.id,
      gstNumber: input.gstNumber,
      msmeNumber: input.msmeNumber,
      businessLegalName: z.string().trim().min(2).max(120).parse(input.businessLegalName),
    });
    revalidatePath('/dashboard');
    revalidatePath('/owner/saas');
    return true as const;
  });
}

export async function submitDeletionRequestAction(reason: string): Promise<ActionResult<true>> {
  return runAction('submitDeletionRequest', async () => {
    const { user, tenant } = await actionTenant();
    await submitDeletionRequest(tenant.id, user.id, reason);
    revalidatePath('/dashboard');
    revalidatePath('/owner/saas');
    return true as const;
  });
}
