'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { encryptSecret } from '@/lib/platform/crypto';
import {
  addRelationshipMemory,
  convertQuoteToInvoice,
  createSecureDocument,
  runImpersonationScan,
  signAndVerifyCredential,
} from '@/lib/platform/features50';
import { actionCardOwner, actionTenant } from '@/lib/platform/session';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function addMemoryAction(input: {
  connectionId: string;
  category: 'fact' | 'preference' | 'objection' | 'milestone' | 'next_step';
  memoryText: string;
}): Promise<ActionResult<true>> {
  return runAction('addMemory', async () => {
    const { user, tenant } = await actionTenant();
    await addRelationshipMemory({
      tenantId: tenant.id,
      connectionId: uuidSchema.parse(input.connectionId),
      category: input.category,
      memoryText: z.string().trim().min(2).max(500).parse(input.memoryText),
      actorUserId: user.id,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function createReferralOfferAction(input: {
  title: string;
  description?: string;
  rewardType: 'percent' | 'flat_inr';
  rewardValue: number;
  category?: string;
}): Promise<ActionResult<true>> {
  return runAction('createReferralOffer', async () => {
    const { tenant } = await actionTenant();
    const { error } = await getControlPlaneAdmin().from('referral_offers').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(3).max(120).parse(input.title),
      description: input.description?.trim().slice(0, 300) || null,
      reward_type: input.rewardType === 'flat_inr' ? 'flat_inr' : 'percent',
      reward_value: Math.max(1, Number(input.rewardValue) || 10),
      category: input.category?.trim().slice(0, 60) || null,
    });
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function createMarketplaceIntentAction(input: {
  kind: 'investor' | 'founder' | 'buyer' | 'supplier';
  title: string;
  industry?: string;
  city?: string;
  ticketOrMoq?: string;
  summary?: string;
}): Promise<ActionResult<true>> {
  return runAction('createMarketplaceIntent', async () => {
    const { tenant } = await actionTenant();
    const kind = z.enum(['investor', 'founder', 'buyer', 'supplier']).parse(input.kind);
    const { error } = await getControlPlaneAdmin().from('marketplace_intents').insert({
      tenant_id: tenant.id,
      kind,
      title: z.string().trim().min(3).max(120).parse(input.title),
      industry: input.industry?.trim().slice(0, 60) || null,
      city: input.city?.trim().slice(0, 60) || null,
      ticket_or_moq: input.ticketOrMoq?.trim().slice(0, 60) || null,
      summary: input.summary?.trim().slice(0, 300) || null,
    });
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    return true as const;
  });
}

export async function createBusinessIntroAction(input: {
  partyAName: string;
  partyAEmail?: string;
  partyBName: string;
  partyBEmail?: string;
  contextNote: string;
}): Promise<ActionResult<{ token: string }>> {
  return runAction('createBusinessIntro', async () => {
    const { tenant } = await actionTenant();
    const token = randomBytes(10).toString('base64url');
    const { error } = await getControlPlaneAdmin().from('business_introductions').insert({
      token,
      introducer_tenant_id: tenant.id,
      party_a_name: z.string().trim().min(2).max(100).parse(input.partyAName),
      party_a_email: input.partyAEmail?.trim() || null,
      party_b_name: z.string().trim().min(2).max(100).parse(input.partyBName),
      party_b_email: input.partyBEmail?.trim() || null,
      context_note: z.string().trim().min(3).max(600).parse(input.contextNote),
    });
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    return { token };
  });
}

export async function respondBusinessIntroAction(
  token: string,
  party: 'a' | 'b',
  decision: 'accepted' | 'declined'
): Promise<ActionResult<true>> {
  return runAction('respondBusinessIntro', async () => {
    const col = party === 'a' ? 'party_a_status' : 'party_b_status';
    const { error } = await getControlPlaneAdmin()
      .from('business_introductions')
      .update({ [col]: decision })
      .eq('token', token);
    if (error) throw new Error(error.message);
    revalidatePath(`/intro/${token}`);
    return true as const;
  });
}

export async function convertQuoteToInvoiceAction(quoteId: string): Promise<ActionResult<{ id: string; docNumber: string }>> {
  return runAction('convertQuoteToInvoice', async () => {
    const { tenant } = await actionTenant();
    const res = await convertQuoteToInvoice(tenant.id, uuidSchema.parse(quoteId));
    revalidatePath('/dashboard');
    return res;
  });
}

export async function submitCredentialAction(input: {
  title: string;
  issuer: string;
  credentialCode?: string;
  evidenceUrl?: string;
}): Promise<ActionResult<true>> {
  return runAction('submitCredential', async () => {
    const { tenant } = await actionTenant();
    const { error } = await getControlPlaneAdmin().from('professional_credentials').insert({
      tenant_id: tenant.id,
      title: z.string().trim().min(2).max(120).parse(input.title),
      issuer: z.string().trim().min(2).max(120).parse(input.issuer),
      credential_code: input.credentialCode?.trim().slice(0, 80) || null,
      evidence_url: input.evidenceUrl?.trim().startsWith('https://') ? input.evidenceUrl.trim() : null,
      status: 'pending',
    });
    if (error) throw new Error(error.message);
    revalidatePath('/dashboard');
    revalidatePath('/owner/security');
    return true as const;
  });
}

export async function createSecureDocAction(input: {
  title: string;
  documentUrl: string;
  passcode?: string;
  watermarkText?: string;
  maxDownloads?: number | null;
  expiresAt?: string;
}): Promise<ActionResult<{ token: string }>> {
  return runAction('createSecureDoc', async () => {
    const { tenant } = await actionTenant();
    const docUrl = z.string().trim().url().parse(input.documentUrl);
    if (!docUrl.startsWith('https://')) throw new Error('Document URL must start with https://');
    const created = await createSecureDocument({
      tenantId: tenant.id,
      title: z.string().trim().min(2).max(120).parse(input.title),
      documentUrl: docUrl,
      passcode: input.passcode,
      watermarkText: input.watermarkText,
      maxDownloads: input.maxDownloads,
      expiresAt: input.expiresAt,
    });
    revalidatePath('/dashboard');
    return { token: created.token as string };
  });
}

export async function requestLoyaltyRedemptionAction(points: number, rewardLabel: string): Promise<ActionResult<true>> {
  return runAction('requestLoyaltyRedemption', async () => {
    const { tenant } = await actionTenant();
    const pts = Math.max(10, Math.floor(Number(points)));
    const admin = getControlPlaneAdmin();
    const { data: ledger } = await admin.from('loyalty_ledger').select('delta').eq('tenant_id', tenant.id);
    const bal = (ledger ?? []).reduce((s, r) => s + Number(r.delta || 0), 0);
    if (pts > bal) throw new Error(`Insufficient points (available: ${bal}).`);
    await admin.from('loyalty_redemptions').insert({
      tenant_id: tenant.id,
      points: pts,
      reward_label: z.string().trim().min(2).max(120).parse(rewardLabel),
      status: 'pending',
    });
    await admin.from('loyalty_ledger').insert({
      tenant_id: tenant.id,
      delta: -pts,
      reason: `Redemption: ${rewardLabel.slice(0, 80)}`,
    });
    revalidatePath('/dashboard');
    return true as const;
  });
}

// Founder-only Security & Trust actions
export async function verifyAndSignCredentialAction(credentialId: string): Promise<ActionResult<{ keyId: string }>> {
  return runAction('verifyAndSignCredential', async () => {
    const owner = await actionCardOwner();
    const res = await signAndVerifyCredential(uuidSchema.parse(credentialId), owner.id);
    revalidatePath('/owner/security');
    return { keyId: res.keyId };
  });
}

export async function runImpersonationScanAction(): Promise<ActionResult<{ scannedRequests: number; alertsCreated: number }>> {
  return runAction('runImpersonationScan', async () => {
    const owner = await actionCardOwner();
    const res = await runImpersonationScan(owner.id);
    revalidatePath('/owner/security');
    return res;
  });
}

export async function updateImpersonationAlertAction(id: string, status: 'dismissed' | 'confirmed_fraud'): Promise<ActionResult<true>> {
  return runAction('updateImpersonationAlert', async () => {
    await actionCardOwner();
    await getControlPlaneAdmin()
      .from('impersonation_alerts')
      .update({ status, reviewed_at: new Date().toISOString() })
      .eq('id', uuidSchema.parse(id));
    revalidatePath('/owner/security');
    return true as const;
  });
}

export async function registerNtag424KeyAction(input: {
  tenantId: string;
  tagUidHex: string;
  aesKeyHex: string;
  keyLabel?: string;
}): Promise<ActionResult<true>> {
  return runAction('registerNtag424Key', async () => {
    await actionCardOwner();
    const uid = input.tagUidHex.trim().toUpperCase();
    const keyHex = input.aesKeyHex.trim().toUpperCase();
    if (!/^[0-9A-F]{14}$/.test(uid)) throw new Error('NTAG 424 DNA UID must be 14 hex chars (7 bytes).');
    if (!/^[0-9A-F]{32}$/.test(keyHex)) throw new Error('AES-128 key must be 32 hex chars (16 bytes).');
    const { error } = await getControlPlaneAdmin().from('nfc_hardware_keys').upsert(
      {
        tenant_id: uuidSchema.parse(input.tenantId),
        tag_uid_hex: uid,
        key_label: input.keyLabel?.trim().slice(0, 60) || 'NTAG424-SUN',
        aes_key_hex_ciphertext: encryptSecret(keyHex, `ntag424:${uid}`),
        last_counter: 0,
        is_active: true,
      },
      { onConflict: 'tag_uid_hex' }
    );
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');
    return true as const;
  });
}
