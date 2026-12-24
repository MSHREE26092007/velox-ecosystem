import { HowOrderingWorks } from '@/components/shop/HowOrderingWorks';
import { ShopCatalog } from '@/components/shop/ShopCatalog';
import { ShopShell } from '@/components/shop/ShopShell';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getShopSettings, listShopProducts, shopAcceptsOrders } from '@/lib/platform/shop';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Buy NFC business cards | Velox Connect',
  description: 'Order Velox NFC business cards. One tap shares your details, catalog and payment options.',
};

export default async function ShopPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const [settings, products] = await Promise.all([getShopSettings(), listShopProducts({ activeOnly: true })]);
  const open = shopAcceptsOrders(settings) && products.length > 0;

  return (
    <ShopShell
      title="NFC business cards"
      subtitle="Each card comes ready to use: tap it on your phone, link it to your Velox card page, and share your details with one tap. Pay by UPI."
    >
      {open ? (
        <>
          <ShopCatalog
            products={products.map(({ id, name, description, price, image_url }) => ({ id, name, description, price, image_url }))}
            deliveryFee={settings.delivery_fee}
          />
          {settings.delivery_note ? <p className="text-xs text-zinc-400">{settings.delivery_note}</p> : null}
        </>
      ) : (
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6 text-center">
          <p className="text-base font-bold text-white">The shop is closed right now</p>
          <p className="mt-1 text-sm text-zinc-400">Please check back soon.</p>
        </div>
      )}
      <HowOrderingWorks />
    </ShopShell>
  );
}
