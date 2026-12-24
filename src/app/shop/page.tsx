import Link from 'next/link';
import { ContactForm } from '@/components/policy/ContactForm';
import { HowOrderingWorks } from '@/components/shop/HowOrderingWorks';
import { ShopCatalog } from '@/components/shop/ShopCatalog';
import { ShopShell } from '@/components/shop/ShopShell';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getIsPlatformAdmin } from '@/lib/platform/session';
import { getShopSettings, listShopProducts, shopAcceptsOrders } from '@/lib/platform/shop';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Buy NFC business cards | Velox Connect',
  description: 'Order Velox NFC business cards. One tap shares your details, catalog and payment options.',
};

export default async function ShopPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const [settings, products, isAdmin] = await Promise.all([
    getShopSettings(),
    listShopProducts({ activeOnly: true }),
    // Only decides whether the owner's link shows, so a failure must not take the shop down.
    getIsPlatformAdmin().catch(() => false),
  ]);
  const open = settings.is_open && products.length > 0;
  // Without the owner's UPI details the cards are shown for enquiries only.
  const checkout = open && shopAcceptsOrders(settings);

  return (
    <ShopShell
      title="NFC business cards"
      subtitle={`Each card comes ready to use: tap it on your phone, link it to your Velox card page, and share your details with one tap.${checkout ? ' Pay by UPI.' : ''}`}
    >
      {isAdmin ? (
        <Link
          href="/owner/shop"
          className="inline-flex rounded-xl border border-emerald-500/40 px-4 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/10"
        >
          Manage products, payments and orders
        </Link>
      ) : null}
      {open ? (
        <>
          <ShopCatalog
            products={products.map(({ id, name, description, price, image_url }) => ({ id, name, description, price, image_url }))}
            deliveryFee={settings.delivery_fee}
            checkout={checkout}
          />
          {settings.delivery_note ? <p className="text-xs text-zinc-400">{settings.delivery_note}</p> : null}
        </>
      ) : (
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-white">Request a card quote</h2>
          <p className="mb-5 mt-1 text-sm text-zinc-400">
            The shop is closed right now. Tell us what you need, and we reply with the price. No payment is needed to ask.
          </p>
          <ContactForm shopEnquiry />
        </section>
      )}
      <HowOrderingWorks checkout={checkout} />
    </ShopShell>
  );
}
