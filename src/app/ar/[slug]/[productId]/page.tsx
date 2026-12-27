import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Box } from 'lucide-react';
import { ArProductViewer } from '@/components/profile/ArProductViewer';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadProducts } from '@/lib/platform/workspace';

export const dynamic = 'force-dynamic';

export default async function ArProductPage({
  params,
}: {
  params: Promise<{ slug: string; productId: string }>;
}) {
  const { slug, productId } = await params;
  const card = await loadPublicCard(slug);
  if (card.status !== 'ok') notFound();

  const products = await loadProducts(getTenantDb(card.tenant), card.tenant.owner_user_id).catch(() => []);
  const product = products.find((p) => p.id === productId);
  if (!product) notFound();

  let resolvedDemo: string | null = ((product as unknown as { demo_url?: string | null }).demo_url) ?? null;
  if (!resolvedDemo) {
    try {
      const { data } = await getControlPlaneAdmin().from('products').select('demo_url').eq('id', productId).maybeSingle();
      if (data?.demo_url) resolvedDemo = String(data.demo_url);
    } catch {
      // ignore if demo_url column is unavailable
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href={`/c/${slug}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          Back to {card.profile.full_name}
        </Link>
        <header className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Box className="h-3.5 w-3.5" />
            Interactive 3D / AR Showcase
          </p>
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">{product.name}</h1>
          <p className="font-mono text-lg font-bold text-amber-300">
            ₹{Number(product.price).toLocaleString('en-IN')}
            {product.unit ? <span className="text-xs font-normal text-zinc-400"> / {product.unit}</span> : null}
          </p>
          {product.description ? <p className="text-sm text-zinc-400">{product.description}</p> : null}
        </header>
        <ArProductViewer
          name={product.name}
          business={card.profile.business_name || card.profile.full_name}
          price={Number(product.price)}
          imageUrl={product.image_url ?? null}
          demoUrl={resolvedDemo}
        />
      </div>
    </main>
  );
}
