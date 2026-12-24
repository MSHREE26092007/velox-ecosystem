import { AuthShell } from '@/components/ui/AuthShell';
import { ResetPasswordForm } from '@/components/auth/AuthForms';
import { requireUser } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Choose a new password | Velox Connect' };

export default async function ResetPasswordPage() {
  await requireUser('/reset-password');
  return (
    <AuthShell title="Choose a new password" back="/login">
      <ResetPasswordForm />
    </AuthShell>
  );
}
