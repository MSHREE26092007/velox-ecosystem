'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ownerSaveSiteContactAction, ownerSetMessageStatusAction } from '@/app/owner/support-actions';
import { Field, Notice, PrimaryButton, SecondaryButton, TextArea, TextInput } from '@/components/ui/form';
import type { SiteContact } from '@/lib/platform/support-inbox';
import type { SupportMessageStatus } from '@/lib/validators/support';

type Message = { tone: 'success' | 'error'; text: string } | null;

export function MessageStatusButton({ messageId, status }: { messageId: string; status: SupportMessageStatus }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const next: SupportMessageStatus = status === 'new' ? 'done' : 'new';

  return (
    <div className="space-y-2">
      <SecondaryButton
        type="button"
        pending={pending}
        className="w-full"
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await ownerSetMessageStatusAction(messageId, next);
            if (result.ok) router.refresh();
            else setError(result.error);
          });
        }}
      >
        {next === 'done' ? 'Mark as done' : 'Move back to new'}
      </SecondaryButton>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}

export function SiteContactForm({ contact }: { contact: SiteContact }) {
  const router = useRouter();
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const text = (name: string) => String(form.get(name) ?? '');
        setMessage(null);
        startTransition(async () => {
          const result = await ownerSaveSiteContactAction({
            business_address: text('business_address'),
            support_email: text('support_email'),
            support_phone: text('support_phone'),
            support_hours: text('support_hours'),
            grievance_officer: text('grievance_officer'),
          });
          if (result.ok) {
            setMessage({ tone: 'success', text: 'Saved. The Contact us page shows these details now.' });
            router.refresh();
          } else {
            setMessage({ tone: 'error', text: result.error });
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Support email">
          <TextInput type="email" name="support_email" defaultValue={contact.support_email ?? ''} maxLength={254} placeholder="support@yourbusiness.in" />
        </Field>
        <Field label="Support phone or WhatsApp">
          <TextInput type="tel" name="support_phone" defaultValue={contact.support_phone ?? ''} maxLength={20} placeholder="+91 98765 43210" />
        </Field>
        <Field label="Support hours">
          <TextInput name="support_hours" defaultValue={contact.support_hours ?? ''} maxLength={80} placeholder="Mon–Sat, 10 am–6 pm IST" />
        </Field>
        <Field label="Person who handles complaints" hint="Shown as your Grievance Officer. It can be you.">
          <TextInput name="grievance_officer" defaultValue={contact.grievance_officer ?? ''} maxLength={80} placeholder="Full name" />
        </Field>
      </div>
      <Field label="Business address">
        <TextArea name="business_address" defaultValue={contact.business_address ?? ''} maxLength={300} rows={3} />
      </Field>
      <p className="text-[11px] text-zinc-500">Leave a box empty to hide that line. Everything here is public on the Contact us page.</p>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <PrimaryButton type="submit" pending={pending}>
        Save contact details
      </PrimaryButton>
    </form>
  );
}
