import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { OwnerOrderActions, ShopProductsAdmin, ShopSettingsForm } from '@/components/owner/ShopAdmin';
import { SalesSummaryPanel } from '@/components/owner/SalesSummaryPanel';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatDateTime } from '@/lib/format';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requirePlatformAdmin, showCardTools } from '@/lib/platform/session';
import { getSalesSummary, getShopSettings, listOrdersForOwner, listShopProducts, shopAcceptsOrders } from '@/lib/platform/shop';
import { EMPTY_SITE_CONTACT, getSiteContact, missingSellerDetails } from '@/lib/platform/support-inbox';
import { formatRupees, ORDER_STATUS_LABEL, ORDER_STATUSES, type OrderStatus } from '@/lib/validators/shop';
import { BackButton } from '@/components/site/BackButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Card shop | Velox owner console' };

export default async function OwnerShopPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { status: rawStatus } = await searchParams;
  const status = ORDER_STATUSES.find((value) => value === rawStatus) as OrderStatus | undefined;
  await requirePlatformAdmin(status ? `/owner/shop?status=${status}` : '/owner/shop');
  const [settings, products, orders, contact, sales, cardOwner] = await Promise.all([
    getShopSettings(),
    listShopProducts({ activeOnly: false }),
    listOrdersForOwner(status),
    getSiteContact().catch(() => EMPTY_SITE_CONTACT),
    getSalesSummary().catch((error) => {
      console.error('[velox] loading the sales summary failed:', error);
      return null;
    }),
    showCardTools(),
  ]);
  const missingDetails = missingSellerDetails(contact);
  const published = settings.is_open && products.some((product) => product.is_active);
  const accepting = published && shopAcceptsOrders(settings);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner" />
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Velox owner console</p>
            <h1 className="mt-1 text-2xl font-bold text-white">Card shop</h1>
            <p role="status" className={accepting ? 'mt-1 text-sm text-emerald-300' : 'mt-1 text-sm text-amber-200'}>
              {accepting
                ? 'The shop is taking orders.'
                : published
                  ? 'The shop is open for enquiries. Save your UPI details to accept payments.'
                  : settings.is_open
                    ? 'The shop has no cards to show. Add a product and tick “Show in the shop”.'
                    : 'The shop is closed. Open it to show your cards.'}
            </p>
          </div>
          <Link href="/shop" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200">
            View the shop
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </header>

        {!accepting ? (
          <p className="text-sm text-zinc-300">
            <a className="font-semibold text-emerald-300 hover:underline" href="#payments">
              Go to payments &amp; delivery
            </a>
            , or read card enquiries in the{' '}
            <Link className="font-semibold text-emerald-300 hover:underline" href="/owner/support">
              support inbox
            </Link>
            .
          </p>
        ) : null}

        {missingDetails.length ? (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100">
            <p className="font-bold text-amber-300">Seller contact details</p>
            <p className="mt-1">
              Add your {missingDetails.join(', ')} on the{' '}
              <Link href="/owner/support" className="font-semibold text-white underline underline-offset-2">
                Support page
              </Link>
              . Indian online-selling rules ask sellers to show them on the Contact us page.
            </p>
          </div>
        ) : null}

        <SalesSummaryPanel sales={sales} />

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Orders</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Check each UPI reference in your bank or UPI app before you mark an order paid. Refunds are made from your UPI app.
          </p>
          <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Filter orders">
            <Link
              href="/owner/shop"
              className={`inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold ${!status ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'}`}
            >
              All
            </Link>
            {ORDER_STATUSES.map((value) => (
              <Link
                key={value}
                href={`/owner/shop?status=${value}`}
                className={`inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold ${
                  status === value ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {ORDER_STATUS_LABEL[value]}
              </Link>
            ))}
          </nav>
          {orders.length ? (
            <ul className="mt-4 space-y-3">
              {orders.map((order) => (
                <li key={order.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 text-xs text-zinc-400">
                      <p className="text-sm font-bold text-white">
                        {order.order_number} · {formatRupees(order.total)}
                      </p>
                      <p>{formatDateTime(order.created_at)} IST · {ORDER_STATUS_LABEL[order.status]}</p>
                      <p className="mt-1 text-zinc-300">{order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}</p>
                      <p className="mt-1">
                        {order.contact_name} · {order.contact_phone}
                        {order.contact_email ? ` · ${order.contact_email}` : ''}
                      </p>
                      <p>
                        {[order.ship_line1, order.ship_line2, order.ship_city, order.ship_state, order.ship_pincode].filter(Boolean).join(', ')}
                      </p>
                      {order.customer_note ? <p className="mt-1 text-zinc-300">Note: {order.customer_note}</p> : null}
                      {order.payment_reference ? (
                        <p className="mt-1 font-semibold text-amber-200">UPI reference: {order.payment_reference}</p>
                      ) : null}
                      {order.tracking_note ? <p className="mt-1">Tracking: {order.tracking_note}</p> : null}
                    </div>
                    <div className="w-full sm:w-64">
                      {cardOwner && ['paid', 'shipped', 'delivered'].includes(order.status) ? (
                        <Link href={`/owner/clients?q=${encodeURIComponent(order.order_number)}`} className="mb-3 inline-block text-sm font-semibold text-emerald-300 underline">
                          Manage client cards
                        </Link>
                      ) : null}
                      <OwnerOrderActions orderId={order.id} status={order.status} trackingNote={order.tracking_note} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-xs text-zinc-500">No orders{status ? ' with this status' : ' yet'}.</p>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="mb-4 text-base font-bold text-white">Products</h2>
          <ShopProductsAdmin products={products} />
        </section>

        <section id="payments" className="scroll-mt-4 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="mb-4 text-base font-bold text-white">Payments &amp; delivery</h2>
          <ShopSettingsForm settings={settings} />
        </section>
      </div>
    </div>
  );
}
