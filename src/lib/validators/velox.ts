import { z } from 'zod';
import type { TapMode, VendorProfile } from '@/types/velox';

export const VELOX_CARD_BASE_URL = 'https://veloxconnect.app/c/';
export const NTAG213_MAX_URL_BYTES = 45;
export const RECEIVED_CATALOG_MAX_BYTES = 15 * 1024 * 1024; // 15 MB

export const ALLOWED_CATALOG_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

export function buildVeloxCardUrl(slug: string): string {
  return `${VELOX_CARD_BASE_URL}${slug.trim().toLowerCase()}`;
}

export const ntag213SlugSchema = z
  .string()
  .trim()
  .min(2, 'Slug must be at least 2 characters.')
  .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.')
  .refine(
    (slug) => getUtf8ByteLength(buildVeloxCardUrl(slug)) <= NTAG213_MAX_URL_BYTES,
    (slug) => ({
      message: `Encoded URL is ${getUtf8ByteLength(buildVeloxCardUrl(slug))} bytes; NTAG213 budget is strictly ${NTAG213_MAX_URL_BYTES} bytes (max 17-char slug).`,
    })
  );

export const tapModeSchema = z.enum(['hub', 'linkedin', 'whatsapp', 'instagram', 'upi']);

export function normalizePhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function extractSocialHandle(raw: string, platform: 'linkedin' | 'instagram'): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (platform === 'linkedin') {
    const match = trimmed.match(/linkedin\.com\/in\/([^/?#]+)/i);
    return match ? match[1] : trimmed.replace(/^@/, '');
  }
  const match = trimmed.match(/instagram\.com\/([^/?#]+)/i);
  return match ? match[1] : trimmed.replace(/^@/, '');
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
}): string {
  const search = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim() || 'Velox Merchant',
    cu: 'INR',
  });
  if (params.amount && params.amount > 0) {
    search.set('am', params.amount.toFixed(2));
  }
  if (params.note && params.note.trim()) {
    search.set('tn', params.note.trim().slice(0, 60));
  }
  return `upi://pay?${search.toString()}`;
}

export function computeDirectRedirectUrl(
  mode: TapMode,
  profile: Pick<
    VendorProfile,
    'linkedin_handle' | 'whatsapp_number' | 'phone' | 'instagram_handle' | 'upi_id' | 'business_name' | 'full_name'
  >
): { url: string | null; missingReason?: string } {
  if (mode === 'hub') {
    return { url: null };
  }

  if (mode === 'linkedin') {
    if (!profile.linkedin_handle?.trim()) {
      return { url: null, missingReason: 'Add your LinkedIn handle before enabling Direct LinkedIn mode.' };
    }
    const handle = extractSocialHandle(profile.linkedin_handle, 'linkedin');
    return { url: `https://www.linkedin.com/in/${encodeURIComponent(handle)}` };
  }

  if (mode === 'whatsapp') {
    const rawPhone = profile.whatsapp_number || profile.phone || '';
    const digits = normalizePhoneForWhatsApp(rawPhone);
    if (!digits || digits.length < 10) {
      return { url: null, missingReason: 'Add a valid WhatsApp number before enabling Direct WhatsApp mode.' };
    }
    return { url: `https://wa.me/${digits}` };
  }

  if (mode === 'instagram') {
    if (!profile.instagram_handle?.trim()) {
      return { url: null, missingReason: 'Add your Instagram handle before enabling Direct Instagram mode.' };
    }
    const handle = extractSocialHandle(profile.instagram_handle, 'instagram');
    return { url: `https://www.instagram.com/${encodeURIComponent(handle)}/` };
  }

  if (!profile.upi_id?.trim()) {
    return { url: null, missingReason: 'Add your UPI ID before enabling Direct UPI Pay mode.' };
  }

  return {
    url: buildUpiUri({
      upiId: profile.upi_id,
      payeeName: profile.business_name || profile.full_name,
    }),
  };
}

export const connectionDropSchema = z.object({
  customer_name: z.string().trim().min(2, 'Please enter your name (min 2 characters).').max(120),
  customer_phone: z
    .string()
    .trim()
    .min(8, 'Enter a valid WhatsApp / phone number.')
    .max(24)
    .regex(/^[+\d\s()-]{8,24}$/, 'Phone number contains invalid characters.'),
  customer_email: z
    .string()
    .trim()
    .email('Enter a valid email address.')
    .optional()
    .or(z.literal('')),
  company_name: z.string().trim().max(120).optional().or(z.literal('')),
  catalog_url: z
    .string()
    .trim()
    .url('Catalog link must be a valid https:// or http:// URL.')
    .optional()
    .or(z.literal('')),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

export const posPaymentSchema = z.object({
  amount: z.coerce
    .number()
    .positive('Amount must be greater than ₹0.')
    .max(100000, 'Single tap transaction limit is ₹1,00,000.'),
  note: z.string().trim().max(120).optional().or(z.literal('')),
});

export const walletCreateSchema = z.object({
  card_uid: z.string().trim().min(4, 'Card UID must be at least 4 characters.').max(64),
  holder_name: z.string().trim().min(2, 'Holder name is required.').max(120),
  holder_phone: z.string().trim().max(24).optional().or(z.literal('')),
  initial_balance: z.coerce.number().min(0, 'Initial balance cannot be negative.').max(500000),
});

export const walletTopupSchema = z.object({
  amount: z.coerce.number().positive('Top-up amount must be greater than ₹0.').max(100000),
  note: z.string().trim().max(120).optional().or(z.literal('')),
});
