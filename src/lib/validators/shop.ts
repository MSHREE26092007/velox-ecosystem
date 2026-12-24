import { z } from 'zod';

// Card shop: shared by the forms and the server.

export const ORDER_STATUSES = ['awaiting_payment', 'payment_submitted', 'paid', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: 'Waiting for payment',
  payment_submitted: 'Payment being checked',
  paid: 'Paid, being prepared',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const MAX_ORDER_LINES = 10;
export const MAX_QUANTITY = 50;

export const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
] as const;

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : null));

export const orderLineSchema = z.object({
  productId: z.string().uuid('Unknown product.'),
  quantity: z.coerce.number().int().min(1, 'Choose at least 1.').max(MAX_QUANTITY, `At most ${MAX_QUANTITY} of one item.`),
});

export const checkoutSchema = z.object({
  lines: z.array(orderLineSchema).min(1, 'Your order is empty.').max(MAX_ORDER_LINES),
  contact_name: z.string().trim().min(2, 'Enter your name.').max(80),
  contact_phone: z
    .string()
    .trim()
    .regex(/^[0-9+() -]{8,20}$/, 'Enter a phone number we can call about delivery.'),
  contact_email: z
    .string()
    .trim()
    .max(254)
    .email('Enter a valid email address.')
    .optional()
    .or(z.literal(''))
    .transform((value) => (value ? value : null)),
  ship_line1: z.string().trim().min(3, 'Enter the delivery address.').max(120),
  ship_line2: optional(120),
  ship_city: z.string().trim().min(2, 'Enter the city.').max(60),
  ship_state: z.enum(INDIAN_STATES, { errorMap: () => ({ message: 'Choose the state.' }) }),
  ship_pincode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'Enter the 6-digit PIN code.'),
  customer_note: optional(300),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

/** The 12-digit UPI reference (UTR / UPI Ref No.) shown in the payer's UPI app. */
export const paymentReferenceSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, ''))
  .pipe(z.string().regex(/^[0-9]{12}$/, 'The UPI reference number has 12 digits. Find it in your UPI app under this payment.'));

export const shopSettingsSchema = z.object({
  is_open: z.boolean(),
  upi_id: z
    .string()
    .trim()
    .max(80)
    .regex(/^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/, 'UPI IDs look like name@bank.')
    .optional()
    .or(z.literal(''))
    .transform((value) => (value ? value : null)),
  payee_name: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || value.length >= 2, 'Enter the name shown in UPI apps.'),
  delivery_fee: z.coerce
    .number()
    .min(0, 'Delivery fee cannot be negative.')
    .max(10000)
    // The database keeps two decimals.
    .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, 'Enter the delivery fee in rupees and paise, like 49.50.'),
  delivery_note: optional(300),
});
export type ShopSettingsInput = z.input<typeof shopSettingsSchema>;

export const shopProductSchema = z.object({
  name: z.string().trim().min(2, 'Enter the product name.').max(80),
  description: optional(600),
  price: z.coerce.number().positive('Enter a price above ₹0.').max(100000),
  is_active: z.boolean(),
  sort_order: z.coerce.number().int().min(-1000).max(1000).default(0),
});
export type ShopProductInput = z.input<typeof shopProductSchema>;

export const ownerOrderUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  tracking_note: optional(200),
});

/** Which status changes the owner may make from each status. */
export const OWNER_NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  awaiting_payment: ['paid', 'cancelled'],
  payment_submitted: ['paid', 'awaiting_payment', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function formatRupees(value: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(value);
}
