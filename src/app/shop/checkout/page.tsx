import Link from 'next/link';
import { CheckoutForm } from '@/components/shop/CheckoutForm';
import { OrderSummary } from '@/components/shop/OrderSummary';
import { ShopShell } from '@/components/shop/ShopShell';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getMyTenant, requireUser } from '@/lib/platform/session';
import { priceOrder, shopAcceptsOrders } from '@/lib/platform/shop';
import { orderLineSchema } from '@/lib/validators/shop';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout | Velox card shop', robots: { index: false, follow: false } };

function parseItems(raw: string | undefined): Array<{ productId: string; quantity: number }> {
  return (raw ?? '')
    .split(',')
    .slice(0, 10)
    .map((part) => {
      const [productId, quantity] = part.split(':');
      const parsed = orderLineSchema.safeParse({ productId, quantity });
      return parsed.success ? parsed.data : null;
    })
    .filter((line): line is { productId: string; quantity: number } => line !== null);
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ items?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { items } = await searchParams;
  const user = await requireUser(`/shop/checkout?items=${encodeURIComponent(items ?? '')}`);
  const lines = parseItems(items);

  let priced: Awaited<ReturnType<typeof priceOrder>> | null = null;
  let problem: string | null = null;
  if (!lines.length) problem = 'Your order is empty.';
  else {
    try {
      priced = await priceOrder(lines);
      if (!shopAcceptsOrders(priced.settings)) problem = 'The shop is not taking orders right now. Please try again later.';
    } catch (error) {
      problem = error instanceof Error ? error.message : 'Something went wrong.';
    }
  }

  if (!priced || problem) {
    return (
      <ShopShell title="Checkout" back={{ href: '/shop', label: 'Card shop' }}>
        <div className="rounded-3xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-100">
          {problem}{' '}
          <Link href="/shop" className="font-semibold underline">
            Back to the shop
          </Link>
        </div>
      </ShopShell>
    );
  }

  const tenant = await getMyTenant();
  const metadataName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
  return (
    <ShopShell title="Checkout" subtitle="Where should we send your cards?" back={{ href: '/shop', label: 'Card shop' }}>
      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <section className="order-2 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6 md:order-1">
          <CheckoutForm
            lines={lines}
            defaults={{ name: tenant?.full_name ?? metadataName, email: user.email ?? '', phone: tenant?.phone ?? '' }}
          />
        </section>
        <aside className="order-1 space-y-3 md:order-2">
          <OrderSummary items={priced.items} subtotal={priced.subtotal} deliveryFee={priced.deliveryFee} total={priced.total} />
          <p className="text-xs leading-relaxed text-zinc-400">
            Next you pay {priced.settings.payee_name} by UPI (any UPI app) and enter the payment’s reference number. We confirm the payment
            and then post your cards.
          </p>
        </aside>
      </div>
    </ShopShell>
  );
}
