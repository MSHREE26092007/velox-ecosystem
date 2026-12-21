import Link from 'next/link';
import { ShopShell } from '@/components/shop/ShopShell';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatDateTime } from '@/lib/format';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requireUser } from '@/lib/platform/session';
import { listOrdersForUser } from '@/lib/platform/shop';
import { formatRupees, ORDER_STATUS_LABEL } from '@/lib/validators/shop';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My orders | Velox card shop', robots: { index: false, follow: false } };

export default async function MyOrdersPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const user = await requireUser('/shop/orders');
  const orders = await listOrdersForUser(user.id);

  return (
    <ShopShell title="My orders" back={{ href: '/shop', label: 'Card shop' }}>
      {orders.length ? (
        <ul className="divide-y divide-zinc-800 rounded-3xl border border-zinc-800 bg-zinc-900/70">
          {orders.map((order) => (
            <li key={order.id}>
              <Link href={`/shop/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-zinc-800/40">
                <div>
                  <p className="font-semibold text-white">{order.order_number}</p>
                  <p className="text-xs text-zinc-400">{formatDateTime(order.created_at)} IST</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-white">{formatRupees(order.total)}</p>
                  <p className="text-xs text-zinc-400">{ORDER_STATUS_LABEL[order.status]}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-400">
          No orders yet.{' '}
          <Link href="/shop" className="font-semibold text-emerald-400 hover:text-emerald-300">
            Visit the card shop
          </Link>
        </p>
      )}
    </ShopShell>
  );
}
