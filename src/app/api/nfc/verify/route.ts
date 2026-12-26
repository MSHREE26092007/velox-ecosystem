import { NextResponse } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret } from '@/lib/platform/crypto';
import { verifyNtag424SunTap } from '@/lib/security/ntag424';

export const dynamic = 'force-dynamic';

/**
 * Real NXP NTAG 424 DNA SDM/SUN cryptographic verification endpoint.
 * Query params: uid (14 hex chars), ctr (integer counter), cmac (16 hex chars).
 * Requires compatible NTAG 424 DNA hardware tags registered in public.nfc_hardware_keys.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const uid = (url.searchParams.get('uid') ?? '').trim().toUpperCase();
  const ctrRaw = url.searchParams.get('ctr') ?? '';
  const cmac = (url.searchParams.get('cmac') ?? '').trim().toUpperCase();

  if (!/^[0-9A-F]{14}$/.test(uid) || !/^\d+$/.test(ctrRaw) || !/^[0-9A-F]{16}$/.test(cmac)) {
    return NextResponse.json(
      { ok: false, error: 'Provide uid (14 hex), ctr (integer), and cmac (16 hex) from an NTAG 424 DNA tap.' },
      { status: 400 }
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
    return NextResponse.json(
      { ok: false, authentic: false, hardwareRequired: 'NTAG 424 DNA', error: 'No active NTAG 424 DNA key registered for this UID.' },
      { status: 404 }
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
    return NextResponse.json({ ok: false, authentic: false, replay: true, error: 'Replayed tap counter rejected.' }, { status: 409 });
  }
  if (!check.authentic) {
    return NextResponse.json({ ok: false, authentic: false, error: 'CMAC verification failed — possible cloned tag.' }, { status: 403 });
  }

  await admin
    .from('nfc_hardware_keys')
    .update({ last_counter: counter, last_verified_at: new Date().toISOString() })
    .eq('id', keyRow.id);

  return NextResponse.json({ ok: true, authentic: true, counter, tenantId: keyRow.tenant_id });
}
