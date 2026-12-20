'use client';

import Link from 'next/link';
import { useState, useTransition, type FormEvent } from 'react';
import { MailCheck } from 'lucide-react';
import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
} from '@/app/auth/actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';

function readForm(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        const form = readForm(event);
        setError(null);
        startTransition(async () => {
          const result = await signInAction({
            email: String(form.get('email') ?? ''),
            password: String(form.get('password') ?? ''),
            next,
          });
          if (result && !result.ok) setError(result.error);
        });
      }}
    >
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      <Field label="Email">
        <TextInput name="email" type="email" autoComplete="email" required placeholder="you@company.com" />
      </Field>
      <Field label="Password">
        <TextInput name="password" type="password" autoComplete="current-password" required placeholder="Your password" />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        Sign in
      </PrimaryButton>
      <div className="flex items-center justify-between text-xs">
        <Link href="/forgot-password" className="text-zinc-400 hover:text-white">
          Forgot password?
        </Link>
        <Link href="/signup" className="font-semibold text-emerald-400 hover:text-emerald-300">
          Create an account
        </Link>
      </div>
    </form>
  );
}

export function SignupForm() {
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (sentTo) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
          <MailCheck className="h-6 w-6" />
        </div>
        <p className="text-sm text-zinc-300">
          We sent a confirmation link to <span className="font-semibold text-white">{sentTo}</span>. Open it on this
          device to set up your Velox workspace.
        </p>
        <Link href="/login" className="inline-block text-xs font-semibold text-emerald-400 hover:text-emerald-300">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        const form = readForm(event);
        const email = String(form.get('email') ?? '');
        setError(null);
        startTransition(async () => {
          const result = await signUpAction({
            fullName: String(form.get('full_name') ?? ''),
            email,
            password: String(form.get('password') ?? ''),
          });
          if (!result) return;
          if (!result.ok) setError(result.error);
          else if (result.data.needsConfirmation) setSentTo(email.trim());
        });
      }}
    >
      <Field label="Full name">
        <TextInput name="full_name" autoComplete="name" required placeholder="Ananya Sharma" />
      </Field>
      <Field label="Work email">
        <TextInput name="email" type="email" autoComplete="email" required placeholder="you@company.com" />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <TextInput name="password" type="password" autoComplete="new-password" required minLength={8} placeholder="Choose a password" />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        Create account
      </PrimaryButton>
      <p className="text-center text-xs text-zinc-500">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-emerald-400 hover:text-emerald-300">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  if (sent) {
    return (
      <Notice tone="success">
        If that email has a Velox account, a reset link is on its way. Open it on this device.
      </Notice>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        const form = readForm(event);
        setError(null);
        startTransition(async () => {
          const result = await requestPasswordResetAction({ email: String(form.get('email') ?? '') });
          if (result.ok) setSent(true);
          else setError(result.error);
        });
      }}
    >
      <Field label="Email">
        <TextInput name="email" type="email" autoComplete="email" required placeholder="you@company.com" />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        Send reset link
      </PrimaryButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        const form = readForm(event);
        const password = String(form.get('password') ?? '');
        if (password !== String(form.get('confirm') ?? '')) {
          setError('The two passwords do not match.');
          return;
        }
        setError(null);
        startTransition(async () => {
          const result = await updatePasswordAction({ password });
          if (result && !result.ok) setError(result.error);
        });
      }}
    >
      <Field label="New password" hint="At least 8 characters.">
        <TextInput name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Field label="Repeat new password">
        <TextInput name="confirm" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        Save new password
      </PrimaryButton>
    </form>
  );
}
