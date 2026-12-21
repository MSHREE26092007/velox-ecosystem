import { z } from 'zod';

// The "Send us a message" form on the Contact us page, and the owner's public
// contact details shown on that page.

export const SUPPORT_TOPICS = ['order', 'card', 'account', 'privacy', 'complaint', 'other'] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const SUPPORT_TOPIC_LABEL: Record<SupportTopic, string> = {
  order: 'An order from the card shop',
  card: 'My Velox card',
  account: 'My account or card page',
  privacy: 'My personal data',
  complaint: 'A complaint',
  other: 'Something else',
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
    topic: z.enum(SUPPORT_TOPICS, { errorMap: () => ({ message: 'Choose what your message is about.' }) }),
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

export type SupportMessageInput = z.input<typeof supportMessageSchema>;

export const siteContactSchema = z.object({
  business_address: optionalText(5, 300, 'The address is too short.'),
  support_email: optionalEmail,
  support_phone: optionalPhone,
  support_hours: optionalText(3, 80, 'Hours are too short, for example: Mon–Sat, 10 am–6 pm.'),
  grievance_officer: optionalText(2, 80, 'Enter the full name of the person who handles complaints.'),
});

export type SiteContactInput = z.input<typeof siteContactSchema>;
