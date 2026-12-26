import { NextResponse, type NextRequest } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { authenticateApiKey, logAudit } from '@/lib/platform/saas';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const key = await authenticateApiKey(request.headers.get('authorization'));
  if (!key) {
    return NextResponse.json({ ok: false, error: 'Missing or revoked Bearer API key.' }, { status: 401 });
  }
  const { data, error } = await getControlPlaneAdmin()
    .from('tenants')
    .select('id, slug, full_name, business_name, job_title, provisioning_state, card_model, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    return NextResponse.json({ ok: false, error: 'Database query failed.' }, { status: 500 });
  }
  await logAudit({
    actorLabel: `api_key:${key.name}`,
    action: 'api.v1.clients.read',
    targetType: 'api_key',
    targetId: key.id,
    details: { count: data?.length ?? 0 },
  });
  return NextResponse.json({ ok: true, count: data?.length ?? 0, clients: data ?? [] });
}
