import { notFound } from 'next/navigation';
import { CheckCircle2, Clock, Package, Truck, XCircle } from 'lucide-react';
import { OrderSummary } from '@/components/shop/OrderSummary';
import { PaymentPanel } from '@/components/shop/PaymentPanel';
import { ShopShell } from '@/components/shop/ShopShell';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatDateTime } from '@/lib/format';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requireUser } from '@/lib/platform/session';
import { getOrderForUser } from '@/lib/platform/shop';
import { ORDER_STATUS_LABEL } from '@/lib/validators/shop';
import { buildUpiUri } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your order | Velox card shop', robots: { index: false, follow: false } };

const STATUS_ICON = {
  awaiting_payment: Clock,
  payment_submitted: Clock,
  paid: Package,
  shipped: Truck,
  delivered: CheckCircle2,
  cancelled: XCircle,
} as const;

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser(`/shop/orders/${id}`);
  const order = await getOrderForUser(id, user.id);
  if (!order) notFound();

  const Icon = STATUS_ICON[order.status];
  const explain: Record<typeof order.status, string> = {
    awaiting_payment: 'Pay by UPI below to confirm your order.',
    payment_submitted: `Thanks! We are checking payment reference ${order.payment_reference}. This usually takes a few hours on working days.`,
    paid: 'Payment received. We are preparing your cards.',
    shipped: 'Your cards are on the way.',
    delivered: 'Delivered. Tap your card to check your details. Contact us if you need changes.',
    cancelled: 'This order was cancelled.',
  };

  return (
    <ShopShell title={`Order ${order.order_number}`} subtitle={`Placed ${formatDateTime(order.created_at)} IST`} back={{ href: '/shop', label: 'Card shop' }}>
      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <section className="space-y-5 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <p className="text-base font-bold text-white">{ORDER_STATUS_LABEL[order.status]}</p>
              <p className="mt-0.5 text-sm text-zinc-400">{explain[order.status]}</p>
              {order.tracking_note ? <p className="mt-2 text-sm text-zinc-200">Delivery details: {order.tracking_note}</p> : null}
            </div>
          </div>
          {order.status === 'awaiting_payment' ? (
            <PaymentPanel
              orderId={order.id}
              orderNumber={order.order_number}
              total={order.total}
              upiId={order.upi_id}
              payeeName={order.payee_name}
              upiUri={buildUpiUri({ upiId: order.upi_id, payeeName: order.payee_name, amount: order.total, note: order.order_number })}
            />
          ) : null}
        </section>
        <aside className="space-y-3">
          <OrderSummary items={order.items} subtotal={order.subtotal} deliveryFee={order.delivery_fee} total={order.total} />
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4 text-xs leading-relaxed text-zinc-400">
            <p className="font-semibold text-zinc-200">Delivering to</p>
            <p>{order.contact_name}</p>
            <p>{order.ship_line1}</p>
            {order.ship_line2 ? <p>{order.ship_line2}</p> : null}
            <p>
              {order.ship_city}, {order.ship_state} {order.ship_pincode}
            </p>
            <p>{order.contact_phone}</p>
          </div>
        </aside>
      </div>
    </ShopShell>
  );
}
