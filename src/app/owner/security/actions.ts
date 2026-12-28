'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { encryptSecret } from '@/lib/platform/crypto';
import { getTenantSecretsKey } from '@/lib/platform/env';
import { actionCardOwner } from '@/lib/platform/session';
import {
  deriveNtagWritePassword,
  generateNtag424AesKeyHex,
} from '@/lib/security/tap-gate';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function toggleGlobalNfcLockAction(input: {
  enabled: boolean;
  tapSessionMinutes?: number;
}): Promise<ActionResult<{ enabled: boolean; tapSessionMinutes: number }>> {
  return runAction('toggleGlobalNfcLock', async () => {
    await actionCardOwner();
    const mins = Math.max(1, Math.min(120, Math.round(input.tapSessionMinutes ?? 15)));
    const { error } = await getControlPlaneAdmin()
      .from('nfc_security_policy')
      .upsert(
        {
          id: 1,
          global_nfc_tap_only: Boolean(input.enabled),
          tap_session_minutes: mins,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');
    revalidatePath('/directory');
    return { enabled: Boolean(input.enabled), tapSessionMinutes: mins };
  });
}

export async function toggleTenantNfcLockAction(input: {
  tenantId: string;
  enabled: boolean;
}): Promise<ActionResult<true>> {
  return runAction('toggleTenantNfcLock', async () => {
    await actionCardOwner();
    const id = uuidSchema.parse(input.tenantId);
    const { error } = await getControlPlaneAdmin()
      .from('tenants')
      .update({ nfc_tap_only: Boolean(input.enabled) })
      .eq('id', id);
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');
    return true as const;
  });
}

export async function provisionNtag424KeyAction(input: {
  tenantId: string;
  tagUidHex: string;
  keyLabel?: string;
}): Promise<ActionResult<{ uidHex: string; aesKeyHex: string; sdmUrlTemplate: string }>> {
  return runAction('provisionNtag424Key', async () => {
    await actionCardOwner();
    const uid = input.tagUidHex.trim().replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
    if (!/^[0-9A-F]{14}$/.test(uid)) {
      throw new Error('NTAG 424 DNA UID must be exactly 14 hex characters (7 bytes).');
    }
    const aesKeyHex = generateNtag424AesKeyHex();
    const { error } = await getControlPlaneAdmin()
      .from('nfc_hardware_keys')
      .upsert(
        {
          tenant_id: uuidSchema.parse(input.tenantId),
          tag_uid_hex: uid,
          key_label: input.keyLabel?.trim().slice(0, 60) || 'NTAG424-SUN',
          aes_key_hex_ciphertext: encryptSecret(aesKeyHex, `ntag424:${uid}`),
          last_counter: 0,
          is_active: true,
        },
        { onConflict: 'tag_uid_hex' },
      );
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');

    const origin = (process.env.NEXT_PUBLIC_APP_URL || VELOX_SITE_ORIGIN).replace(/\/$/, '');
    const sdmUrlTemplate = `${origin}/t/tap?uid=00000000000000&ctr=000000&cmac=0000000000000000`;
    return { uidHex: uid, aesKeyHex, sdmUrlTemplate };
  });
}

export async function toggleNtag424KeyActiveAction(input: {
  keyId: string;
  isActive: boolean;
}): Promise<ActionResult<true>> {
  return runAction('toggleNtag424KeyActive', async () => {
    await actionCardOwner();
    const { error } = await getControlPlaneAdmin()
      .from('nfc_hardware_keys')
      .update({ is_active: Boolean(input.isActive) })
      .eq('id', uuidSchema.parse(input.keyId));
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');
    return true as const;
  });
}

export async function deriveChipWriteLockPasswordAction(
  tagUidHex: string,
): Promise<ActionResult<{ uidHex: string; pwdHex: string; packHex: string }>> {
  return runAction('deriveChipWriteLockPassword', async () => {
    await actionCardOwner();
    return deriveNtagWritePassword({
      masterSecret: getTenantSecretsKey(),
      uidHex: tagUidHex,
    });
  });
}

export async function toggleGlobalDashboardNfcLockAction(input: {
  enabled: boolean;
  dashboardUnlockMinutes?: number;
}): Promise<ActionResult<{ enabled: boolean; dashboardUnlockMinutes: number }>> {
  return runAction('toggleGlobalDashboardNfcLock', async () => {
    await actionCardOwner();
    const mins = Math.max(5, Math.min(240, Math.round(input.dashboardUnlockMinutes ?? 15)));
    const { error } = await getControlPlaneAdmin()
      .from('nfc_security_policy')
      .upsert(
        {
          id: 1,
          global_dashboard_nfc_lock: Boolean(input.enabled),
          dashboard_unlock_minutes: mins,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');
    revalidatePath('/dashboard');
    return { enabled: Boolean(input.enabled), dashboardUnlockMinutes: mins };
  });
}

export async function toggleTenantDashboardNfcLockAction(input: {
  tenantId: string;
  enabled: boolean;
}): Promise<ActionResult<true>> {
  return runAction('toggleTenantDashboardNfcLock', async () => {
    await actionCardOwner();
    const id = uuidSchema.parse(input.tenantId);
    const { error } = await getControlPlaneAdmin()
      .from('tenants')
      .update({ dashboard_nfc_lock_enabled: Boolean(input.enabled) })
      .eq('id', id);
    if (error) throw new Error(error.message);
    revalidatePath('/owner/security');
    revalidatePath('/dashboard');
    return true as const;
  });
}
