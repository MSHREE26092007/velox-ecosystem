import Link from 'next/link';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { ForgotPasswordForm } from '@/components/auth/AuthForms';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reset your password | Velox Connect' };

export default function ForgotPasswordPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  return (
    <AuthShell
      back="/login"
      title="Reset your password"
      subtitle="Enter your account email and we will send you a link to choose a new password."
      footer={
        <Link href="/login" className="hover:text-white">
          Back to sign in
        </Link>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
