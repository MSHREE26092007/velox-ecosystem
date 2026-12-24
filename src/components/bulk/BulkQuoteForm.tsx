'use client';

import { useRef, useState, useTransition } from 'react';
import { Send } from 'lucide-react';
import { sendBulkQuoteAction } from '@/app/bulk-orders/actions';
import { Field, inputClass, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import { BULK_CARD_TYPE_LABEL, BULK_CARD_TYPES } from '@/lib/validators/support';

type Message = { tone: 'success' | 'error'; text: string } | null;

/**
 * The team quote form on the Bulk & corporate orders page. Requests go to the owner console's
 * Support inbox. `today` is today's date in India, the earliest date the cards can be needed by.
 */
export function BulkQuoteForm({ today }: { today: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      ref={formRef}
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const text = (name: string) => String(form.get(name) ?? '');
        setMessage(null);
        startTransition(async () => {
          const result = await sendBulkQuoteAction({
            company: text('company'),
            name: text('name'),
            email: text('email'),
            phone: text('phone'),
            card_count: text('card_count'),
            card_type: text('card_type'),
            delivery_city: text('delivery_city'),
            delivery_pin: text('delivery_pin'),
            needed_by: text('needed_by'),
            message: text('message'),
            website: text('website'),
          });
          if (result.ok) {
            formRef.current?.reset();
            setMessage({ tone: 'success', text: 'Thank you. Your request has reached us, and we will reply by email or phone with your quote.' });
          } else {
            // Keep what was typed, so only the mistake needs fixing.
            setMessage({ tone: 'error', text: result.error });
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company or organisation">
          <TextInput name="company" autoComplete="organization" required minLength={2} maxLength={120} />
        </Field>
        <Field label="Your name">
          <TextInput name="name" autoComplete="name" required minLength={2} maxLength={80} />
        </Field>
        <Field label="Email">
          <TextInput type="email" name="email" autoComplete="email" maxLength={254} placeholder="you@company.com" />
        </Field>
        <Field label="Phone or WhatsApp">
          <TextInput type="tel" name="phone" autoComplete="tel" maxLength={20} placeholder="+91 98765 43210" />
        </Field>
      </div>
      <p className="-mt-2 text-[11px] text-zinc-500">Give an email address or a phone number, or both, so we can reply.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Number of cards">
          <TextInput type="number" name="card_count" inputMode="numeric" required min={1} max={100000} step={1} placeholder="25" />
        </Field>
        <Field label="Card type">
          <select name="card_type" defaultValue="" required className={inputClass}>
            <option value="" disabled>
              Choose one
            </option>
            {BULK_CARD_TYPES.map((type) => (
              <option key={type} value={type}>
                {BULK_CARD_TYPE_LABEL[type]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Delivery city">
          <TextInput name="delivery_city" autoComplete="address-level2" required minLength={2} maxLength={80} />
        </Field>
        <Field label="PIN code">
          <TextInput name="delivery_pin" inputMode="numeric" autoComplete="postal-code" required maxLength={7} placeholder="600042" />
        </Field>
        <Field label="Needed by (optional)">
          <TextInput type="date" name="needed_by" min={today} />
        </Field>
      </div>
      <Field label="Anything else? (optional)">
        <TextArea
          name="message"
          maxLength={2000}
          rows={4}
          placeholder="For example: design ideas, or several addresses to deliver to."
        />
      </Field>
      {/* Bots fill this in; people never see it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <PrimaryButton type="submit" pending={pending}>
        <Send className="h-4 w-4" />
        Send quote request
      </PrimaryButton>
    </form>
  );
}
