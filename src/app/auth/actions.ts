'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createOptionalClient } from '@/lib/supabase/server';
import { runAction } from '@/lib/platform/action-result';
import { ActionError } from '@/lib/platform/session';
import { emailSchema, passwordSchema } from '@/lib/validators/velox';
import type { ActionResult } from '@/types/platform';

/** Only same-site paths, so a crafted link cannot bounce people to another site after login. */
function safeNextPath(next: unknown, fallback: string): string {
  if (typeof next !== 'string') return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}

/** Turns Supabase Auth's sign-up errors into messages a new member can act on. */
function signUpErrorMessage(message: string): string {
  if (/rate limit/i.test(message)) return 'Too many sign-ups right now. Please try again shortly.';
  // Supabase's built-in email sender only mails the organization's team until a custom sender is set up.
  if (/not authori[sz]ed|error sending/i.test(message)) {
    return 'We could not send a confirmation email to this address yet. Please contact the Velox team to set up your account.';
  }
  if (/already (been )?registered|already exists/i.test(message)) {
    return 'An account with this email already exists. Sign in instead.';
  }
  if (/email/i.test(message) && /invalid/i.test(message)) {
    return 'Enter an email address you can receive mail at.';
  }
  return message;
}

async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const requestHeaders = await headers();
  const origin = requestHeaders.get('origin');
  if (origin) return origin;
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host') ?? 'localhost:3000';
  const protocol = requestHeaders.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${protocol}://${host}`;
}

async function authClient() {
  const supabase = await createOptionalClient();
  if (!supabase) throw new ActionError('Accounts are not available until the platform is configured.');
  return supabase;
}

export async function signInAction(input: { email: string; password: string; next?: string }): Promise<ActionResult<string>> {
  const result = await runAction('signIn', async () => {
    const email = emailSchema.parse(input.email);
    const password = z.string().min(1, 'Enter your password.').parse(input.password);
    const supabase = await authClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (/not confirmed/i.test(error.message)) {
        throw new ActionError('Please confirm your email first. The link is in your inbox.');
      }
      if (/rate limit/i.test(error.message)) {
        throw new ActionError('Too many attempts. Please wait a minute and try again.');
      }
      throw new ActionError('Email or password is incorrect.');
    }
    return safeNextPath(input.next, '/dashboard');
  });
  if (result.ok) redirect(result.data);
  return result;
}

/** The sign-in form, sent with or without JavaScript. A failed try gives the email back, never the password. */
export async function signInFormAction(
  _previous: { error: string; email: string } | null,
  form: FormData
): Promise<{ error: string; email: string } | null> {
  const email = String(form.get('email') ?? '');
  const result = await signInAction({ email, password: String(form.get('password') ?? ''), next: String(form.get('next') ?? '') });
  return result.ok ? null : { error: result.error, email };
}

export async function signUpAction(input: {
  email: string;
  password: string;
  fullName: string;
  next?: string;
}): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const next = safeNextPath(input.next, '/onboarding');
  const result = await runAction('signUp', async () => {
    const fullName = z.string().trim().min(2, 'Enter your full name.').max(120).parse(input.fullName);
    const email = emailSchema.parse(input.email);
    const password = passwordSchema.parse(input.password);
    const supabase = await authClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
        data: { full_name: fullName },
      },
    });
    if (error) throw new ActionError(signUpErrorMessage(error.message));
    return { needsConfirmation: !data.session };
  });
  if (result.ok && !result.data.needsConfirmation) redirect(next);
  return result;
}

/** Starts "Continue with Google": Supabase sends the person to Google and back to /auth/callback. */
export async function signInWithGoogleAction(input: { next?: string }): Promise<ActionResult<string>> {
  const result = await runAction('signInWithGoogle', async () => {
    const next = safeNextPath(input.next, '/dashboard');
    const supabase = await authClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error || !data.url) {
      throw new ActionError('Google sign-in is not available right now. Please use your email instead.');
    }
    return data.url;
  });
  if (result.ok) redirect(result.data);
  return result;
}

export async function requestPasswordResetAction(input: { email: string }): Promise<ActionResult> {
  return runAction('requestPasswordReset', async () => {
    const email = emailSchema.parse(input.email);
    const supabase = await authClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
    });
    // Do not reveal which addresses have accounts, even when the mail provider rejects delivery.
    if (error) {
      if (error.status === 429 || /rate limit/i.test(error.message)) {
        throw new ActionError('Too many requests. Please wait a minute and try again.');
      }
      console.error('[velox] password recovery request failed', { status: error.status, code: error.code });
    }
    return undefined;
  });
}

export async function updatePasswordAction(input: { password: string }): Promise<ActionResult> {
  const result = await runAction('updatePassword', async () => {
    const password = passwordSchema.parse(input.password);
    const supabase = await authClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new ActionError('Your reset link has expired. Request a new one.');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new ActionError(error.message);
    return undefined;
  });
  if (result.ok) redirect('/dashboard');
  return result;
}

export async function signOutAction(): Promise<void> {
  const supabase = await createOptionalClient();
  if (supabase) await supabase.auth.signOut();
  redirect('/login');
}
