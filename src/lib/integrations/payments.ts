import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { assignTenantPlan, dispatchWebhookEvent, logAudit } from '@/lib/platform/saas';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/integrations/payments is server-only.');
}

export async function createRazorpayPlanOrder(params: {
  tenantId: string;
  planId: string;
  amountInr: number;
  referralCode?: string;
}): Promise<{ orderId: string; keyId: string; amountPaise: number; currency: string }> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const missing: string[] = [];
  if (!keyId) missing.push('RAZORPAY_KEY_ID');
  if (!keySecret) missing.push('RAZORPAY_KEY_SECRET');
  if (missing.length > 0) {
    throw new IntegrationNotConfiguredError(
      'Razorpay API credentials are not configured yet.',
      missing
    );
  }

  const amountPaise = Math.round(params.amountInr * 100);
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const receipt = `vlx_${params.tenantId.slice(0, 8)}_${Date.now()}`;

  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        tenant_id: params.tenantId,
        plan_id: params.planId,
        referral_code: params.referralCode ?? '',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Razorpay order creation failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const order = (await res.json()) as { id: string; amount: number; currency: string };

  await getControlPlaneAdmin().from('payment_orders').insert({
    tenant_id: params.tenantId,
    provider: 'razorpay',
    external_order_id: order.id,
    plan_id: params.planId,
    amount_inr: params.amountInr,
    currency: order.currency || 'INR',
    status: 'created',
    metadata: params.referralCode ? { referral_code: params.referralCode } : {},
  });

  return { orderId: order.id, keyId: keyId!, amountPaise: order.amount, currency: order.currency || 'INR' };
}

export async function createStripeCheckoutSession(params: {
  tenantId: string;
  planId: string;
  planName: string;
  amountInr: number;
  successUrl: string;
  cancelUrl: string;
  referralCode?: string;
}): Promise<{ sessionId: string; url: string }> {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new IntegrationNotConfiguredError('Stripe API credentials are not configured yet.', ['STRIPE_SECRET_KEY']);
  }

  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', params.successUrl);
  form.set('cancel_url', params.cancelUrl);
  form.set('line_items[0][quantity]', '1');
  form.set('line_items[0][price_data][currency]', 'inr');
  form.set('line_items[0][price_data][unit_amount]', String(Math.round(params.amountInr * 100)));
  form.set('line_items[0][price_data][product_data][name]', `Velox Connect — ${params.planName}`);
  form.set('metadata[tenant_id]', params.tenantId);
  form.set('metadata[plan_id]', params.planId);
  if (params.referralCode) form.set('metadata[referral_code]', params.referralCode);

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Stripe checkout creation failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const session = (await res.json()) as { id: string; url: string };

  await getControlPlaneAdmin().from('payment_orders').insert({
    tenant_id: params.tenantId,
    provider: 'stripe',
    external_order_id: session.id,
    plan_id: params.planId,
    amount_inr: params.amountInr,
    currency: 'INR',
    status: 'created',
    metadata: params.referralCode ? { referral_code: params.referralCode } : {},
  });

  return { sessionId: session.id, url: session.url };
}

/**
 * Idempotently settles a verified payment webhook: marks order paid, activates SaaS plan,
 * credits loyalty points and referral commission if applicable, logs audit, dispatches webhooks.
 */
export async function settleVerifiedPayment(params: {
  provider: 'razorpay' | 'stripe';
  externalOrderId: string;
  externalPaymentId: string;
}): Promise<{ settled: boolean; tenantId?: string }> {
  const admin = getControlPlaneAdmin();
  const { data: order } = await admin
    .from('payment_orders')
    .select('*')
    .eq('external_order_id', params.externalOrderId)
    .maybeSingle();

  if (!order || order.status === 'paid') {
    return { settled: false, tenantId: order?.tenant_id as string | undefined };
  }

  const now = new Date().toISOString();
  await admin
    .from('payment_orders')
    .update({ status: 'paid', external_payment_id: params.externalPaymentId, paid_at: now })
    .eq('id', order.id);

  if (order.plan_id) {
    await assignTenantPlan(order.tenant_id as string, order.plan_id as string, 'payment-webhook');
  }

  // Loyalty reward: 1 point per INR 10 spent
  const points = Math.max(1, Math.floor(Number(order.amount_inr) / 10));
  await admin.from('loyalty_ledger').insert({
    tenant_id: order.tenant_id,
    delta: points,
    reason: `Plan payment (${order.provider})`,
    ref_id: params.externalPaymentId,
  });

  // Referral commission attribution
  const refCode = (order.metadata as Record<string, unknown> | null)?.referral_code;
  if (typeof refCode === 'string' && refCode.trim()) {
    const { data: ref } = await admin
      .from('referral_codes')
      .select('tenant_id, commission_pct')
      .eq('code', refCode.trim().toUpperCase())
      .maybeSingle();
    if (ref && ref.tenant_id !== order.tenant_id) {
      const commission = Number(((Number(order.amount_inr) * Number(ref.commission_pct)) / 100).toFixed(2));
      await admin.from('referral_events').insert({
        referrer_tenant_id: ref.tenant_id,
        order_ref: params.externalOrderId,
        order_amount_inr: order.amount_inr,
        commission_inr: commission,
        status: 'approved',
      });
    }
  }

  await logAudit({
    actorLabel: `${params.provider}-webhook`,
    action: 'payment.settled',
    targetType: 'payment_order',
    targetId: order.id as string,
    details: { plan_id: order.plan_id, amount_inr: order.amount_inr, payment_id: params.externalPaymentId },
  });

  await dispatchWebhookEvent('payment.settled', {
    provider: params.provider,
    tenant_id: order.tenant_id,
    plan_id: order.plan_id,
    amount_inr: Number(order.amount_inr),
    external_order_id: params.externalOrderId,
  }).catch(() => undefined);

  return { settled: true, tenantId: order.tenant_id as string };
}
