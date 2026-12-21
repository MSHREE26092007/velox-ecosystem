'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { claimCardCode, PENDING_CARD_COOKIE, type ClaimResult } from '@/lib/platform/card-codes';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import { normalizeCardCode } from '@/lib/validators/velox';

async function rememberCode(code: string) {
  (await cookies()).set(PENDING_CARD_COOKIE, code, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && (process.env.NEXT_PUBLIC_SITE_URL ?? '').startsWith('https://'),
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
}

/** The buttons on /activate: link now, or remember the card and sign up / sign in / finish setup first. */
export async function activateCardAction(formData: FormData): Promise<void> {
  const code = normalizeCardCode(formData.get('code'));
  if (!code) redirect('/activate?error=code');
  const intent = String(formData.get('intent') ?? '');

  const user = await getSessionUser();
  if (!user) {
    await rememberCode(code);
    redirect(intent === 'login' ? '/login?next=%2Fdashboard' : '/signup');
  }
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    await rememberCode(code);
    redirect('/onboarding');
  }

  try {
    await enforceRateLimit(`card-claim:${user.id}`, 10, 10 * 60_000);
  } catch {
    redirect(`/activate?code=${code}&error=busy`);
  }
  let result: ClaimResult;
  try {
    result = await claimCardCode(code, tenant.id);
  } catch (error) {
    // Keep the remembered card so the dashboard can offer it again.
    console.error('[velox] card claim failed:', error instanceof Error ? error.message : error);
    redirect(`/activate?code=${code}&error=failed`);
  }
  (await cookies()).delete(PENDING_CARD_COOKIE);
  redirect(`/dashboard?card=${result}`);
}
