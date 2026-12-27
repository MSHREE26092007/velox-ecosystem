import { NextResponse } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const { data, error } = await getControlPlaneAdmin()
    .from('webauthn_passkeys')
    .select('id, device_label, algorithm, last_used_at, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ passkeys: data ?? [] });
}
