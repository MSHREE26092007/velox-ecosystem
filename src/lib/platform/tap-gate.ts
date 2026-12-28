import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getTenantSecretsKey } from '@/lib/platform/env';
import { getSessionUser, showCardTools } from '@/lib/platform/session';
import {
  normalizeUidHex,
  signDashboardUnlock,
  signTapPass,
  verifyDashboardUnlock,
  verifyTapPass,
  type DashboardUnlockMethod,
  type TapAuthMethod,
} from '@/lib/security/tap-gate';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/tap-gate is server-only.');
}

export const TAP_COOKIE_PREFIX = 'velox_tap_';
export const DASHBOARD_UNLOCK_COOKIE = 'velox_dash_unlock';

export interface NfcSecurityPolicy {
  globalNfcTapOnly: boolean;
  tapSessionMinutes: number;
  globalDashboardNfcLock: boolean;
  dashboardUnlockMinutes: number;
}

export async function loadNfcSecurityPolicy(): Promise<NfcSecurityPolicy> {
  try {
    const { data } = await getControlPlaneAdmin()
      .from('nfc_security_policy')
      .select('global_nfc_tap_only, tap_session_minutes, global_dashboard_nfc_lock, dashboard_unlock_minutes')
      .eq('id', 1)
      .maybeSingle();
    if (!data) {
      return {
        globalNfcTapOnly: false,
        tapSessionMinutes: 15,
        globalDashboardNfcLock: true,
        dashboardUnlockMinutes: 15,
      };
    }
    return {
      globalNfcTapOnly: Boolean(data.global_nfc_tap_only),
      tapSessionMinutes: Math.max(1, Math.min(120, Number(data.tap_session_minutes ?? 15))),
      globalDashboardNfcLock: data.global_dashboard_nfc_lock !== false,
      dashboardUnlockMinutes: Math.max(5, Math.min(240, Number(data.dashboard_unlock_minutes ?? 15))),
    };
  } catch (err) {
    console.error('[velox] loadNfcSecurityPolicy failed:', err);
    return {
      globalNfcTapOnly: false,
      tapSessionMinutes: 15,
      globalDashboardNfcLock: true,
      dashboardUnlockMinutes: 15,
    };
  }
}

export async function isTenantLockedById(tenantId: string): Promise<boolean> {
  try {
    const { data } = await getControlPlaneAdmin()
      .from('tenants')
      .select('nfc_tap_only')
      .eq('id', tenantId)
      .maybeSingle();
    return Boolean(data?.nfc_tap_only);
  } catch {
    return false;
  }
}

/** Attaches a short-lived HttpOnly HMAC-SHA256 tap pass cookie scoped to a single card slug. */
export function attachTapPassCookie(
  response: NextResponse,
  params: { slug: string; method: TapAuthMethod; ttlMinutes: number },
): void {
  const cleanSlug = params.slug.trim().toLowerCase();
  const token = signTapPass({
    slug: cleanSlug,
    method: params.method,
    ttlMinutes: params.ttlMinutes,
    secret: getTenantSecretsKey(),
  });
  response.cookies.set(`${TAP_COOKIE_PREFIX}${cleanSlug}`, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: `/c/${cleanSlug}`,
    maxAge: Math.max(60, Math.min(params.ttlMinutes, 120) * 60),
  });
}

export async function hasValidTapPassCookie(slug: string): Promise<boolean> {
  try {
    const cleanSlug = slug.trim().toLowerCase();
    const jar = await cookies();
    const token = jar.get(`${TAP_COOKIE_PREFIX}${cleanSlug}`)?.value;
    if (!token) return false;
    return Boolean(
      verifyTapPass({
        token,
        expectedSlug: cleanSlug,
        secret: getTenantSecretsKey(),
      }),
    );
  } catch {
    return false;
  }
}

export async function evaluateCardAccess(params: {
  tenantId: string;
  slug: string;
  ownerUserId: string;
}): Promise<{
  allowed: boolean;
  locked: boolean;
  reason: 'public' | 'nfc_tap' | 'owner' | 'nfc_required';
}> {
  const [policy, tenantTapOnly] = await Promise.all([
    loadNfcSecurityPolicy(),
    isTenantLockedById(params.tenantId),
  ]);
  const locked = policy.globalNfcTapOnly || tenantTapOnly;
  if (!locked) {
    return { allowed: true, locked: false, reason: 'public' };
  }

  if (await hasValidTapPassCookie(params.slug)) {
    return { allowed: true, locked: true, reason: 'nfc_tap' };
  }

  const signedIn = (await cookies()).getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  if (signedIn) {
    const [user, isFounder] = await Promise.all([
      getSessionUser().catch(() => null),
      showCardTools().catch(() => false),
    ]);
    if (isFounder || (user && user.id === params.ownerUserId)) {
      return { allowed: true, locked: true, reason: 'owner' };
    }
  }

  return { allowed: false, locked: true, reason: 'nfc_required' };
}

// ---------------------------------------------------------------- Dashboard NFC Tap-to-Unlock

