'use client';

import Link from 'next/link';
import { useActionState, useState, useTransition, type FormEvent } from 'react';
import { MailCheck } from 'lucide-react';
import {
  requestPasswordResetAction,
  signInFormAction,
  signInWithGoogleAction,
  signUpAction,
  updatePasswordAction,
} from '@/app/auth/actions';
import { Field, Notice, PrimaryButton, TextInput } from '@/components/ui/form';

function readForm(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

export interface FormNotice {
  tone: 'success' | 'error';
  text: string;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** "Continue with Google": shown only when Google sign-in is switched on in Supabase. */
export function GoogleSignInButton({ next, showDivider = true }: { next: string; showDivider?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="mb-5 space-y-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await signInWithGoogleAction({ next });
            if (result && !result.ok) setError(result.error);
          });
        }}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 disabled:cursor-wait disabled:opacity-70"
      >
        <GoogleMark />
        {pending ? 'Opening Google…' : 'Continue with Google'}
      </button>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {showDivider && (
        <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          <span className="h-px flex-1 bg-zinc-800" />
          or use your email
          <span className="h-px flex-1 bg-zinc-800" />
        </div>
      )}
    </div>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: FormNotice }) {
  const [failed, signIn, pending] = useActionState(signInFormAction, null);
  const [email, setEmail] = useState(failed?.email ?? '');
  return (
    <form className="space-y-4" action={signIn}>
      <input type="hidden" name="next" value={next ?? '/dashboard'} />
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
      <Field label="Email">
        <TextInput name="email" type="email" autoComplete="email" required placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label="Password">
        <TextInput name="password" type="password" autoComplete="current-password" required placeholder="Your password" />
      </Field>
      {failed ? <Notice tone="error">{failed.error}</Notice> : null}
      <PrimaryButton type="submit" pending={pending} className="w-full">
        Sign in
      </PrimaryButton>
      <div className="flex items-center justify-between text-xs">
        <Link href="/forgot-password" className="text-zinc-400 hover:text-white">
          Forgot password?
        </Link>
        <Link
          href={next && next !== '/dashboard' ? `/signup?next=${encodeURIComponent(next)}` : '/signup'}
          className="font-semibold text-emerald-400 hover:text-emerald-300"
        >
          Create an account
        </Link>
      </div>
    </form>
  );
}

export function SignupForm({ next }: { next?: string } = {}) {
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
            next,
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
        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
          className="font-semibold text-emerald-400 hover:text-emerald-300"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm({ google }: { google: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const [pending, startTransition] = useTransition();

  if (requested) {
    return (
      <div className="space-y-4">
        <Notice tone="info">
          Check your inbox and spam folder. If you receive a reset link, open it on this device.
          If it doesn’t arrive, {google ? 'sign in with Google using the same email or ' : ''}
          <Link href="/contact" className="font-semibold underline">contact us</Link>.
        </Notice>
        {google ? <GoogleSignInButton next="/dashboard" showDivider={false} /> : null}
      </div>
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
          if (result.ok) setRequested(true);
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
