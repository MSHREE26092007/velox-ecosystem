import { cache } from 'react';
import { getActiveTenantBySlug, getTenantStateBySlug, type TenantWithSecret } from '@/lib/platform/control-plane';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { readCardLinks } from '@/lib/card-links';
import type { CatalogProduct, VendorProfile } from '@/types/velox';

export const PROFILE_COLUMNS =
  'id, slug, full_name, business_name, job_title, bio, avatar_url, phone, whatsapp_number, email, website_url, linkedin_handle, instagram_handle, location, industry, card_uid, tap_mode, direct_redirect_url, upi_id, catalog_pdf_url, links';
export const PRODUCT_COLUMNS = 'id, vendor_id, name, description, price, unit, image_url, sku, is_active, sort_order';

/** A profiles row as the app uses it, with its links read defensively. */
export function toVendorProfile(row: unknown): VendorProfile {
  const profile = row as VendorProfile & { links?: unknown };
  return { ...profile, links: readCardLinks(profile.links) };
}

export type CardLookup =
  | { status: 'unconfigured' }
  | { status: 'missing' }
  | { status: 'paused' }
  | { status: 'setting_up' }
  | { status: 'unavailable' }
  | { status: 'ok'; tenant: TenantWithSecret; profile: VendorProfile };

/** A public card: found in the control plane by slug, read from that customer's own database. */
export const loadPublicCard = cache(async (rawSlug: string): Promise<CardLookup> => {
  if (!getControlPlaneEnv()) return { status: 'unconfigured' };
  const slug = rawSlug.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return { status: 'missing' };

  try {
    const tenant = await getActiveTenantBySlug(slug);
    if (!tenant) {
      const state = await getTenantStateBySlug(slug);
      if (!state) return { status: 'missing' };
      return state === 'suspended' ? { status: 'paused' } : { status: 'setting_up' };
    }

    const db = getTenantDb(tenant);
    const [profileResult, productResult] = await Promise.all([
      db.from('profiles').select(PROFILE_COLUMNS).eq('id', tenant.owner_user_id).maybeSingle(),
      db
        .from('products')
        .select(PRODUCT_COLUMNS)
        .eq('vendor_id', tenant.owner_user_id)
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (productResult.error) console.error('[velox] card catalog unavailable:', productResult.error.message);
    if (!profileResult.data) return { status: 'missing' };

    const products = ((productResult.data ?? []) as CatalogProduct[]).map((product) => ({
      ...product,
      price: Number(product.price),
    }));
    const baseProfile: VendorProfile = { ...toVendorProfile(profileResult.data), products };
    if (tenant.database_mode === 'shared') {
      const extra = await db
        .from('profiles')
        .select('card_theme, verification_status, gst_number, msme_number, profile_template, smart_rules, voice_greeting')
        .eq('id', tenant.owner_user_id)
        .maybeSingle();
      if (extra.data) {
        baseProfile.card_theme = (extra.data.card_theme as VendorProfile['card_theme']) || 'emerald';
        baseProfile.verification_status = (extra.data.verification_status as VendorProfile['verification_status']) || 'unverified';
        baseProfile.gst_number = (extra.data.gst_number as string | null) ?? null;
        baseProfile.msme_number = (extra.data.msme_number as string | null) ?? null;
        baseProfile.profile_template = (extra.data.profile_template as string | null) ?? null;
        baseProfile.smart_rules = Array.isArray(extra.data.smart_rules)
          ? (extra.data.smart_rules as VendorProfile['smart_rules'])
          : [];
        baseProfile.voice_greeting = (extra.data.voice_greeting as string | null) ?? null;
      }
    }
    return { status: 'ok', tenant, profile: baseProfile };
  } catch (error) {
    console.error(`[velox] card ${slug} could not be loaded from its database:`, error);
    return { status: 'unavailable' };
  }
});

/** The fields a public visitor's browser may see (no NFC chip id or redirect internals). */
export function toPublicProfile(profile: VendorProfile): VendorProfile {
  return { ...profile, card_uid: null, direct_redirect_url: null };
}
