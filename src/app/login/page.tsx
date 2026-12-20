import { redirect } from 'next/navigation';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { LoginForm } from '@/components/auth/AuthForms';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { getSessionUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in | Velox Connect' };

const NOTICES: Record<string, string> = {
  confirmed: 'Your email is confirmed. Sign in to continue.',
  'link-expired': 'That link has expired or was opened on another device. Sign in, or request a new link.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; notice?: string }>;
}) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { next, notice } = await searchParams;
  if (await getSessionUser()) redirect(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to manage your card, leads, catalog and wallet.">
      <LoginForm next={next} notice={notice ? NOTICES[notice] : undefined} />
    </AuthShell>
  );
}
