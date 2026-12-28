import { after, NextResponse, type NextRequest } from 'next/server';
import { getCardCode } from '@/lib/platform/card-codes';
import { recordCardView } from '@/lib/platform/card-stats';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret } from '@/lib/platform/crypto';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';
import { attachDashboardUnlockCookie, attachTapPassCookie, loadNfcSecurityPolicy } from '@/lib/platform/tap-gate';
import { constantTimeMatch } from '@/lib/security/tap-gate';
import { normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

// Tapping a pre-assigned /t/<code> card verifies its status (and optional rotating tap secret),
// mints a short-lived HttpOnly HMAC tap-pass cookie, and opens the clean /c/<slug> page.
// If the currently signed-in user owns this card, it also unlocks their /dashboard automatically (iPhone & Android).
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCardCode(raw);
  const go = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url), 307);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  };

  if (!code || !getControlPlaneEnv()) return go('/activate');

  let card;
  try {
    card = await getCardCode(code);
  } catch (error) {
    console.error('[velox] card tap lookup failed:', error instanceof Error ? error.message : error);
    return go(`/activate?code=${code}`);
  }

  if (card?.member_slug && !card.disabled_at) {
    // Check optional rotating secret key if configured on this card code
    const { data: secRow } = await getControlPlaneAdmin()
      .from('card_codes')
      .select('tap_key_ciphertext')
      .eq('code', code)
      .maybeSingle();

    if (secRow?.tap_key_ciphertext) {
      const providedKey = request.nextUrl.searchParams.get('k') ?? '';
      try {
        const expectedKey = decryptSecret(String(secRow.tap_key_ciphertext), `card-tap:${code}`);
        if (!providedKey || !constantTimeMatch(providedKey, expectedKey)) {
          return go('/');
        }
      } catch {
        return go('/');
      }
    }

    const policy = await loadNfcSecurityPolicy();
    let ownerUserId: string | null = null;
    if (card.tenant_id) {
      const [{ data: hw }, { data: tenantRow }] = await Promise.all([
        getControlPlaneAdmin()
          .from('card_hardware_profiles')
          .select('is_lost')
          .eq('tenant_id', card.tenant_id)
          .maybeSingle(),
        getControlPlaneAdmin()
          .from('tenants')
          .select('owner_user_id')
          .eq('id', card.tenant_id)
          .maybeSingle(),
      ]);
      if (hw?.is_lost) {
        return go(`/lost/${code}`);
      }
      ownerUserId = tenantRow?.owner_user_id ? String(tenantRow.owner_user_id) : null;
      after(() => recordCardView(card.tenant_id!, 'nfc').catch(() => undefined));
    }

    const signedInUser = ownerUserId ? await getSessionUser().catch(() => null) : null;
    const isCardOwnerSession = Boolean(signedInUser && ownerUserId && signedInUser.id === ownerUserId);
    const wantDashboard = isCardOwnerSession && request.nextUrl.searchParams.get('dest') === 'dashboard';

    const response = go(wantDashboard ? '/dashboard' : `/c/${card.member_slug}`);
    attachTapPassCookie(response, {
      slug: card.member_slug,
      method: 'card_code',
      ttlMinutes: policy.tapSessionMinutes,
    });
    if (isCardOwnerSession && card.tenant_id && signedInUser) {
      attachDashboardUnlockCookie(response, {
        tenantId: card.tenant_id,
        userId: signedInUser.id,
        method: 'card_code_tap',
        ttlMinutes: policy.dashboardUnlockMinutes,
      });
    }
    return response;
  }

  return go(`/activate?code=${code}`);
}
