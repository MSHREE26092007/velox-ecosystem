import { z } from 'zod';

// Entry check-in: passes for the cards a member lets in at their door (a gym, office, club or
// event), checked at a check-in station that reads each card's chip number.

/**
 * A chip number as the station stores it, like "04:A2:3B:4C:5D:6E:7F" (what Android phones read).
 * Typed numbers are accepted with or without colons, spaces or dashes, in any letter case.
 */
export function normalizeChipNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let value = raw.trim().toUpperCase().replace(/[\s-]/g, '');
  if (!value.includes(':') && /^[0-9A-F]+$/.test(value) && value.length >= 8 && value.length % 2 === 0) {
    value = (value.match(/.{2}/g) ?? []).join(':');
  }
  return /^[0-9A-Z:]{4,64}$/.test(value) ? value : null;
}

export const ENTRY_REASONS = ['ok', 'unknown', 'paused', 'expired'] as const;
export type EntryReason = (typeof ENTRY_REASONS)[number];

export const chipNumberSchema = z
  .string({ required_error: 'Enter the card number, or tap the card to fill it in.' })
  .transform((value, context) => {
    const chip = normalizeChipNumber(value);
    if (!chip) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Card numbers look like 04:A2:3B:4C:5D:6E:7F. Tap the card to fill it in.',
      });
      return z.NEVER;
    }
    return chip;
  });

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((value) => value || null);

export const entryPassSchema = z.object({
  card_uid: chipNumberSchema,
  holder_name: z
    .string()
    .trim()
    .min(2, 'Enter the person’s name.')
    .max(120, 'Names can be at most 120 characters.'),
  holder_phone: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || /^[0-9+() -]{8,24}$/.test(value), 'Phone numbers use digits, spaces and + only.'),
  plan: optionalText(80, 'Plans can be at most 80 characters.'),
  valid_until: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null)
    .refine(
      (value) => value === null || (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))),
      'Choose the last day from the calendar.'
    ),
});

export type EntryPassInput = z.input<typeof entryPassSchema>;
