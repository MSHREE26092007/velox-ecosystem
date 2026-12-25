'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ownerAssignCardAction } from '@/app/owner/card-actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';
import { formatCardCode, normalizeCardCode } from '@/lib/validators/velox';

export function AssignCardForm({ tenantId, name, slug }: { tenantId: string; name: string; slug: string }) {
  const router = useRouter();
  const [raw, setRaw] = useState('');
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const code = normalizeCardCode(raw);
  return (
    <form className="space-y-3" onSubmit={(event) => {
      event.preventDefault();
      if (!code || !window.confirm(`Assign card ${formatCardCode(code)} to ${name} at /c/${slug}?`)) return;
      setMessage(null);
      start(async () => {
        try {
          const result = await ownerAssignCardAction(tenantId, code);
          if (!result.ok) return setMessage({ tone: 'error', text: result.error });
          setMessage({ tone: 'success', text: `Card ${formatCardCode(code)} assigned. Test the link before handover.` });
          setRaw('');
          router.refresh();
        } catch {
          setMessage({ tone: 'error', text: 'Could not confirm the assignment. Refresh the page and check the card.' });
        }
      });
    }}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="Pre-written card code">
          <TextInput placeholder="ABCD-2345" value={raw} maxLength={12} disabled={pending} autoComplete="off"
            onChange={(event) => setRaw(event.target.value.toUpperCase())} />
        </Field>
        <PrimaryButton type="submit" pending={pending} disabled={!code}>Assign code</PrimaryButton>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </form>
  );
}
