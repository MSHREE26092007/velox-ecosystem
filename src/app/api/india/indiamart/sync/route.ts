import { NextResponse } from 'next/server';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { syncIndiaMartLeads } from '@/lib/integrations/india';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
    const tenant = await getMyTenant();
    if (!tenant || tenant.provisioning_state !== 'active') {
      return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
    }
    const result = await syncIndiaMartLeads(tenant);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json({ ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'IndiaMART sync failed.' }, { status: 500 });
  }
}
