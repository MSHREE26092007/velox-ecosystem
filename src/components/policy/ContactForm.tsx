'use client';

import { useRef, useState, useTransition } from 'react';
import { Send } from 'lucide-react';
import { sendSupportMessageAction } from '@/app/contact/actions';
import { Field, inputClass, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import { CONTACT_TOPICS, SUPPORT_TOPIC_LABEL, type ContactTopic } from '@/lib/validators/support';

type Message = { tone: 'success' | 'error'; text: string } | null;

// Both forms deliver to the existing owner support inbox.
export function ContactForm({ shopEnquiry = false, selection }: { shopEnquiry?: boolean; selection?: string }) {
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
          const result = await sendSupportMessageAction({
            topic: shopEnquiry ? 'order' : (text('topic') as ContactTopic),
            name: text('name'),
            email: text('email'),
            phone: text('phone'),
            order_number: text('order_number'),
            message: selection ? [selection, text('message').trim()].filter(Boolean).join('\n') : text('message'),
            shopEnquiry,
            website: text('website'),
          });
          if (result.ok) {
            formRef.current?.reset();
            setMessage({
              tone: 'success',
              text: selection ? 'Your enquiry reached Velox. We will reply by email or phone.' : shopEnquiry
                ? 'Your quote request reached Velox. We will reply by email or phone.'
                : 'Thank you. Your message has reached us, and we will reply by email or phone.',
            });
          } else {
            setMessage({ tone: 'error', text: result.error });
          }
        });
      }}
    >
      {!shopEnquiry ? (
        <Field label="What is it about?">
          <select name="topic" defaultValue="" required className={inputClass}>
            <option value="" disabled>
              Choose one
            </option>
            {CONTACT_TOPICS.map((topic) => (
              <option key={topic} value={topic}>
                {SUPPORT_TOPIC_LABEL[topic]}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <div className={shopEnquiry ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>
        <Field label="Your name">
          <TextInput name="name" autoComplete="name" required minLength={2} maxLength={80} />
        </Field>
        {!shopEnquiry ? (
          <Field label="Order number, if any">
            <TextInput name="order_number" maxLength={16} placeholder="VC-1001" />
          </Field>
        ) : null}
        <Field label="Email">
          <TextInput type="email" name="email" autoComplete="email" maxLength={254} placeholder="you@company.com" />
        </Field>
        <Field label="Phone or WhatsApp">
          <TextInput type="tel" name="phone" autoComplete="tel" maxLength={20} placeholder="+91 98765 43210" />
        </Field>
      </div>
      <p className="-mt-2 text-[11px] text-zinc-500">Give an email address or a phone number, or both, so we can reply.</p>
      <Field label={selection ? 'Additional details (optional)' : shopEnquiry ? 'What cards do you need?' : 'Your message'}>
        <TextArea
          name="message"
          required={!selection}
          minLength={selection ? undefined : 10}
          maxLength={selection ? 1000 : shopEnquiry ? 1950 : 2000}
          rows={shopEnquiry ? 3 : 5}
          placeholder={selection ? 'Tell us about your design or delivery city.' : shopEnquiry ? 'Tell us the quantity, design and delivery city.' : undefined}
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
        {selection ? 'Send enquiry' : shopEnquiry ? 'Request quote' : 'Send message'}
      </PrimaryButton>
    </form>
  );
}
