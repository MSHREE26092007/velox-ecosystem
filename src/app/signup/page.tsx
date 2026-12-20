import { redirect } from 'next/navigation';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { GoogleSignInButton, SignupForm } from '@/components/auth/AuthForms';
import { enabledSignInProviders } from '@/lib/platform/auth-providers';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Create your Velox account' };

export default async function SignupPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  if (await getSessionUser()) redirect('/onboarding');
  const providers = await enabledSignInProviders();

  return (
    <AuthShell
      title="Create your Velox account"
      subtitle="Every Velox Connect member gets a private database for their card, catalog, leads and wallet."
    >
      {providers.google ? <GoogleSignInButton next="/onboarding" /> : null}
      <SignupForm />
    </AuthShell>
  );
}
