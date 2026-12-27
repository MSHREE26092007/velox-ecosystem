import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSessionUser } from '@/lib/platform/session';
import { parseAndCheckClientData, parseAttestationObject, resolveRpId } from '@/lib/security/webauthn';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  clientDataJSON: z.string().min(10),
  attestationObject: z.string().min(10),
  deviceLabel: z.string().trim().min(1).max(80).optional(),
  transports: z.array(z.string().max(32)).max(6).optional(),
});

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid passkey payload.' }, { status: 400 });

  const { rpId, expectedOrigin } = resolveRpId(
    request.headers.get('origin'),
    process.env.NEXT_PUBLIC_SITE_URL || 'https://velox-connect.vercel.app',
  );

  const admin = getControlPlaneAdmin();
  const { data: challenges } = await admin
    .from('webauthn_challenges')
    .select('id, challenge, expires_at')
    .eq('user_id', user.id)
    .eq('purpose', 'register')
    .order('created_at', { ascending: false })
    .limit(5);

  const now = Date.now();
  const activeChallenge = (challenges ?? []).find((c) => new Date(String(c.expires_at)).getTime() > now);
  if (!activeChallenge) {
    return NextResponse.json({ error: 'Challenge expired. Try again.' }, { status: 400 });
  }

  try {
    parseAndCheckClientData(parsed.data.clientDataJSON, 'webauthn.create', String(activeChallenge.challenge), expectedOrigin);
    const attested = parseAttestationObject(parsed.data.attestationObject, rpId);

    const { data: saved, error } = await admin
      .from('webauthn_passkeys')
      .insert({
        user_id: user.id,
        credential_id: attested.credentialId,
        public_key_spki: attested.publicKeySpki,
        algorithm: attested.algorithm,
        counter: attested.counter,
        device_label: parsed.data.deviceLabel || 'Device Passkey',
        transports: parsed.data.transports ?? [],
      })
      .select('id, device_label, algorithm, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.code === '23505' ? 'This device passkey is already registered.' : error.message }, { status: 400 });
    }

    await admin.from('webauthn_challenges').delete().eq('id', activeChallenge.id);
    return NextResponse.json({ ok: true, passkey: saved });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Passkey verification failed.' }, { status: 400 });
  }
}
