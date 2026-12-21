'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { placeOrderAction } from '@/app/shop/actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';
import { isPolicyPublished } from '@/lib/site/policies';
import { INDIAN_STATES } from '@/lib/validators/shop';

/** Contact and delivery details; prices are worked out again on the server. */
export function CheckoutForm({
  lines,
  defaults,
}: {
  lines: Array<{ productId: string; quantity: number }>;
  defaults: { name: string; email: string; phone: string };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const value = (name: string) => String(form.get(name) ?? '');
        setError(null);
        startTransition(async () => {
          const result = await placeOrderAction({
            lines,
            contact_name: value('contact_name'),
            contact_phone: value('contact_phone'),
            contact_email: value('contact_email'),
            ship_line1: value('ship_line1'),
            ship_line2: value('ship_line2'),
            ship_city: value('ship_city'),
            ship_state: value('ship_state') as (typeof INDIAN_STATES)[number],
            ship_pincode: value('ship_pincode'),
            customer_note: value('customer_note'),
          });
          if (!result.ok) {
            setError(result.error);
            return;
          }
          router.push(`/shop/orders/${result.data.id}`);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name">
          <TextInput name="contact_name" autoComplete="name" required defaultValue={defaults.name} maxLength={80} />
        </Field>
        <Field label="Phone (for delivery)">
          <TextInput name="contact_phone" type="tel" autoComplete="tel" required defaultValue={defaults.phone} maxLength={20} />
        </Field>
      </div>
      <Field label="Email (optional)">
        <TextInput name="contact_email" type="email" autoComplete="email" defaultValue={defaults.email} maxLength={254} />
      </Field>
      <Field label="Address line 1">
        <TextInput name="ship_line1" autoComplete="address-line1" required maxLength={120} placeholder="House / office, street" />
      </Field>
      <Field label="Address line 2 (optional)">
        <TextInput name="ship_line2" autoComplete="address-line2" maxLength={120} placeholder="Area, landmark" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="City">
          <TextInput name="ship_city" autoComplete="address-level2" required maxLength={60} />
        </Field>
        <Field label="State">
          <select
            name="ship_state"
            required
            defaultValue=""
            autoComplete="address-level1"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
          >
            <option value="" disabled>
              Choose
            </option>
            {INDIAN_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </Field>
        <Field label="PIN code">
          <TextInput name="ship_pincode" inputMode="numeric" autoComplete="postal-code" required pattern="[1-9][0-9]{5}" maxLength={6} />
        </Field>
      </div>
      <Field label="Note for us (optional)">
        <TextInput name="customer_note" maxLength={300} placeholder="For example, the name to print on the card" />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {isPolicyPublished('refunds') && isPolicyPublished('shipping') ? (
        <p className="text-[11px] leading-relaxed text-zinc-500">
          Paid orders cannot be cancelled or refunded, except when a card arrives damaged, faulty or wrong, or does not arrive. See{' '}
          <Link href="/refunds" className="font-semibold text-zinc-300 hover:text-white">
            Refunds &amp; cancellations
          </Link>{' '}
          and{' '}
          <Link href="/shipping" className="font-semibold text-zinc-300 hover:text-white">
            Shipping
          </Link>
          .
        </p>
      ) : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        Place order and pay by UPI
      </PrimaryButton>
    </form>
  );
}
