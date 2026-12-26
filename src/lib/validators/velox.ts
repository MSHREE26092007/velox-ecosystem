import { z } from 'zod';
import {
  isHttpUrl,
  MAX_CARD_LINKS,
  MAX_LINK_LABEL,
  MAX_LINK_URL,
  normalizeLinkUrl,
  type CardLink,
} from '@/lib/card-links';
import type { TapMode, VendorProfile } from '@/types/velox';

/**
 * Where NFC cards, QR codes and saved contacts point: NEXT_PUBLIC_CARD_BASE_URL (for example
 * your own domain, once it is connected), else this site's address (NEXT_PUBLIC_SITE_URL), else
 * Vercel's production address. They are read at build time, so changing them needs a redeploy.
 */
function cardOrigin(): string {
  const vercelProduction = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const configured =
    process.env.NEXT_PUBLIC_CARD_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (vercelProduction ? `https://${vercelProduction}` : 'http://localhost:3000');
  return configured.replace(/\/+$/, '');
}

export const VELOX_SITE_ORIGIN = cardOrigin();
export const VELOX_CARD_BASE_URL = `${VELOX_SITE_ORIGIN}/c/`;

/** Pre-written cards: 8 characters without look-alikes (no I, L, O, 0 or 1). */
export const CARD_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CARD_CODE_PATTERN = /^[A-HJKMNP-Z2-9]{8}$/;

/** Accepts "abcd-2345", "ABCD 2345" and the like; null when it cannot be a card code. */
export function normalizeCardCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[\s-]/g, '');
  return CARD_CODE_PATTERN.test(code) ? code : null;
}

/** ABCD-2345: easier to read aloud and to type. */
export function formatCardCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** The link written on a pre-written card. */
export function buildCardCodeUrl(code: string): string {
  return `${VELOX_SITE_ORIGIN}/t/${code}`;
}
/**
 * Bytes the full link may use on an NTAG213 chip. The chip has 144 bytes; the NDEF framing takes
 * about 8 and "https://" is stored as a single byte, so 120 leaves a safety margin.
 */
export const NTAG213_MAX_URL_BYTES = 120;
/** Card addresses are at most 18 characters (the database enforces the same limit). */
export const MAX_SLUG_CHARS = 18;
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

/** Added to links written on NFC cards and printed as QR codes, so the dashboard can count taps and scans. */
export const NFC_SOURCE_SUFFIX = '?src=nfc';
export const QR_SOURCE_SUFFIX = '?src=qr';

/** The link written on a member's NFC card. */
export function buildNfcCardUrl(slug: string): string {
  return `${buildVeloxCardUrl(slug)}${NFC_SOURCE_SUFFIX}`;
}

/** The link in a member's card QR code. */
export function buildQrCardUrl(slug: string): string {
  return `${buildVeloxCardUrl(slug)}${QR_SOURCE_SUFFIX}`;
}

/** Longest card address allowed: 18 characters, or less if a long domain would not fit on an NTAG213 chip. */
export const MAX_SLUG_LENGTH = Math.min(
  MAX_SLUG_CHARS,
  NTAG213_MAX_URL_BYTES - getUtf8ByteLength(VELOX_CARD_BASE_URL) - getUtf8ByteLength(NFC_SOURCE_SUFFIX)
);

export const ntag213SlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Card address must be at least 2 characters.')
  .max(MAX_SLUG_LENGTH, `Card address can be at most ${MAX_SLUG_LENGTH} characters.`)
  .regex(
    /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/,
    'Use lowercase letters, numbers and hyphens, starting and ending with a letter or number.'
  )
  .refine(
    (slug) => getUtf8ByteLength(buildNfcCardUrl(slug)) <= NTAG213_MAX_URL_BYTES,
    (slug) => ({
      message: `Encoded URL is ${getUtf8ByteLength(buildNfcCardUrl(slug))} bytes; NTAG213 budget is strictly ${NTAG213_MAX_URL_BYTES} bytes (max ${MAX_SLUG_LENGTH}-character address).`,
    })
  );

/** Turns a name into a card-address suggestion that fits the chip. */
export function suggestSlug(source: string): string {
  return source
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, '');
}

export const tapModeSchema = z.enum(['hub', 'linkedin', 'whatsapp', 'instagram', 'upi', 'link']);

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

/** The places Direct link mode can send a tap: the website, then the card's links. */
export function linkTapTargets(profile: Pick<VendorProfile, 'website_url' | 'links'>): CardLink[] {
  const targets: CardLink[] = [];
  if (profile.website_url && isHttpUrl(profile.website_url)) targets.push({ label: 'Website', url: profile.website_url });
  for (const link of profile.links ?? []) {
    if (isHttpUrl(link.url) && !targets.some((target) => target.url === link.url)) targets.push(link);
  }
  return targets;
}

/**
 * Where a tap goes in a direct mode. For Direct link mode, `linkTarget` is the link the member
 * picked; without it the current choice is kept while it is still on the card.
 */
