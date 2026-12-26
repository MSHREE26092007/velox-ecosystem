import { NextResponse } from 'next/server';
import { z } from 'zod';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { createRazorpayPlanOrder } from '@/lib/integrations/payments';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';

const schema = z.object({
  planId: z.enum(['growth', 'pro', 'enterprise']),
  referralCode: z.string().trim().max(40).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
    const tenant = await getMyTenant();
    if (!tenant || tenant.provisioning_state !== 'active') {
      return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
    }
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ ok: false, error: 'Select a valid paid plan.' }, { status: 400 });

    const { data: plan } = await getControlPlaneAdmin()
      .from('saas_plans')
      .select('id, price_inr_monthly')
      .eq('id', parsed.data.planId)
      .single();
    if (!plan || Number(plan.price_inr_monthly) <= 0) {
      return NextResponse.json({ ok: false, error: 'Plan pricing not found.' }, { status: 404 });
    }

    const order = await createRazorpayPlanOrder({
      tenantId: tenant.id,
      planId: plan.id as string,
      amountInr: Number(plan.price_inr_monthly),
      referralCode: parsed.data.referralCode,
    });
    return NextResponse.json({ ok: true, ...order });
  } catch (err) {
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json({ ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv }, { status: 503 });
    }
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Payment error.' }, { status: 500 });
  }
}
