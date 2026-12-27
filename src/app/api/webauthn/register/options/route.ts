import { NextResponse, type NextRequest } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSessionUser } from '@/lib/platform/session';
import { generateChallenge, resolveRpId } from '@/lib/security/webauthn';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });

  const { rpId } = resolveRpId(request.headers.get('origin'), process.env.NEXT_PUBLIC_SITE_URL || 'https://velox-connect.vercel.app');
  const challenge = generateChallenge(32);
  const admin = getControlPlaneAdmin();

  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const [{ error: insError }, { data: existing }] = await Promise.all([
    admin.from('webauthn_challenges').insert({
      user_id: user.id,
      challenge,
      purpose: 'register',
      expires_at: expiresAt,
    }),
    admin.from('webauthn_passkeys').select('credential_id, transports').eq('user_id', user.id),
  ]);

  if (insError) return NextResponse.json({ error: insError.message }, { status: 500 });

  return NextResponse.json({
    challenge,
    rp: { name: 'Velox Connect', id: rpId },
    user: {
      id: Buffer.from(user.id).toString('base64url'),
      name: user.email || user.id,
      displayName: user.email?.split('@')[0] || 'Velox Member',
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 },
    ],
    timeout: 60000,
    attestation: 'none',
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
    excludeCredentials: (existing ?? []).map((row) => ({
      type: 'public-key',
      id: row.credential_id,
      transports: Array.isArray(row.transports) ? row.transports : [],
    })),
  });
}
