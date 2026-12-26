import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyPublicCredential } from '@/lib/platform/features50';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ ok: false, error: 'Invalid credential ID.' }, { status: 400 });
  }
  const result = await verifyPublicCredential(id);
  if (!result) return NextResponse.json({ ok: false, error: 'Credential not found.' }, { status: 404 });
  return NextResponse.json({
    ok: true,
    verified: result.cred.status === 'verified' && result.cryptoValid,
    cryptoValid: result.cryptoValid,
    algorithm: 'Ed25519',
    credential: result.cred,
  });
}
