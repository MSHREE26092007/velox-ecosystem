import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { dbError } from '@/lib/platform/action-result';
import { PROFILE_COLUMNS, toVendorProfile } from '@/lib/platform/cards';
import type { TenantWithSecret } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import { getTenantDb, getTenantUploadTarget } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import { ALLOWED_IMAGE_MIME_TYPES, MEDIA_MAX_BYTES, safeFileName } from '@/lib/validators/velox';
import type { SignedUploadTarget } from '@/types/platform';
import type { VendorProfile } from '@/types/velox';

// Photos and files shown on a card. Callers decide who may change which card; these helpers only check the file.

const MEDIA_BUCKET = 'public-media';
export const MEDIA_KINDS = {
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
export type MediaKind = keyof typeof MEDIA_KINDS;

export function mediaPathPattern(kind: MediaKind): RegExp {
  return new RegExp(`^${MEDIA_KINDS[kind].prefix}/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,80}$`);
}

export function publicUrlFor(tenant: TenantWithSecret, path: string): string {
  return getTenantDb(tenant).storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** The storage path (as this member's code names it) of a public URL we issued, or null. */
export function ownMediaPath(tenant: TenantWithSecret, url: string | null | undefined): string | null {
  if (!url) return null;
  const base = publicUrlFor(tenant, 'x').replace(/x$/, '');
  if (!url.startsWith(base)) return null;
  const path = decodeURIComponent(url.slice(base.length).split(/[?#]/)[0]);
  return path && !path.includes('..') ? path : null;
}

export async function removeMedia(tenant: TenantWithSecret, url: string | null | undefined): Promise<void> {
  const path = ownMediaPath(tenant, url);
  if (!path) return;
  const { error } = await getTenantDb(tenant).storage.from(MEDIA_BUCKET).remove([path]);
  if (error) console.error('[velox] media cleanup failed:', error.message);
}

const uploadRequestSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.string().min(1).max(100),
  size: z.number().int().positive().max(MEDIA_MAX_BYTES, 'Files can be at most 10 MB.'),
});

/** A one-time upload slot in this member's public media storage. */
export async function createMediaUpload(
  tenant: TenantWithSecret,
  kind: MediaKind,
  file: { name: string; type: string; size: number }
): Promise<SignedUploadTarget> {
  const spec = MEDIA_KINDS[kind];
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
}

/** Puts an uploaded photo or catalog on the card, or takes it off, and deletes the file it replaces. */
export async function setProfileMedia(
  tenant: TenantWithSecret,
  field: 'avatar_url' | 'catalog_pdf_url',
  path: string | null
): Promise<VendorProfile> {
  if (path !== null && !mediaPathPattern(field === 'avatar_url' ? 'avatar' : 'catalog').test(path)) {
    throw new ActionError('That upload is not valid. Please choose the file again.');
  }
  const db = getTenantDb(tenant);
  const current = await loadProfile(db, tenant.owner_user_id);
  if (!current) throw new ActionError('Your card profile is missing.');

  const url = path ? publicUrlFor(tenant, path) : null;
  const { data, error } = await db
    .from('profiles')
    .update({ [field]: url })
    .eq('id', tenant.owner_user_id)
    .select(PROFILE_COLUMNS)
    .single();
  if (error) dbError('Could not save the file', error);
  if (current[field] !== url) await removeMedia(tenant, current[field]);
  return toVendorProfile(data);
}
