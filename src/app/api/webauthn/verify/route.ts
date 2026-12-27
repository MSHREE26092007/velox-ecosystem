import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSessionUser } from '@/lib/platform/session';
import { parseAndCheckClientData, resolveRpId, signBioPassToken, verifyAssertion } from '@/lib/security/webauthn';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  id: z.string().min(8),
  clientDataJSON: z.string().min(10),
  authenticatorData: z.string().min(10),
  signature: z.string().min(10),
});

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid assertion payload.' }, { status: 400 });

  const { rpId, expectedOrigin } = resolveRpId(
    request.headers.get('origin'),
    process.env.NEXT_PUBLIC_SITE_URL || 'https://velox-connect.vercel.app',
  );

  const admin = getControlPlaneAdmin();
  const [{ data: challenges }, { data: passkey }] = await Promise.all([
    admin
      .from('webauthn_challenges')
      .select('id, challenge, expires_at')
      .eq('user_id', user.id)
      .eq('purpose', 'verify')
      .order('created_at', { ascending: false })
      .limit(5),
    admin
      .from('webauthn_passkeys')
      .select('id, credential_id, public_key_spki, algorithm, counter, device_label')
      .eq('user_id', user.id)
      .eq('credential_id', parsed.data.id)
      .maybeSingle(),
  ]);

  if (!passkey) return NextResponse.json({ error: 'Passkey not found for this account.' }, { status: 404 });
  const now = Date.now();
  const activeChallenge = (challenges ?? []).find((c) => new Date(String(c.expires_at)).getTime() > now);
  if (!activeChallenge) return NextResponse.json({ error: 'Verification challenge expired.' }, { status: 400 });

  try {
    const clientDataRaw = parseAndCheckClientData(
      parsed.data.clientDataJSON,
      'webauthn.get',
      String(activeChallenge.challenge),
      expectedOrigin,
    );
    const result = verifyAssertion({
      authenticatorDataB64: parsed.data.authenticatorData,
      clientDataRaw,
      signatureB64: parsed.data.signature,
      publicKeySpki: String(passkey.public_key_spki),
      algorithm: Number(passkey.algorithm),
      rpId,
      previousCounter: Number(passkey.counter || 0),
    });

    await Promise.all([
      admin.from('webauthn_passkeys').update({
        counter: result.newCounter,
        last_used_at: new Date().toISOString(),
      }).eq('id', passkey.id),
      admin.from('webauthn_challenges').delete().eq('id', activeChallenge.id),
    ]);

    const secret = process.env.TENANT_SECRETS_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || 'velox-bio-fallback';
    const token = signBioPassToken(user.id, secret, 900);
    const response = NextResponse.json({
      ok: true,
      deviceLabel: passkey.device_label,
      userVerified: result.userVerified,
      expiresInMinutes: 15,
    });
    response.cookies.set('velox_bio_ok', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 900,
      path: '/',
    });
    return response;
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Biometric verification failed.' }, { status: 400 });
  }
}
