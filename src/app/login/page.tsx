import Link from 'next/link';
import { redirect } from 'next/navigation';
import { isPolicyPublished } from '@/lib/site/policies';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { GoogleSignInButton, LoginForm, type FormNotice } from '@/components/auth/AuthForms';
import { enabledSignInProviders } from '@/lib/platform/auth-providers';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in | Velox Connect' };

const NOTICES: Record<string, FormNotice> = {
  confirmed: { tone: 'success', text: 'Your email is confirmed. Sign in to continue.' },
  'link-expired': {
    tone: 'error',
    text: 'That link has expired or was opened on another device. Sign in, or request a new link.',
  },
  'signin-failed': { tone: 'error', text: 'Sign-in was cancelled or did not finish. Please try again.' },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; notice?: string }>;
}) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { next, notice } = await searchParams;
  const safeNext = next?.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/dashboard';
  if (await getSessionUser()) redirect(safeNext);
  const providers = await enabledSignInProviders();

  return (
    <AuthShell
      title="Welcome back"
      subtitle={safeNext.split('?')[0] === '/owner/shop'
        ? 'Sign in with your Velox owner account to manage shop payments and delivery.'
        : safeNext === '/request'
          ? 'Sign in to request your Velox card.'
          : 'Sign in to manage your card, leads, catalog and wallet.'}
      footer={
        isPolicyPublished('privacy') ? (
          <Link href="/privacy" className="font-semibold text-zinc-300 underline-offset-2 hover:text-white hover:underline">
            Privacy Policy
          </Link>
        ) : undefined
      }
    >
      {providers.google ? <GoogleSignInButton next={safeNext} /> : null}
      <LoginForm next={safeNext} notice={notice ? NOTICES[notice] : undefined} />
    </AuthShell>
  );
}
