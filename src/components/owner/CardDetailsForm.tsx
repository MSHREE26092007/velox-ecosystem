'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ownerSaveCardDetailsAction } from '@/app/owner/database-actions';
import { Field, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';

const CARD_MODELS = ['NTAG216 PVC card', 'NTAG215 PVC card', 'NTAG213 PVC card', 'Metal NFC card', 'NFC sticker', 'NFC key tag'];

/** The owner's private record of a member's card: which card, when it was given, and a note. */
export function CardDetailsForm({
  tenantId,
  initial,
}: {
  tenantId: string;
  initial: { card_model: string | null; card_given_on: string | null; owner_note: string | null };
}) {
  const router = useRouter();
  const [values, setValues] = useState({
    card_model: initial.card_model ?? '',
    card_given_on: initial.card_given_on ?? '',
    owner_note: initial.owner_note ?? '',
  });
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          try {
            const result = await ownerSaveCardDetailsAction(tenantId, values);
            setMessage(result.ok ? { tone: 'success', text: 'Card details saved.' } : { tone: 'error', text: result.error });
            if (result.ok) router.refresh();
          } catch {
            setMessage({ tone: 'error', text: 'Could not reach the server.' });
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Card model" hint="Pick one or type your own.">
          <TextInput name="card_model" list="velox-card-models" maxLength={80} value={values.card_model} onChange={set('card_model')} placeholder="NTAG216 PVC card" />
          <datalist id="velox-card-models">
            {CARD_MODELS.map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </Field>
        <Field label="Card given on">
          <TextInput name="card_given_on" type="date" min="2020-01-01" max="2100-12-31" value={values.card_given_on} onChange={set('card_given_on')} />
        </Field>
      </div>
      <Field label="Private note" hint="Only you see this. For example the order number, or where the card was delivered.">
        <TextArea name="owner_note" maxLength={500} value={values.owner_note} onChange={set('owner_note')} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <PrimaryButton type="submit" pending={pending}>
          Save card details
        </PrimaryButton>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </form>
  );
}
