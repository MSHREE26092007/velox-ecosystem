'use client';

import { useRef, useState, useTransition } from 'react';
import { Send } from 'lucide-react';
import { sendSupportMessageAction } from '@/app/contact/actions';
import { Field, inputClass, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import { SUPPORT_TOPIC_LABEL, SUPPORT_TOPICS, type SupportTopic } from '@/lib/validators/support';

type Message = { tone: 'success' | 'error'; text: string } | null;

/** The "Send us a message" form on the Contact us page. Messages go to the owner console. */
export function ContactForm() {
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
            topic: text('topic') as SupportTopic,
            name: text('name'),
            email: text('email'),
            phone: text('phone'),
            order_number: text('order_number'),
            message: text('message'),
            website: text('website'),
          });
          if (result.ok) {
            formRef.current?.reset();
            setMessage({ tone: 'success', text: 'Thank you. Your message has reached us, and we will reply by email or phone.' });
          } else {
            setMessage({ tone: 'error', text: result.error });
          }
        });
      }}
    >
      <Field label="What is it about?">
        <select name="topic" defaultValue="" required className={inputClass}>
          <option value="" disabled>
            Choose one
          </option>
          {SUPPORT_TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {SUPPORT_TOPIC_LABEL[topic]}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name">
          <TextInput name="name" autoComplete="name" required minLength={2} maxLength={80} />
        </Field>
        <Field label="Order number, if any">
          <TextInput name="order_number" maxLength={16} placeholder="VC-1001" />
        </Field>
        <Field label="Email">
          <TextInput type="email" name="email" autoComplete="email" maxLength={254} placeholder="you@company.com" />
        </Field>
        <Field label="Phone or WhatsApp">
          <TextInput type="tel" name="phone" autoComplete="tel" maxLength={20} placeholder="+91 98765 43210" />
        </Field>
      </div>
      <p className="-mt-2 text-[11px] text-zinc-500">Give an email address or a phone number, or both, so we can reply.</p>
      <Field label="Your message">
        <TextArea name="message" required minLength={10} maxLength={2000} rows={5} />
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
        Send message
      </PrimaryButton>
    </form>
  );
}
