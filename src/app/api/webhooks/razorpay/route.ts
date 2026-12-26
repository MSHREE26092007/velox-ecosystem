import { NextResponse } from 'next/server';
import { settleVerifiedPayment } from '@/lib/integrations/payments';
import { verifyRazorpaySignature } from '@/lib/integrations/signatures';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ ok: false, error: 'RAZORPAY_WEBHOOK_SECRET not configured.' }, { status: 503 });
  }
  const rawBody = await req.text();
  const sig = req.headers.get('x-razorpay-signature');
  if (!verifyRazorpaySignature(rawBody, sig, secret)) {
    return NextResponse.json({ ok: false, error: 'Invalid webhook signature.' }, { status: 401 });
  }

  const event = JSON.parse(rawBody) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
  };
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const payment = event.payload?.payment?.entity;
    if (payment?.order_id && payment?.id) {
      await settleVerifiedPayment({
        provider: 'razorpay',
        externalOrderId: payment.order_id,
        externalPaymentId: payment.id,
      });
    }
  }
  return NextResponse.json({ ok: true });
}
