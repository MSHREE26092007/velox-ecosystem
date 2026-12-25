'use server';

import { cardEditTenant } from '@/lib/platform/card-access';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { dbError, runAction } from '@/lib/platform/action-result';
import {
  getDirectoryListing,
  updateTenantRecord,
  upsertDirectoryListing,
  type TenantWithSecret,
} from '@/lib/platform/control-plane';
import { PRODUCT_COLUMNS, PROFILE_COLUMNS, toVendorProfile } from '@/lib/platform/cards';
import { ActionError, actionTenant } from '@/lib/platform/session';
import { getTenantDb, getTenantUploadTarget } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import { MAX_CARD_LINKS, MAX_LINK_LABEL } from '@/lib/card-links';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  computeDirectRedirectUrl,
  directoryListingSchema,
  MEDIA_MAX_BYTES,
  productSchema,
  profileUpdateSchema,
  safeFileName,
} from '@/lib/validators/velox';
import type { ActionResult, DirectoryListing, SignedUploadTarget } from '@/types/platform';
import type { CatalogProduct, VendorProfile } from '@/types/velox';

const MEDIA_BUCKET = 'public-media';
const MEDIA_KINDS = {
  avatar: { prefix: 'avatar', types: ALLOWED_IMAGE_MIME_TYPES as readonly string[], label: 'Profile photos' },
  product: { prefix: 'products', types: ALLOWED_IMAGE_MIME_TYPES as readonly string[], label: 'Product photos' },
  catalog: { prefix: 'catalog', types: ['application/pdf'] as readonly string[], label: 'Catalogs' },
  // Files shared from the card's links: brochures, price lists, menus, certificates.
  file: {
    prefix: 'files',
    types: ['application/pdf', ...ALLOWED_IMAGE_MIME_TYPES] as readonly string[],
    label: 'Shared files',
  },
} as const;
type MediaKind = keyof typeof MEDIA_KINDS;

function mediaPathPattern(kind: MediaKind): RegExp {
  return new RegExp(`^${MEDIA_KINDS[kind].prefix}/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,80}$`);
}

