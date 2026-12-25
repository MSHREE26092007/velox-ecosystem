import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { GoogleSignInButton, SignupForm } from '@/components/auth/AuthForms';
import { enabledSignInProviders } from '@/lib/platform/auth-providers';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';
import { isPolicyPublished } from '@/lib/site/policies';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Create your Velox account' };

function safeNext(next: string | undefined): string | undefined {
  return next?.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : undefined;
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const next = safeNext((await searchParams).next);
  if (await getSessionUser()) redirect(next ?? '/onboarding');
  const providers = await enabledSignInProviders();

  return (
    <AuthShell
      title="Create your Velox account"
      subtitle="Submit your details for your Velox NFC business card. Our founder reviews, approves, and encodes every card before delivery."
      footer={
        isPolicyPublished('privacy') ? (
          <>
            See how we handle your data in our{' '}
            <Link href="/privacy" className="font-semibold text-zinc-300 underline-offset-2 hover:text-white hover:underline">
              Privacy Policy
            </Link>
            .
          </>
        ) : undefined
      }
    >
      {providers.google ? <GoogleSignInButton next={next ?? '/onboarding'} /> : null}
      <SignupForm next={next} />
    </AuthShell>
  );
}