export function computeDirectRedirectUrl(
  mode: TapMode,
  profile: Pick<
    VendorProfile,
    | 'linkedin_handle'
    | 'whatsapp_number'
    | 'phone'
    | 'instagram_handle'
    | 'upi_id'
    | 'business_name'
    | 'full_name'
    | 'website_url'
    | 'links'
    | 'direct_redirect_url'
  >,
  linkTarget?: string | null
): { url: string | null; missingReason?: string } {
  if (mode === 'hub') {
    return { url: null };
  }

  if (mode === 'link') {
    const targets = linkTapTargets(profile);
    if (targets.length === 0) {
      return { url: null, missingReason: 'Add your website or a link to your card before choosing Direct link mode.' };
    }
    const wanted = linkTarget ?? profile.direct_redirect_url;
    if (wanted && targets.some((target) => target.url === wanted)) return { url: wanted };
    if (!linkTarget && targets.length === 1) return { url: targets[0].url };
    return { url: null, missingReason: 'Choose which link a tap should open.' };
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

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));
const optionalUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() ? normalizeLinkUrl(value) : value),
  z
    .string()
    .trim()
    .max(500)
    .url('Enter a full link starting with https://')
    .refine((value) => /^https?:\/\//i.test(value), 'Links must start with https:// or http://')
    .optional()
    .or(z.literal(''))
);
const optionalEmail = z.string().trim().max(200).email('Enter a valid email address.').optional().or(z.literal(''));
const optionalPhone = z
  .string()
  .trim()
  .max(24)
  .regex(/^[+\d\s()-]*$/, 'Phone number contains invalid characters.')
  .optional()
  .or(z.literal(''));

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(200);
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters for your password.')
  .max(72, 'Passwords can be at most 72 characters.');

export const workspaceSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name.').max(120),
  business_name: optionalText(120),
  job_title: optionalText(80),
  phone: optionalPhone,
  slug: ntag213SlugSchema,
});

export const cardSubmissionSchema = workspaceSchema.extend({
  email: optionalEmail,
  whatsapp_number: optionalPhone,
  bio: optionalText(500),
  website_url: optionalUrl,
  linkedin_handle: optionalText(200),
  instagram_handle: optionalText(200),
  location: optionalText(120),
  industry: optionalText(80),
  upi_id: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/, 'UPI IDs look like name@bank.')
    .optional()
    .or(z.literal('')),
});

export type CardSubmissionInput = z.infer<typeof cardSubmissionSchema>;

export const cardLinkSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Give each link a name, for example “Facebook” or “Price list”.')
    .max(MAX_LINK_LABEL, `Link names can be at most ${MAX_LINK_LABEL} characters.`),
  url: z.preprocess(
    (value) => (typeof value === 'string' ? normalizeLinkUrl(value) : value),
    z
      .string()
      .min(1, 'Paste the link’s address.')
      .max(MAX_LINK_URL, `Links can be at most ${MAX_LINK_URL} characters.`)
      .refine(isHttpUrl, 'Links must be web addresses, like https://facebook.com/yourpage.')
  ),
});

export const cardLinksSchema = z
  .array(cardLinkSchema)
  .max(MAX_CARD_LINKS, `A card can have up to ${MAX_CARD_LINKS} links.`);

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name.').max(120),
  business_name: optionalText(120),
  job_title: optionalText(80),
  bio: optionalText(500),
  phone: optionalPhone,
  whatsapp_number: optionalPhone,
  email: optionalEmail,
  website_url: optionalUrl,
  linkedin_handle: optionalText(200),
  instagram_handle: optionalText(200),
  location: optionalText(120),
  industry: optionalText(80),
  upi_id: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/, 'UPI IDs look like name@bank.')
    .optional()
    .or(z.literal('')),
  catalog_pdf_url: optionalUrl,
  links: cardLinksSchema.default([]),
});

export const productSchema = z.object({
  name: z.string().trim().min(1, 'Give the product a name.').max(120),
  description: optionalText(600),
  price: z.coerce.number().min(0, 'Price cannot be negative.').max(10_000_000),
  unit: optionalText(30),
  sku: optionalText(40),
  is_active: z.boolean().default(true),
  sort_order: z.coerce.number().int().min(0).max(10_000).default(0),
});

export const directoryListingSchema = z.object({
  is_listed: z.boolean(),
  industry: optionalText(80),
  city: optionalText(80),
  bio: optionalText(300),
  tags: z
    .array(z.string().trim().toLowerCase().min(1).max(30))
    .max(8, 'Use at most 8 tags.')
    .default([]),
});

export const savedContactNoteSchema = z.object({
  notes: optionalText(500),
});

export const MEDIA_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

/** Keeps only safe characters for a storage object name. */
export function safeFileName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+/, '')
    .slice(-80);
  return cleaned || 'file';
}
