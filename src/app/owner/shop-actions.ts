'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { ActionError, actionPlatformAdmin } from '@/lib/platform/session';
import { getOrderById, saveShopProduct, saveShopSettings, updateOrderByOwner, type ShopProduct, type ShopSettings } from '@/lib/platform/shop';
import {
  ORDER_STATUSES,
  ownerOrderUpdateSchema,
  OWNER_NEXT_STATUSES,
  shopProductSchema,
  shopSettingsSchema,
  type ShopProductInput,
} from '@/lib/validators/shop';
import { ALLOWED_IMAGE_MIME_TYPES, MEDIA_MAX_BYTES, safeFileName } from '@/lib/validators/velox';
import type { ActionResult, SignedUploadTarget } from '@/types/platform';

const SHOP_BUCKET = 'public-media';
const SHOP_IMAGE_PATH = /^shop\/[0-9a-f-]{36}-[A-Za-z0-9._-]{1,80}$/;

export async function ownerSaveShopSettingsAction(
  _previous: ActionResult<ShopSettings> | null,
  form: FormData
): Promise<ActionResult<ShopSettings>> {
  return runAction('ownerSaveShopSettings', async () => {
    await actionPlatformAdmin();
    const version = z.string().datetime({ offset: true }).parse(form.get('version'));
    const values = shopSettingsSchema.parse({
      is_open: form.get('is_open') === 'on',
      upi_id: form.get('upi_id'),
      payee_name: form.get('payee_name'),
      delivery_fee: form.get('delivery_fee'),
      delivery_note: form.get('delivery_note'),
    });
    if (Boolean(values.upi_id) !== Boolean(values.payee_name)) {
      throw new ActionError('Enter both the UPI ID and payee name, or leave both blank for enquiries only.');
    }
    const saved = await saveShopSettings(values, version);
    revalidatePath('/owner/shop');
    revalidatePath('/shop');
    return saved;
  });
}

/** A one-time upload slot for a product photo in the public media bucket. */
export async function ownerCreateShopImageUploadAction(file: { name: string; type: string; size: number }): Promise<ActionResult<SignedUploadTarget>> {
  return runAction('ownerCreateShopImageUpload', async () => {
    await actionPlatformAdmin();
    const meta = z
      .object({
        name: z.string().min(1).max(200),
        type: z.enum(ALLOWED_IMAGE_MIME_TYPES, { errorMap: () => ({ message: 'Photos must be PNG, JPEG or WEBP.' }) }),
        size: z.number().int().positive().max(MEDIA_MAX_BYTES, 'Photos can be at most 10 MB.'),
      })
      .parse(file);
    const env = getControlPlaneEnv();
    if (!env) throw new ActionError('The platform is not configured.');
    const path = `shop/${randomUUID()}-${safeFileName(meta.name)}`;
    const { data, error } = await getControlPlaneAdmin().storage.from(SHOP_BUCKET).createSignedUploadUrl(path);
    if (error || !data) throw new Error(`Could not prepare the upload: ${error?.message ?? 'no data'}`);
    return { url: env.url, publishableKey: env.anonKey, bucket: SHOP_BUCKET, path, uploadPath: data.path, token: data.token };
  });
}

export async function ownerSaveShopProductAction(
  id: string | null,
  input: ShopProductInput,
  image: { path: string } | { remove: true } | null
): Promise<ActionResult<ShopProduct>> {
  return runAction('ownerSaveShopProduct', async () => {
    await actionPlatformAdmin();
    const values = shopProductSchema.parse(input);
    const productId = id === null ? null : z.string().uuid().parse(id);
    let imageUrl: string | null | undefined;
    if (image && 'path' in image) {
      if (!SHOP_IMAGE_PATH.test(image.path)) throw new ActionError('Upload the photo again.');
      imageUrl = getControlPlaneAdmin().storage.from(SHOP_BUCKET).getPublicUrl(image.path).data.publicUrl;
    } else if (image && 'remove' in image) {
      imageUrl = null;
    }
    const saved = await saveShopProduct(productId, { ...values, ...(imageUrl !== undefined ? { image_url: imageUrl } : {}) });
    revalidatePath('/owner/shop');
    revalidatePath('/shop');
    return saved;
  });
}

export async function ownerUpdateOrderAction(
  orderId: string,
  input: { from: string; status: string; tracking_note?: string }
): Promise<ActionResult<null>> {
  return runAction('ownerUpdateOrder', async () => {
    await actionPlatformAdmin();
    const id = z.string().uuid().parse(orderId);
    const from = z.enum(ORDER_STATUSES).parse(input.from);
    const { status, tracking_note } = ownerOrderUpdateSchema.parse(input);
    if (!OWNER_NEXT_STATUSES[from].includes(status)) throw new ActionError('That change is not allowed for this order.');
    const order = await getOrderById(id);
    if (!order) throw new ActionError('Order not found.');
    await updateOrderByOwner(id, from, status, tracking_note);
    revalidatePath('/owner/shop');
    revalidatePath(`/shop/orders/${id}`);
    return null;
  });
}
