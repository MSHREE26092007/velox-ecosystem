import { NextResponse } from 'next/server';
import { z } from 'zod';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { lookupGstinLive } from '@/lib/integrations/india';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

const schema = z.object({ gstin: z.string().trim().min(15).max(15) });

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
    const tenant = await getMyTenant();
    if (!tenant || tenant.provisioning_state !== 'active') {
      return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
    }
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ ok: false, error: 'Provide a 15-character GSTIN.' }, { status: 400 });

    const data = await lookupGstinLive(parsed.data.gstin);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json({ ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'GST lookup failed.' }, { status: 400 });
  }
}
