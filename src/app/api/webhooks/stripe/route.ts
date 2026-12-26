import { NextResponse } from 'next/server';
import { settleVerifiedPayment } from '@/lib/integrations/payments';
import { verifyStripeSignature } from '@/lib/integrations/signatures';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'STRIPE_WEBHOOK_SECRET not configured.' }, { status: 503 });
  }
  const rawBody = await req.text();
  const sig = req.headers.get('stripe-signature');
  if (!verifyStripeSignature(rawBody, sig, secret)) {
    return NextResponse.json({ ok: false, error: 'Invalid webhook signature.' }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as {
    type?: string;
    data?: { object?: { id?: string; payment_intent?: string } };
  };
  if (event.type === 'checkout.session.completed' && event.data?.object?.id) {
    await settleVerifiedPayment({
      provider: 'stripe',
      externalOrderId: event.data.object.id,
      externalPaymentId: String(event.data.object.payment_intent ?? event.data.object.id),
    });
  }
  return NextResponse.json({ ok: true });
}
