'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { connectSupabaseAction } from '@/app/setup/actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';

export function ConnectSupabaseForm({
  connected,
  successText = 'Connected. New members now get their own private database automatically.',
}: {
  connected: boolean;
  successText?: string;
}) {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const result = await connectSupabaseAction({ token });
          if (!result.ok) {
            setMessage({ tone: 'error', text: result.error });
            return;
          }
          setToken('');
          setMessage({ tone: 'success', text: successText });
          router.refresh();
        });
      }}
    >
      <Field label="Supabase access token" hint="Saved encrypted. It is never shown again, here or anywhere else.">
        <TextInput
          type="password"
          name="supabase-access-token"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="sbp_…"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </Field>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        {connected ? 'Replace token' : 'Connect Supabase'}
      </PrimaryButton>
    </form>
  );
}
