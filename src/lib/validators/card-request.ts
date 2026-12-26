import { z } from 'zod';
import { normalizeLinkUrl } from '@/lib/card-links';
import { cardLinksSchema, ntag213SlugSchema } from '@/lib/validators/velox';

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
const optionalEmail = z.string().trim().toLowerCase().max(200).email('Enter a valid email address.').optional().or(z.literal(''));
const optionalPhone = z
  .string()
  .trim()
  .max(24)
  .regex(/^[+\d\s()-]*$/, 'Phone number contains invalid characters.')
  .optional()
  .or(z.literal(''));

export const cardRequestSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name.').max(120),
  business_name: optionalText(120),
  job_title: optionalText(80),
  phone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number.')
    .max(24)
    .regex(/^[+\d\s()-]{7,24}$/, 'Phone number contains invalid characters.'),
  whatsapp_number: optionalPhone,
  owner_email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(200),
  contact_email: optionalEmail,
  bio: optionalText(500),
  location: optionalText(120),
  industry: optionalText(80),
  upi_id: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/, 'UPI IDs look like name@bank.')
    .optional()
    .or(z.literal('')),
  website_url: optionalUrl,
  catalog_pdf_url: optionalUrl,
  linkedin_handle: optionalText(200),
  instagram_handle: optionalText(200),
  links: cardLinksSchema.default([]),
  requested_slug: ntag213SlugSchema,
  notes: optionalText(500),
  /** Hidden honeypot field — humans leave this empty. */
  company_fax: z.string().max(120).optional().or(z.literal('')),
});

export type CardRequestInput = z.infer<typeof cardRequestSchema>;

export type CardRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CardRequestRecord {
  id: string;
  reference_code: string;
  status: CardRequestStatus;
  full_name: string;
  business_name: string | null;
  job_title: string | null;
  phone: string;
  whatsapp_number: string | null;
  owner_email: string;
  contact_email: string | null;
  bio: string | null;
  location: string | null;
  industry: string | null;
  upi_id: string | null;
  website_url: string | null;
  catalog_pdf_url: string | null;
  linkedin_handle: string | null;
  instagram_handle: string | null;
  links: Array<{ label: string; url: string }>;
  requested_slug: string;
  notes: string | null;
  source: string;
  tenant_id: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}