export function attachDashboardUnlockCookie(
  response: NextResponse,
  params: { tenantId: string; userId: string; method: DashboardUnlockMethod; ttlMinutes: number },
): void {
  const maxAge = Math.max(60, Math.min(params.ttlMinutes, 240) * 60);
  const token = signDashboardUnlock({
    tenantId: params.tenantId,
    userId: params.userId,
    method: params.method,
    ttlMinutes: params.ttlMinutes,
    secret: getTenantSecretsKey(),
  });
  response.cookies.set(DASHBOARD_UNLOCK_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  });
}

export function clearDashboardUnlockCookie(response: NextResponse): void {
  response.cookies.set(DASHBOARD_UNLOCK_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export interface BoundNfcCredentials {
  tenantLockEnabled: boolean;
  uidHexSet: Set<string>;
  cardCodes: string[];
  hasAnyCard: boolean;
}

/** Loads every physical NFC credential bound to this member (card_uid, card_codes, NTAG 424 keys). */
export async function loadTenantBoundNfcCredentials(tenantId: string): Promise<BoundNfcCredentials> {
  const admin = getControlPlaneAdmin();
  const [tenantRes, codesRes, keysRes] = await Promise.all([
    admin.from('tenants').select('card_uid, dashboard_nfc_lock_enabled').eq('id', tenantId).maybeSingle(),
    admin.from('card_codes').select('code, chip_uid, disabled_at').eq('tenant_id', tenantId).is('disabled_at', null),
    admin.from('nfc_hardware_keys').select('tag_uid_hex, is_active').eq('tenant_id', tenantId).eq('is_active', true),
  ]);

  const uidHexSet = new Set<string>();
  const cardCodes: string[] = [];

  const mainUid = normalizeUidHex(tenantRes.data?.card_uid as string | null | undefined);
  if (mainUid) uidHexSet.add(mainUid);

  for (const row of codesRes.data ?? []) {
    if (row.code) cardCodes.push(String(row.code).toUpperCase());
    const uid = normalizeUidHex(row.chip_uid as string | null | undefined);
    if (uid) uidHexSet.add(uid);
  }
  for (const row of keysRes.data ?? []) {
    const uid = normalizeUidHex(row.tag_uid_hex as string | null | undefined);
    if (uid) uidHexSet.add(uid);
  }

  return {
    tenantLockEnabled: tenantRes.data?.dashboard_nfc_lock_enabled !== false,
    uidHexSet,
    cardCodes,
    hasAnyCard: uidHexSet.size > 0 || cardCodes.length > 0,
  };
}

/**
 * Checks whether the signed-in member's /dashboard is unlocked via physical NFC tap.
 * Anti-lockout: if a member has NO physical NFC card bound yet, returns `unlocked: true` with `reason: 'no_card_bound'`.
 */
export async function evaluateDashboardUnlock(params: {
  tenantId: string;
  userId: string;
}): Promise<{
  unlocked: boolean;
  lockRequired: boolean;
  hasAnyCard: boolean;
  cardCodes: string[];
  reason: 'unlocked_tap' | 'lock_disabled' | 'no_card_bound' | 'nfc_tap_required';
  expiresAtUnix: number | null;
  ttlMinutes: number;
}> {
  const [policy, bound] = await Promise.all([
    loadNfcSecurityPolicy(),
    loadTenantBoundNfcCredentials(params.tenantId),
  ]);

  if (!policy.globalDashboardNfcLock || !bound.tenantLockEnabled) {
    return {
      unlocked: true,
      lockRequired: false,
      hasAnyCard: bound.hasAnyCard,
      cardCodes: bound.cardCodes,
      reason: 'lock_disabled',
      expiresAtUnix: null,
      ttlMinutes: policy.dashboardUnlockMinutes,
    };
  }

  if (!bound.hasAnyCard) {
    return {
      unlocked: true,
      lockRequired: false,
      hasAnyCard: false,
      cardCodes: [],
      reason: 'no_card_bound',
      expiresAtUnix: null,
      ttlMinutes: policy.dashboardUnlockMinutes,
    };
  }

  try {
    const jar = await cookies();
    const token = jar.get(DASHBOARD_UNLOCK_COOKIE)?.value;
    const payload = verifyDashboardUnlock({
      token,
      expectedTenantId: params.tenantId,
      expectedUserId: params.userId,
      secret: getTenantSecretsKey(),
    });
    if (payload) {
      return {
        unlocked: true,
        lockRequired: true,
        hasAnyCard: true,
        cardCodes: bound.cardCodes,
        reason: 'unlocked_tap',
        expiresAtUnix: payload.exp,
        ttlMinutes: policy.dashboardUnlockMinutes,
      };
    }
  } catch {
    // Fall through to locked
  }

  return {
    unlocked: false,
    lockRequired: true,
    hasAnyCard: true,
    cardCodes: bound.cardCodes,
    reason: 'nfc_tap_required',
    expiresAtUnix: null,
    ttlMinutes: policy.dashboardUnlockMinutes,
  };
}
