'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret, encryptSecret } from '@/lib/platform/crypto';
import { getTenantSecretsKey } from '@/lib/platform/env';
import { actionCardOwner } from '@/lib/platform/session';
import { constantTimeMatch, deriveNtagWritePassword } from '@/lib/security/tap-gate';
import type { ActionResult } from '@/types/platform';

export interface Ntag216LockRecord {
  id: string;
  tenant_id: string | null;
  member_name: string | null;
  member_slug: string | null;
  card_uid: string;
  chip_model: string;
  pwd_hex: string;
  pack_hex: string;
  is_write_locked: boolean;
  hardware_applied_at: string | null;
  updated_at: string;
}

function normalizeUid(raw: string): string {
  return raw.trim().replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
}

/**
 * Generates (or retrieves existing) unique founder-only NTAG 216 write-protection password (PWD + PACK),
 * encrypts both with AES-256-GCM in Supabase (public.ntag216_locks), and returns them exclusively to the admin.
 */
export async function autoGenerateAndSaveCardLockAction(input: {
  tenantId?: string | null;
  cardUid: string;
  chipModel?: string;
}): Promise<ActionResult<Ntag216LockRecord>> {
  return runAction('autoGenerateAndSaveCardLock', async () => {
    await actionCardOwner();
    const uid = normalizeUid(input.cardUid);
    if (uid.length < 8 || uid.length > 20 || uid.length % 2 !== 0) {
      throw new Error('Enter a valid NFC chip UID in hex (e.g. 04:AA:BB:CC:DD:11:22).');
    }
    const tenantId = input.tenantId ? z.string().uuid().parse(input.tenantId) : null;
    const chipModel = (input.chipModel?.trim() || 'NTAG216').slice(0, 30);
    const admin = getControlPlaneAdmin();

    const { data: existing } = await admin
      .from('ntag216_locks')
      .select('id, tenant_id, card_uid, chip_model, pwd_ciphertext, pack_ciphertext, is_write_locked, hardware_applied_at, updated_at')
      .eq('card_uid', uid)
      .maybeSingle();

    if (existing) {
      let updatedRow = existing;
      if (tenantId && existing.tenant_id !== tenantId) {
        const { data: patched } = await admin
          .from('ntag216_locks')
          .update({ tenant_id: tenantId, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
          .select('id, tenant_id, card_uid, chip_model, pwd_ciphertext, pack_ciphertext, is_write_locked, hardware_applied_at, updated_at')
          .single();
        if (patched) updatedRow = patched;
      }
      const pwdHex = decryptSecret(String(updatedRow.pwd_ciphertext), `ntag216-pwd:${uid}`);
      const packHex = decryptSecret(String(updatedRow.pack_ciphertext), `ntag216-pack:${uid}`);
      revalidatePath('/admin/encode');
      return {
        id: String(updatedRow.id),
        tenant_id: updatedRow.tenant_id ? String(updatedRow.tenant_id) : null,
        member_name: null,
        member_slug: null,
        card_uid: uid,
        chip_model: String(updatedRow.chip_model),
        pwd_hex: pwdHex,
        pack_hex: packHex,
        is_write_locked: Boolean(updatedRow.is_write_locked),
        hardware_applied_at: updatedRow.hardware_applied_at ? String(updatedRow.hardware_applied_at) : null,
        updated_at: String(updatedRow.updated_at),
      };
    }

    const derived = deriveNtagWritePassword({
      masterSecret: getTenantSecretsKey(),
      uidHex: uid,
    });
    const nowIso = new Date().toISOString();

    const { data: inserted, error } = await admin
      .from('ntag216_locks')
      .insert({
        tenant_id: tenantId,
        card_uid: uid,
        chip_model: chipModel,
        pwd_ciphertext: encryptSecret(derived.pwdHex, `ntag216-pwd:${uid}`),
        pack_ciphertext: encryptSecret(derived.packHex, `ntag216-pack:${uid}`),
        is_write_locked: true,
        updated_at: nowIso,
      })
      .select('id, tenant_id, card_uid, chip_model, is_write_locked, hardware_applied_at, updated_at')
      .single();

    if (error || !inserted) throw new Error(error?.message || 'Could not save password lock.');
    revalidatePath('/admin/encode');

    return {
      id: String(inserted.id),
      tenant_id: inserted.tenant_id ? String(inserted.tenant_id) : null,
      member_name: null,
      member_slug: null,
      card_uid: uid,
      chip_model: String(inserted.chip_model),
      pwd_hex: derived.pwdHex,
      pack_hex: derived.packHex,
      is_write_locked: Boolean(inserted.is_write_locked),
      hardware_applied_at: null,
      updated_at: String(inserted.updated_at),
    };
  });
}

export async function listNtag216LocksAction(): Promise<ActionResult<Ntag216LockRecord[]>> {
  return runAction('listNtag216Locks', async () => {
    await actionCardOwner();
    const admin = getControlPlaneAdmin();
    const { data: rows, error } = await admin
      .from('ntag216_locks')
      .select('id, tenant_id, card_uid, chip_model, pwd_ciphertext, pack_ciphertext, is_write_locked, hardware_applied_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    if (!rows || rows.length === 0) return [];

    const tenantIds = Array.from(new Set(rows.map((r) => r.tenant_id).filter(Boolean).map(String)));
    const tenantMap = new Map<string, { full_name: string; slug: string }>();
    if (tenantIds.length > 0) {
      const { data: tenants } = await admin
        .from('tenants')
        .select('id, full_name, slug')
        .in('id', tenantIds);
      for (const t of (tenants ?? []) as Array<{ id: string; full_name: string; slug: string }>) {
        tenantMap.set(t.id, { full_name: t.full_name, slug: t.slug });
      }
    }

    return rows.map((r) => {
      const uid = String(r.card_uid);
      const t = r.tenant_id ? tenantMap.get(String(r.tenant_id)) : undefined;
      return {
        id: String(r.id),
        tenant_id: r.tenant_id ? String(r.tenant_id) : null,
        member_name: t?.full_name ?? null,
        member_slug: t?.slug ?? null,
        card_uid: uid,
        chip_model: String(r.chip_model),
        pwd_hex: decryptSecret(String(r.pwd_ciphertext), `ntag216-pwd:${uid}`),
        pack_hex: decryptSecret(String(r.pack_ciphertext), `ntag216-pack:${uid}`),
        is_write_locked: Boolean(r.is_write_locked),
        hardware_applied_at: r.hardware_applied_at ? String(r.hardware_applied_at) : null,
        updated_at: String(r.updated_at),
      };
    });
  });
}

export async function checkNtag216LockStatusAction(
  cardUid: string,
): Promise<ActionResult<{ locked: boolean; chipModel: string | null }>> {
  return runAction('checkNtag216LockStatus', async () => {
    await actionCardOwner();
    const uid = normalizeUid(cardUid);
    if (!uid) return { locked: false, chipModel: null };
    const { data } = await getControlPlaneAdmin()
      .from('ntag216_locks')
      .select('is_write_locked, chip_model')
      .eq('card_uid', uid)
      .maybeSingle();
    return {
      locked: Boolean(data?.is_write_locked),
      chipModel: data?.chip_model ? String(data.chip_model) : null,
    };
  });
}

export async function verifyNtag216WritePasswordAction(input: {
  cardUid: string;
  password: string;
}): Promise<ActionResult<{ valid: boolean }>> {
  return runAction('verifyNtag216WritePassword', async () => {
    await actionCardOwner();
    const uid = normalizeUid(input.cardUid);
    const attempt = input.password.trim().replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
    if (!attempt) return { valid: false };

    const { data } = await getControlPlaneAdmin()
      .from('ntag216_locks')
      .select('pwd_ciphertext')
      .eq('card_uid', uid)
      .maybeSingle();
    if (!data) return { valid: false };

    const expected = decryptSecret(String(data.pwd_ciphertext), `ntag216-pwd:${uid}`).toUpperCase();
    return { valid: constantTimeMatch(attempt, expected) };
  });
}

export async function markNtag216HardwareAppliedAction(input: {
  lockId: string;
  applied: boolean;
}): Promise<ActionResult<true>> {
  return runAction('markNtag216HardwareApplied', async () => {
    await actionCardOwner();
    const { error } = await getControlPlaneAdmin()
      .from('ntag216_locks')
      .update({
        hardware_applied_at: input.applied ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', z.string().uuid().parse(input.lockId));
    if (error) throw new Error(error.message);
    revalidatePath('/admin/encode');
    return true as const;
  });
}

export async function toggleNtag216WriteLockAction(input: {
  lockId: string;
  isWriteLocked: boolean;
}): Promise<ActionResult<true>> {
  return runAction('toggleNtag216WriteLock', async () => {
    await actionCardOwner();
    const { error } = await getControlPlaneAdmin()
      .from('ntag216_locks')
      .update({
        is_write_locked: Boolean(input.isWriteLocked),
        updated_at: new Date().toISOString(),
      })
      .eq('id', z.string().uuid().parse(input.lockId));
    if (error) throw new Error(error.message);
    revalidatePath('/admin/encode');
    return true as const;
  });
}
