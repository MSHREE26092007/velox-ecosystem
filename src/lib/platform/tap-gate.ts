import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getTenantSecretsKey } from '@/lib/platform/env';
import { getSessionUser, showCardTools } from '@/lib/platform/session';
import { signTapPass, verifyTapPass, type TapAuthMethod } from '@/lib/security/tap-gate';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform/tap-gate is server-only.');
}

export const TAP_COOKIE_PREFIX = 'velox_tap_';

export interface NfcSecurityPolicy {
  globalNfcTapOnly: boolean;
  tapSessionMinutes: number;
}

export async function loadNfcSecurityPolicy(): Promise<NfcSecurityPolicy> {
  try {
    const { data } = await getControlPlaneAdmin()
      .from('nfc_security_policy')
      .select('global_nfc_tap_only, tap_session_minutes')
      .eq('id', 1)
      .maybeSingle();
    if (!data) return { globalNfcTapOnly: false, tapSessionMinutes: 15 };
    return {
      globalNfcTapOnly: Boolean(data.global_nfc_tap_only),
      tapSessionMinutes: Math.max(1, Math.min(120, Number(data.tap_session_minutes ?? 15))),
    };
  } catch (err) {
    console.error('[velox] loadNfcSecurityPolicy failed:', err);
    return { globalNfcTapOnly: false, tapSessionMinutes: 15 };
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
