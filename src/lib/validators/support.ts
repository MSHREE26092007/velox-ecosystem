import { z } from 'zod';

// The "Send us a message" form on the Contact us page, the team quote form on the
// Bulk & corporate orders page, and the owner's public contact details shown on
// Contact us. No runtime imports but zod, so node can unit-test this file.

/** What the Contact us form offers. */
export const CONTACT_TOPICS = ['order', 'card', 'account', 'privacy', 'complaint', 'other'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
/** Everything the owner's Support inbox holds: Contact us messages and team quote requests. */
export const SUPPORT_TOPICS = [...CONTACT_TOPICS, 'bulk'] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const SUPPORT_TOPIC_LABEL: Record<SupportTopic, string> = {
  order: 'An order from the card shop',
  card: 'My Velox card',
  account: 'My account or card page',
  privacy: 'My personal data',
  complaint: 'A complaint',
  other: 'Something else',
  bulk: 'A bulk or corporate order',
};

export const SUPPORT_MESSAGE_STATUSES = ['new', 'done'] as const;
export type SupportMessageStatus = (typeof SUPPORT_MESSAGE_STATUSES)[number];

const PHONE = /^[0-9+() -]{8,20}$/;

const optionalText = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || value.length >= min, message);

const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .email('Enter a valid email address.')
  .optional()
  .or(z.literal(''))
  .transform((value) => (value ? value : null));

const optionalPhone = z
  .string()
  .trim()
  .regex(PHONE, 'Enter a valid phone number.')
  .optional()
  .or(z.literal(''))
  .transform((value) => (value ? value : null));

export const supportMessageSchema = z
  .object({
    topic: z.enum(CONTACT_TOPICS, { errorMap: () => ({ message: 'Choose what your message is about.' }) }),
    name: z.string().trim().min(2, 'Enter your name.').max(80, 'Your name is too long.'),
    email: optionalEmail,
    phone: optionalPhone,
    order_number: z
      .string()
      .optional()
      .transform((value) => (value ?? '').replace(/\s+/g, '').toUpperCase())
      // Accept "1001", "vc1001" and "VC 1001" as VC-1001.
      .transform((value) => value.replace(/^(?:VC-?)?(\d+)$/, 'VC-$1'))
      .refine((value) => value === '' || /^VC-[0-9]{4,10}$/.test(value), 'Order numbers look like VC-1001.')
      .transform((value) => value || null),
    message: z
      .string()
      .trim()
      .min(10, 'Please write a little more (at least 10 characters).')
      .max(2000, 'Please keep your message under 2,000 characters.'),
  })
  .refine((value) => value.email || value.phone, {
    message: 'Give an email address or a phone number so we can reply.',
    path: ['email'],
  });

/** A card enquiry from the shop: marked as one in the inbox, and long enough even when it is only "1 × NFC". */
export const shopEnquirySchema = z
  .object({ message: z.string().trim().min(1, 'Tell us which cards you need.') })
  .passthrough()
  .transform((value) => ({ ...value, topic: 'order', order_number: '', message: `Card quote request — ${value.message}` }))
  .pipe(supportMessageSchema);

export type SupportMessageInput = z.input<typeof supportMessageSchema>;

/** The card a company asks about on the team quote form. */
export const BULK_CARD_TYPES = ['standard', 'custom', 'unsure'] as const;
export type BulkCardType = (typeof BULK_CARD_TYPES)[number];

export const BULK_CARD_TYPE_LABEL: Record<BulkCardType, string> = {
  standard: 'Ready-made Velox card',
  custom: 'With our logo or design (we confirm what’s possible)',
  unsure: 'Not sure yet',
};

/** What the team quote form sends. */
export type BulkQuoteInput = {
  company: string;
  name: string;
  email?: string;
  phone?: string;
  card_count: string | number;
  card_type: string;
  delivery_city: string;
  delivery_pin: string;
  needed_by?: string;
  message?: string;
};

/** A checked team quote request, as the Support inbox stores it. */
export type BulkQuote = {
  company: string;
  name: string;
  email: string | null;
  phone: string | null;
  card_count: number;
  card_type: BulkCardType;
  delivery_city: string;
  delivery_pin: string;
  needed_by: string | null;
  message: string | null;
};

const PIN_CODE = /^[1-9][0-9]{5}$/;

/** A real calendar day written YYYY-MM-DD (2027-02-30 is not one). */
function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const requiredText = (min: number, max: number, missing: string, tooLong: string) =>
  z.string({ required_error: missing, invalid_type_error: missing }).trim().min(min, missing).max(max, tooLong);

const cardCount = z
  .union([z.string(), z.number()], { errorMap: () => ({ message: 'Enter how many cards you need.' }) })
  .transform((value, ctx) => {
    const fail = (message: string) => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message });
      return z.NEVER;
    };
    const text = typeof value === 'number' ? String(value) : value.trim();
    if (!text) return fail('Enter how many cards you need.');
    const count = Number(text);
    if (!Number.isFinite(count)) return fail('Enter how many cards you need, as a number.');
    if (!Number.isInteger(count)) return fail('Enter a whole number of cards.');
    if (count < 1) return fail('Enter how many cards you need.');
    if (count > 100_000) return fail('For more than 1,00,000 cards, tell us the number in your message.');
    return count;
  });

/**
 * The team quote form on the Bulk & corporate orders page. `today` is today's date in India
 * (YYYY-MM-DD): the date the cards are needed by can be today or later.
 */
export function bulkQuoteSchema(today: string): z.ZodType<BulkQuote, z.ZodTypeDef, BulkQuoteInput> {
  return z
    .object({
      company: requiredText(2, 120, 'Enter your company or organisation name.', 'The company name is too long.'),
      name: requiredText(2, 80, 'Enter your name.', 'Your name is too long.'),
      email: optionalEmail,
      phone: optionalPhone,
      card_count: cardCount,
      card_type: z.enum(BULK_CARD_TYPES, { errorMap: () => ({ message: 'Choose a card type.' }) }),
      delivery_city: requiredText(2, 80, 'Enter the city to deliver to.', 'The city name is too long.'),
      delivery_pin: z
        .string({ required_error: 'Enter a 6-digit PIN code.', invalid_type_error: 'Enter a 6-digit PIN code.' })
        .transform((value) => value.replace(/\s+/g, ''))
        .refine((value) => PIN_CODE.test(value), 'Enter a 6-digit PIN code.'),
      needed_by: z
        .string()
        .trim()
        .optional()
        .transform((value) => value || null)
        .refine((value) => value === null || (isCalendarDay(value) && value >= today), 'Choose today or a later date.'),
      message: z
        .string()
        .trim()
        .max(2000, 'Please keep your message under 2,000 characters.')
        .optional()
        .transform((value) => value || null),
    })
    .refine((value) => value.email || value.phone, {
      message: 'Give an email address or a phone number so we can reply.',
      path: ['email'],
    });
}

export const siteContactSchema = z.object({
  business_address: optionalText(5, 300, 'The address is too short.'),
  support_email: optionalEmail,
  support_phone: optionalPhone,
  support_hours: optionalText(3, 80, 'Hours are too short, for example: Mon–Sat, 10 am–6 pm.'),
  grievance_officer: optionalText(2, 80, 'Enter the full name of the person who handles complaints.'),
});

export type SiteContactInput = z.input<typeof siteContactSchema>;
