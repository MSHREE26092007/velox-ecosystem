import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createOptionalClient } from '@/lib/supabase/server';
import { VeloxProfileHub } from '@/components/profile/VeloxProfileHub';
import type { CatalogProduct, VendorProfile } from '@/types/velox';

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  params: Promise<{ slug: string }>;
}

async function fetchVendorBySlug(
  slug: string
): Promise<{ configured: boolean; profile: VendorProfile | null }> {
  const supabase = await createOptionalClient();
  if (!supabase) {
    return { configured: false, profile: null };
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select(
      'id, slug, full_name, business_name, job_title, bio, avatar_url, phone, whatsapp_number, email, website_url, linkedin_handle, instagram_handle, location, card_uid, tap_mode, direct_redirect_url, upi_id, catalog_pdf_url'
    )
    .eq('slug', slug.toLowerCase())
    .maybeSingle();

  if (error || !profile) {
    return { configured: true, profile: null };
  }

  let products: CatalogProduct[] = [];
  const { data: productRows } = await supabase
    .from('products')
    .select('id, vendor_id, name, description, price, unit, image_url, sku, is_active')
    .eq('vendor_id', profile.id)
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (Array.isArray(productRows)) {
    products = productRows as CatalogProduct[];
  }

  return {
    configured: true,
    profile: {
      ...(profile as VendorProfile),
      products,
    },
  };
}

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { slug } = await params;
  const { profile } = await fetchVendorBySlug(slug);

  if (!profile) {
    return { title: 'Profile Not Found | Velox Connect' };
  }

  const title = profile.business_name
    ? `${profile.full_name} — ${profile.business_name} | Velox Connect`
    : `${profile.full_name} | Velox Connect`;

  return {
    title,
    description: profile.bio || `Connect with ${profile.full_name} on Velox Connect.`,
  };
}

export default async function VendorCardPage({ params }: ProfilePageProps) {
  const { slug } = await params;
  const { configured, profile } = await fetchVendorBySlug(slug);

  if (!configured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-6 text-zinc-200">
        <div className="max-w-md rounded-3xl border border-amber-500/40 bg-zinc-900 p-6 text-center">
          <h1 className="text-lg font-bold text-white">Supabase Configuration Needed</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Configure <code className="text-emerald-300">.env.local</code> and apply{' '}
            <code className="text-emerald-300">20261210_velox_upgrade.sql</code> to serve live{' '}
            <code className="text-zinc-300">/c/{slug}</code> NFC profiles.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (!profile) {
    notFound();
  }

  // Server-side direct redirect for instant native app launch (LinkedIn, WhatsApp, Instagram, UPI)
  if (profile.tap_mode !== 'hub' && profile.direct_redirect_url) {
    redirect(profile.direct_redirect_url);
  }

  return <VeloxProfileHub profile={profile} />;
}
