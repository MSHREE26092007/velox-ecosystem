'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { connectAlertEmailAction, removeAlertEmailAction, switchAlertsAction } from '@/app/owner/alerts/actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';
import type { ActionResult } from '@/types/platform';

type Message = { tone: 'success' | 'error'; text: string } | null;

const secondary =
  'inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50';

export function EmailAlertsForm({ defaultFrom, defaultTo, connected }: { defaultFrom: string; defaultTo: string; connected: boolean }) {
  const router = useRouter();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        startTransition(async () => {
          const result = await connectAlertEmailAction({ from, to, password });
          if (!result.ok) {
            setMessage({ tone: 'error', text: result.error });
            return;
          }
          setPassword('');
          setMessage({ tone: 'success', text: `Email alerts are on. A test email is on its way to ${to.trim()}. If you don’t see it, look in Spam.` });
          router.refresh();
        });
      }}
    >
      <Field label="Gmail address that sends the alerts" hint="Use the Gmail account you made the app password in.">
        <TextInput type="email" name="alert-from" value={from} onChange={(event) => setFrom(event.target.value)} autoComplete="off" required />
      </Field>
      <Field label="Send the alerts to">
        <TextInput type="email" name="alert-to" value={to} onChange={(event) => setTo(event.target.value)} autoComplete="off" required />
      </Field>
      <Field label="Gmail app password" hint="16 letters. Saved encrypted, and never shown again.">
        <TextInput
          type="password"
          name="alert-app-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </Field>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        {connected ? 'Save new password and send a test' : 'Turn on and send a test email'}
      </PrimaryButton>
    </form>
  );
}

export function EmailAlertsSwitch({ on }: { on: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState<Message>(null);
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<ActionResult>) => {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setMessage({ tone: 'error', text: result.error });
      router.refresh();
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} className={secondary} onClick={() => run(() => switchAlertsAction(!on))}>
          {on ? 'Pause alerts' : 'Turn alerts back on'}
        </button>
        <button
          type="button"
          disabled={pending}
          className={secondary}
          onClick={() => {
            if (window.confirm('Remove the saved Gmail address and app password? Alerts stop until you add them again.')) run(removeAlertEmailAction);
          }}
        >
          Remove Gmail
        </button>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  );
}
