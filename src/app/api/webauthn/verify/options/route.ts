import { NextResponse, type NextRequest } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSessionUser } from '@/lib/platform/session';
import { generateChallenge, resolveRpId } from '@/lib/security/webauthn';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const admin = getControlPlaneAdmin();
  const { data: passkeys } = await admin
    .from('webauthn_passkeys')
    .select('credential_id, transports')
    .eq('user_id', user.id);

  if (!passkeys?.length) {
    return NextResponse.json({ error: 'Register a biometric passkey first.' }, { status: 404 });
  }

  const { rpId } = resolveRpId(request.headers.get('origin'), process.env.NEXT_PUBLIC_SITE_URL || 'https://velox-connect.vercel.app');
  const challenge = generateChallenge(32);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const { error } = await admin.from('webauthn_challenges').insert({
    user_id: user.id,
    challenge,
    purpose: 'verify',
    expires_at: expiresAt,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    challenge,
    rpId,
    timeout: 60000,
    userVerification: 'preferred',
    allowCredentials: passkeys.map((row) => ({
      type: 'public-key',
      id: row.credential_id,
      transports: Array.isArray(row.transports) ? row.transports : [],
    })),
  });
}