function publicUrlFor(tenant: TenantWithSecret, path: string): string {
  return getTenantDb(tenant).storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** The storage path (as this member's code names it) of a public URL we issued, or null. */
function ownMediaPath(tenant: TenantWithSecret, url: string | null | undefined): string | null {
  if (!url) return null;
  const base = publicUrlFor(tenant, 'x').replace(/x$/, '');
  if (!url.startsWith(base)) return null;
  const path = decodeURIComponent(url.slice(base.length).split(/[?#]/)[0]);
  return path && !path.includes('..') ? path : null;
}

async function removeMedia(tenant: TenantWithSecret, url: string | null | undefined) {
  const path = ownMediaPath(tenant, url);
  if (!path) return;
  const { error } = await getTenantDb(tenant).storage.from(MEDIA_BUCKET).remove([path]);
  if (error) console.error('[velox] media cleanup failed:', error.message);
}

/** Keeps the founder directory entry in step with the card profile, if the member has one. */
async function syncDirectory(tenant: TenantWithSecret, profile: VendorProfile) {
  const listing = await getDirectoryListing(tenant.id);
  if (!listing) return;
  await upsertDirectoryListing({
    ...listing,
    slug: tenant.slug,
    full_name: profile.full_name,
    business_name: profile.business_name,
    job_title: profile.job_title,
    avatar_url: profile.avatar_url,
  });
}

// ---------------------------------------------------------------------------
// Card profile
// ---------------------------------------------------------------------------
export async function updateProfileAction(input: unknown, clientId?: string): Promise<ActionResult<VendorProfile>> {
  return runAction('updateProfile', async () => {
    const tenant = await cardEditTenant(clientId);
    const values = profileUpdateSchema.parse(input);
    const db = getTenantDb(tenant);
    const current = await loadProfile(db, tenant.owner_user_id);
    if (!current) throw new ActionError('Your card profile is missing.');

    const patch = {
      full_name: values.full_name,
      business_name: values.business_name || null,
      job_title: values.job_title || null,
      bio: values.bio || null,
      phone: values.phone || null,
      whatsapp_number: values.whatsapp_number || null,
      email: values.email || null,
      website_url: values.website_url || null,
      linkedin_handle: values.linkedin_handle || null,
      instagram_handle: values.instagram_handle || null,
      location: values.location || null,
      industry: values.industry || null,
      upi_id: values.upi_id || null,
      catalog_pdf_url: values.catalog_pdf_url || null,
      links: values.links,
    };

    // A direct tap mode follows the edited handle; if its target was removed, fall back to the hub.
    let tapPatch: Partial<VendorProfile> = {};
    if (current.tap_mode !== 'hub') {
      const { url, missingReason } = computeDirectRedirectUrl(current.tap_mode, { ...current, ...patch });
      tapPatch = missingReason ? { tap_mode: 'hub', direct_redirect_url: null } : { direct_redirect_url: url };
    }

    const { data, error } = await db
      .from('profiles')
      .update({ ...patch, ...tapPatch })
      .eq('id', tenant.owner_user_id)
      .select(PROFILE_COLUMNS)
      .single();
    if (error) dbError('Could not save your card', error);
    const profile = toVendorProfile(data);

    // Files uploaded for links that were just removed are deleted from storage too.
    const keptUrls = new Set([...profile.links.map((link) => link.url), profile.catalog_pdf_url, profile.avatar_url]);
    for (const link of current.links) {
      if (!keptUrls.has(link.url) && ownMediaPath(tenant, link.url)?.startsWith(`${MEDIA_KINDS.file.prefix}/`)) {
        await removeMedia(tenant, link.url);
      }
    }

    await updateTenantRecord(tenant.id, {
      full_name: profile.full_name,
      business_name: profile.business_name,
      job_title: profile.job_title,
      phone: profile.phone,
    });
    await syncDirectory(tenant, profile);
    return profile;
  });
}

const uploadRequestSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.string().min(1).max(100),
  size: z.number().int().positive().max(MEDIA_MAX_BYTES, 'Files can be at most 10 MB.'),
});

/** A one-time upload slot in this customer's public media storage. */
export async function createMediaUploadAction(
  kind: MediaKind,
  file: { name: string; type: string; size: number },
  clientId?: string
): Promise<ActionResult<SignedUploadTarget>> {
  return runAction('createMediaUpload', async () => {
    const tenant = kind === 'product' && clientId === undefined ? (await actionTenant()).tenant : await cardEditTenant(clientId);
    const spec = MEDIA_KINDS[z.enum(['avatar', 'product', 'catalog', 'file']).parse(kind)];
    const meta = uploadRequestSchema.parse(file);
    if (!spec.types.includes(meta.type)) {
      throw new ActionError(`${spec.label} must be ${spec.types.map((type) => type.split('/')[1].toUpperCase()).join(', ')}.`);
    }
    const path = `${spec.prefix}/${randomUUID()}-${safeFileName(meta.name)}`;
    const { data, error } = await getTenantDb(tenant).storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
    if (error || !data) dbError('Could not prepare the upload', error);
    return {
      ...getTenantUploadTarget(tenant),
      bucket: MEDIA_BUCKET,
      path,
      uploadPath: data.path,
      token: data.token,
    };
  });
}

export async function setProfileMediaAction(input: {
  field: 'avatar_url' | 'catalog_pdf_url';
  path: string | null;
}, clientId?: string): Promise<ActionResult<VendorProfile>> {
  return runAction('setProfileMedia', async () => {
    const tenant = await cardEditTenant(clientId);
    const field = z.enum(['avatar_url', 'catalog_pdf_url']).parse(input.field);
    const kind: MediaKind = field === 'avatar_url' ? 'avatar' : 'catalog';
    if (input.path !== null && !mediaPathPattern(kind).test(input.path)) {
      throw new ActionError('That upload is not valid. Please choose the file again.');
    }
    const db = getTenantDb(tenant);
    const current = await loadProfile(db, tenant.owner_user_id);
    if (!current) throw new ActionError('Your card profile is missing.');

    const url = input.path ? publicUrlFor(tenant, input.path) : null;
    const { data, error } = await db
      .from('profiles')
      .update({ [field]: url })
      .eq('id', tenant.owner_user_id)
      .select(PROFILE_COLUMNS)
      .single();
    if (error) dbError('Could not save the file', error);
    if (current[field] !== url) await removeMedia(tenant, current[field]);

    const profile = toVendorProfile(data);
    if (field === 'avatar_url') await syncDirectory(tenant, profile);
    return profile;
  });
}

/** Adds an uploaded file (PDF or picture) to the card's links, saved straight away. */
export async function addFileLinkAction(input: { path: string; label: string }, clientId?: string): Promise<ActionResult<VendorProfile>> {
  return runAction('addFileLink', async () => {
    const tenant = await cardEditTenant(clientId);
    if (typeof input?.path !== 'string' || !mediaPathPattern('file').test(input.path)) {
      throw new ActionError('That upload is not valid. Please choose the file again.');
    }
    const label =
      z.string().trim().max(200).catch('').parse(input.label).slice(0, MAX_LINK_LABEL).trim() || 'Document';
    const db = getTenantDb(tenant);
    const current = await loadProfile(db, tenant.owner_user_id);
    if (!current) throw new ActionError('Your card profile is missing.');
    const url = publicUrlFor(tenant, input.path);
    if (current.links.length >= MAX_CARD_LINKS) {
      await removeMedia(tenant, url);
      throw new ActionError(`A card can have up to ${MAX_CARD_LINKS} links. Remove one to add this file.`);
    }

    const { data, error } = await db
      .from('profiles')
      .update({ links: [...current.links, { label, url }] })
      .eq('id', tenant.owner_user_id)
      .select(PROFILE_COLUMNS)
      .single();
    if (error) dbError('Could not add the file to your card', error);
    return toVendorProfile(data);
  });
}

// ---------------------------------------------------------------------------
// Catalog products
// ---------------------------------------------------------------------------
export async function saveProductAction(input: {
  id?: string | null;
  values: unknown;
  imagePath?: string | null;
  removeImage?: boolean;
}): Promise<ActionResult<CatalogProduct>> {
  return runAction('saveProduct', async () => {
    const { tenant } = await actionTenant();
    const values = productSchema.parse(input.values);
    if (input.imagePath && !mediaPathPattern('product').test(input.imagePath)) {
      throw new ActionError('That photo upload is not valid. Please choose it again.');
    }
    const db = getTenantDb(tenant);
    const row: Record<string, unknown> = {
      name: values.name,
      description: values.description || null,
      price: values.price,
      unit: values.unit || null,
      sku: values.sku || null,
      is_active: values.is_active,
      sort_order: values.sort_order,
    };
    if (input.imagePath) row.image_url = publicUrlFor(tenant, input.imagePath);
    else if (input.removeImage) row.image_url = null;

    if (input.id) {
      const id = z.string().uuid().parse(input.id);
      const { data: existing, error: readError } = await db.from('products').select('image_url').eq('id', id).maybeSingle();
      if (readError) dbError('Could not find that product', readError);
      if (!existing) throw new ActionError('That product no longer exists.');
      const { data, error } = await db.from('products').update(row).eq('id', id).select(PRODUCT_COLUMNS).single();
      if (error) dbError('Could not save the product', error);
      if ('image_url' in row && existing.image_url !== row.image_url) await removeMedia(tenant, existing.image_url);
      return { ...(data as CatalogProduct), price: Number((data as CatalogProduct).price) };
    }

    const { data, error } = await db
      .from('products')
      .insert({ ...row, vendor_id: tenant.owner_user_id })
      .select(PRODUCT_COLUMNS)
      .single();
    if (error) dbError('Could not add the product', error);
    return { ...(data as CatalogProduct), price: Number((data as CatalogProduct).price) };
  });
}

export async function deleteProductAction(id: string): Promise<ActionResult> {
  return runAction('deleteProduct', async () => {
    const { tenant } = await actionTenant();
    const { data, error } = await getTenantDb(tenant)
      .from('products')
      .delete()
      .eq('id', z.string().uuid().parse(id))
      .select('image_url')
      .maybeSingle();
    if (error) dbError('Could not delete the product', error);
    await removeMedia(tenant, data?.image_url);
    return undefined;
  });
}

// ---------------------------------------------------------------------------
// Founder directory listing (stored centrally so anyone can search it)
// ---------------------------------------------------------------------------
export async function updateDirectoryListingAction(input: unknown): Promise<ActionResult<DirectoryListing>> {
  return runAction('updateDirectoryListing', async () => {
    const { tenant } = await actionTenant();
    const values = directoryListingSchema.parse(input);
    const profile = await loadProfile(getTenantDb(tenant), tenant.owner_user_id);
    if (!profile) throw new ActionError('Your card profile is missing.');
    return upsertDirectoryListing({
      tenant_id: tenant.id,
      slug: tenant.slug,
      full_name: profile.full_name,
      business_name: profile.business_name,
      job_title: profile.job_title,
      avatar_url: profile.avatar_url,
      industry: values.industry || null,
      city: values.city || null,
      bio: values.bio || null,
      tags: Array.from(new Set(values.tags)),
      is_listed: values.is_listed,
    });
  });
}
