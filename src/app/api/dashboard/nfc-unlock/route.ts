import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import {
  attachDashboardUnlockCookie,
  clearDashboardUnlockCookie,
  loadNfcSecurityPolicy,
  loadTenantBoundNfcCredentials,
} from '@/lib/platform/tap-gate';
import { constantTimeMatch, extractCardCodeFromUrl, normalizeUidHex } from '@/lib/security/tap-gate';

export const dynamic = 'force-dynamic';

const UnlockSchema = z.object({
  cardUid: z.string().trim().max(64).optional(),
  records: z.array(z.string().max(400)).max(12).optional(),
});

/** Verifies that the tapped physical NFC card belongs strictly to the signed-in member's tenant. */
export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    return NextResponse.json({ error: 'No active card account found.' }, { status: 404 });
  }

  const parsed = UnlockSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid NFC scan payload.' }, { status: 400 });
  }

  const scannedUid = normalizeUidHex(parsed.data.cardUid);
  const scannedCodes = (parsed.data.records ?? [])
    .map(extractCardCodeFromUrl)
    .filter((c): c is string => Boolean(c));

  if (!scannedUid && scannedCodes.length === 0) {
    return NextResponse.json({ error: 'Could not read card UID or Velox code from this NFC tag.' }, { status: 400 });
  }

  const [policy, bound] = await Promise.all([
    loadNfcSecurityPolicy(),
    loadTenantBoundNfcCredentials(tenant.id),
  ]);

  if (!bound.hasAnyCard) {
    return NextResponse.json({ error: 'No NFC card is linked to your account yet.' }, { status: 400 });
  }

  let matchedUid = false;
  if (scannedUid) {
    for (const allowedUid of bound.uidHexSet) {
      if (constantTimeMatch(scannedUid, allowedUid)) {
        matchedUid = true;
        break;
      }
    }
  }

  let matchedCode = false;
  if (!matchedUid && scannedCodes.length > 0) {
    for (const code of scannedCodes) {
      if (bound.cardCodes.some((allowed) => constantTimeMatch(code, allowed))) {
        matchedCode = true;
        break;
      }
    }
  }

  if (!matchedUid && !matchedCode) {
    return NextResponse.json(
      { error: 'This NFC card does not match your account. Please tap your own Velox card.' },
      { status: 403 },
    );
  }

  const response = NextResponse.json({
    ok: true,
    method: matchedUid ? 'web_nfc_uid' : 'card_code_tap',
    unlockMinutes: policy.dashboardUnlockMinutes,
  });
  attachDashboardUnlockCookie(response, {
    tenantId: tenant.id,
    userId: user.id,
    method: matchedUid ? 'web_nfc_uid' : 'card_code_tap',
    ttlMinutes: policy.dashboardUnlockMinutes,
  });
  return response;
}

/** Immediately locks the member's dashboard by clearing the HttpOnly NFC unlock cookie. */
export async function DELETE() {
  const response = NextResponse.json({ ok: true, locked: true });
  clearDashboardUnlockCookie(response);
  return response;
}
