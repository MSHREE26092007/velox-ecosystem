'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret, encryptSecret } from '@/lib/platform/crypto';
import type { OwnerIdDocumentRow } from '@/lib/platform/id-vault';
import { ActionError, actionTenant } from '@/lib/platform/session';
import { ID_DOC_META, ID_DOC_TYPES, maskIdNumber } from '@/lib/security/id-vault';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

const addDocSchema = z.object({
  docType: z.enum(ID_DOC_TYPES),
  docLabel: z.string().trim().max(80).optional().or(z.literal('')),
  holderName: z.string().trim().max(120).optional().or(z.literal('')),
  issuer: z.string().trim().max(120).optional().or(z.literal('')),
  idNumber: z.string().trim().min(2, 'Enter the ID / document number.').max(80),
  fileUrl: z
    .string()
    .trim()
    .url('Enter a valid https:// document link.')
    .refine((u) => u.startsWith('https://'), 'Only https:// links are allowed.')
    .optional()
    .or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
  isShareable: z.boolean().default(true),
});

export async function addIdVaultDocumentAction(
  input: z.input<typeof addDocSchema>,
): Promise<ActionResult<OwnerIdDocumentRow>> {
  return runAction('addIdVaultDocument', async () => {
    const { tenant } = await actionTenant();
    const d = addDocSchema.parse(input);
    const label = d.docLabel?.trim() || ID_DOC_META[d.docType].defaultLabel;
    const maskedHint = maskIdNumber(d.idNumber);
    const aad = `id-vault:${tenant.id}:${d.docType}`;

    const { data, error } = await getControlPlaneAdmin()
      .from('id_vault_documents')
      .insert({
        tenant_id: tenant.id,
        doc_type: d.docType,
        doc_label: label,
        holder_name: d.holderName || tenant.full_name,
        issuer: d.issuer || null,
        number_ciphertext: encryptSecret(d.idNumber.trim(), `${aad}:num`),
        masked_hint: maskedHint,
        file_url_ciphertext: d.fileUrl ? encryptSecret(d.fileUrl, `${aad}:file`) : null,
        notes_ciphertext: d.notes ? encryptSecret(d.notes, `${aad}:notes`) : null,
        is_shareable: Boolean(d.isShareable),
      })
      .select('id, doc_type, doc_label, holder_name, issuer, masked_hint, file_url_ciphertext, notes_ciphertext, is_shareable, created_at')
      .single();

    if (error || !data) throw new ActionError('Could not save encrypted ID document.');
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return {
      id: String(data.id),
      doc_type: d.docType,
      doc_label: String(data.doc_label),
      holder_name: data.holder_name ? String(data.holder_name) : null,
      issuer: data.issuer ? String(data.issuer) : null,
      masked_hint: String(data.masked_hint),
      has_file: Boolean(data.file_url_ciphertext),
      has_notes: Boolean(data.notes_ciphertext),
      is_shareable: Boolean(data.is_shareable),
      created_at: String(data.created_at),
    };
  });
}

export async function revealIdVaultNumberAction(
  docId: string,
): Promise<ActionResult<{ idNumber: string; fileUrl: string | null; notes: string | null }>> {
  return runAction('revealIdVaultNumber', async () => {
    const { tenant } = await actionTenant();
    const id = uuidSchema.parse(docId);
    const { data } = await getControlPlaneAdmin()
      .from('id_vault_documents')
      .select('doc_type, number_ciphertext, file_url_ciphertext, notes_ciphertext')
      .eq('id', id)
      .eq('tenant_id', tenant.id)
      .maybeSingle();

    if (!data) throw new ActionError('Document not found.');
    const aad = `id-vault:${tenant.id}:${String(data.doc_type)}`;
    return {
      idNumber: decryptSecret(String(data.number_ciphertext), `${aad}:num`),
      fileUrl: data.file_url_ciphertext ? decryptSecret(String(data.file_url_ciphertext), `${aad}:file`) : null,
      notes: data.notes_ciphertext ? decryptSecret(String(data.notes_ciphertext), `${aad}:notes`) : null,
    };
  });
}

export async function toggleIdDocShareableAction(input: {
  docId: string;
  isShareable: boolean;
}): Promise<ActionResult<true>> {
  return runAction('toggleIdDocShareable', async () => {
    const { tenant } = await actionTenant();
    const { error } = await getControlPlaneAdmin()
      .from('id_vault_documents')
      .update({ is_shareable: Boolean(input.isShareable), updated_at: new Date().toISOString() })
      .eq('id', uuidSchema.parse(input.docId))
      .eq('tenant_id', tenant.id);
    if (error) throw new ActionError('Could not update sharing state.');
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function deleteIdVaultDocumentAction(docId: string): Promise<ActionResult<true>> {
  return runAction('deleteIdVaultDocument', async () => {
    const { tenant } = await actionTenant();
    const { error } = await getControlPlaneAdmin()
      .from('id_vault_documents')
      .delete()
      .eq('id', uuidSchema.parse(docId))
      .eq('tenant_id', tenant.id);
    if (error) throw new ActionError('Could not delete document.');
    revalidatePath('/dashboard');
    revalidatePath(`/c/${tenant.slug}`);
    return true as const;
  });
}

export async function decideIdAccessRequestAction(input: {
  requestId: string;
  decision: 'approve' | 'deny' | 'revoke';
  ttlMinutes?: number;
}): Promise<ActionResult<{ status: string; expiresAt: string | null }>> {
  return runAction('decideIdAccessRequest', async () => {
    const { tenant } = await actionTenant();
    const id = uuidSchema.parse(input.requestId);
    const now = Date.now();
    let patch: Record<string, unknown>;
    let expiresAt: string | null = null;
    let status: string;

    if (input.decision === 'approve') {
      const mins = Math.max(5, Math.min(1440, Math.round(input.ttlMinutes ?? 60)));
      expiresAt = new Date(now + mins * 60_000).toISOString();
      status = 'approved';
      patch = {
        status,
        approved_at: new Date(now).toISOString(),
        expires_at: expiresAt,
        max_views: 3,
      };
    } else if (input.decision === 'deny') {
      status = 'denied';
      patch = { status, expires_at: null };
    } else {
      status = 'revoked';
      patch = { status, expires_at: null };
    }

    const { error } = await getControlPlaneAdmin()
      .from('id_access_requests')
      .update(patch)
      .eq('id', id)
      .eq('tenant_id', tenant.id);
    if (error) throw new ActionError('Could not update request status.');
    revalidatePath('/dashboard');
    return { status, expiresAt };
  });
}
