import { after, NextResponse, type NextRequest } from 'next/server';
import { recordCardView } from '@/lib/platform/card-stats';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret } from '@/lib/platform/crypto';
import { getSessionUser } from '@/lib/platform/session';
import { attachDashboardUnlockCookie, attachTapPassCookie, loadNfcSecurityPolicy } from '@/lib/platform/tap-gate';
import { verifyNtag424SunTap } from '@/lib/security/ntag424';

export const dynamic = 'force-dynamic';

function securityBlockHtml(title: string, message: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Velox Connect</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090b;color:#f4f4f5;font-family:system-ui,-apple-system,sans-serif;padding:24px"><div style="max-width:420px;border:1px solid rgba(244,63,94,.4);background:#18181b;border-radius:24px;padding:28px;text-align:center"><h1 style="margin:0 0 8px;font-size:20px;color:#fda4af">${title}</h1><p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#a1a1aa">${message}</p><a href="/" style="display:inline-block;padding:10px 18px;border-radius:12px;background:#10b981;color:#09090b;font-weight:700;font-size:13px;text-decoration:none">Back to Velox Connect</a></div></body></html>`;
}

/**
 * Cryptographic NFC tap redirect route for NXP NTAG 424 DNA SDM/SUN cards.
 * Programmed URL on chip: https://velox-connect.vercel.app/t/tap?uid=<14hex>&ctr=<int>&cmac=<16hex>
 * Verifies AES-128 CMAC + replay counter, mints a short-lived HttpOnly slug-bound cookie, and
 * redirects to the clean /c/<slug> URL (stripping uid/ctr/cmac so copied URLs cannot be reused).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const uid = (url.searchParams.get('uid') ?? '').trim().toUpperCase();
  const ctrRaw = url.searchParams.get('ctr') ?? '';
  const cmac = (url.searchParams.get('cmac') ?? '').trim().toUpperCase();

  if (!/^[0-9A-F]{14}$/.test(uid) || !/^\d+$/.test(ctrRaw) || !/^[0-9A-F]{16}$/.test(cmac)) {
    return new NextResponse(
      securityBlockHtml('Invalid NFC Tap Signature', 'This link is missing valid cryptographic NTAG 424 DNA tap parameters.'),
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  const counter = Number(ctrRaw);
  const admin = getControlPlaneAdmin();
  const { data: keyRow } = await admin
    .from('nfc_hardware_keys')
    .select('id, tenant_id, aes_key_hex_ciphertext, last_counter, is_active')
    .eq('tag_uid_hex', uid)
    .maybeSingle();

  if (!keyRow || !keyRow.is_active) {
    return new NextResponse(
      securityBlockHtml('Card Deactivated or Unknown', 'This NFC card is not authorized or has been locked by the Velox Connect owner.'),
      { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  const aesKeyHex = decryptSecret(keyRow.aes_key_hex_ciphertext as string, `ntag424:${uid}`);
  const check = verifyNtag424SunTap({
    aesKeyHex,
    piccUidHex: uid,
    readCounter: counter,
    receivedCmacHex: cmac,
    lastCounter: Number(keyRow.last_counter ?? 0),
  });

  if (check.replay) {
    return new NextResponse(
      securityBlockHtml('Replayed Link Blocked', 'This link was already used. Tap the physical Velox NFC card again to unlock.'),
      { status: 409, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }
  if (!check.authentic) {
    return new NextResponse(
      securityBlockHtml('Counterfeit Signature Rejected', 'The cryptographic signature did not match this authentic Velox NFC card.'),
      { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  const [{ data: tenant }, policy, signedInUser] = await Promise.all([
    admin.from('tenants').select('id, slug, owner_user_id, provisioning_state').eq('id', keyRow.tenant_id).maybeSingle(),
    loadNfcSecurityPolicy(),
    getSessionUser().catch(() => null),
  ]);

  if (!tenant || tenant.provisioning_state !== 'active') {
    return new NextResponse(
      securityBlockHtml('Card Paused', 'This card is not active right now. Please contact Velox Connect.'),
      { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
    );
  }

  await admin
    .from('nfc_hardware_keys')
    .update({ last_counter: counter, last_verified_at: new Date().toISOString() })
    .eq('id', keyRow.id);

  after(() => recordCardView(String(tenant.id), 'nfc').catch(() => undefined));

  const isCardOwnerSession = Boolean(signedInUser && tenant.owner_user_id && signedInUser.id === String(tenant.owner_user_id));
  const wantDashboard = isCardOwnerSession && url.searchParams.get('dest') === 'dashboard';

  const response = NextResponse.redirect(new URL(wantDashboard ? '/dashboard' : `/c/${tenant.slug}`, request.url), 307);
  response.headers.set('Cache-Control', 'no-store');
  attachTapPassCookie(response, {
    slug: String(tenant.slug),
    method: 'ntag424_cmac',
    ttlMinutes: policy.tapSessionMinutes,
  });
  if (isCardOwnerSession && signedInUser) {
    attachDashboardUnlockCookie(response, {
      tenantId: String(tenant.id),
      userId: signedInUser.id,
      method: 'ntag424_cmac',
      ttlMinutes: policy.dashboardUnlockMinutes,
    });
  }
  return response;
}
