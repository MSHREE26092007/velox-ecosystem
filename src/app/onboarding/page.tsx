import Link from 'next/link';
import { redirect } from 'next/navigation';
import { signOutAction } from '@/app/auth/actions';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { OnboardingForm } from '@/components/onboarding/OnboardingForm';
import { WorkspaceSetup } from '@/components/onboarding/WorkspaceSetup';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { toProvisioningStatus } from '@/lib/platform/provisioning';
import { getIsPlatformAdmin, getMyTenant, requireUser } from '@/lib/platform/session';
import { isCustomerOwned, isSharedTenant } from '@/lib/platform/tenant-db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up your workspace | Velox Connect' };

export default async function OnboardingPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const user = await requireUser('/onboarding');
  const tenant = await getMyTenant();
  if (tenant?.provisioning_state === 'active') redirect('/dashboard');

  if (!tenant) {
    const metadataName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
    // The owner can run the console without a card of their own (which would use a member database).
    const isOwner = await getIsPlatformAdmin();
    return (
      <AuthShell
        title="Set up your Velox workspace"
        subtitle="We set up a private workspace just for you. Your contacts, catalog, leads and wallet stay separate from every other member."
        footer={
          isOwner ? (
            <Link href="/owner" className="font-semibold text-emerald-400 hover:text-emerald-300">
              Go to the owner console
            </Link>
          ) : undefined
        }
      >
        <OnboardingForm defaultName={metadataName} />
      </AuthShell>
    );
  }

  if (tenant.provisioning_state === 'suspended') {
    return (
      <AuthShell
        title="Your Velox card is paused"
        subtitle="The Velox team has paused this workspace, so your card page is not showing right now. Your contacts, leads, catalog and wallets are kept safe in your workspace."
      >
        <p className="text-sm text-zinc-300">Contact the Velox team to reactivate your card.</p>
        <form action={signOutAction} className="mt-5">
          <button
            type="submit"
            className="w-full rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-zinc-500 hover:text-white"
          >
            Sign out
          </button>
        </form>
      </AuthShell>
    );
  }

  const subtitle = isSharedTenant(tenant)
    ? 'Your private workspace is being prepared. This takes a few seconds.'
    : isCustomerOwned(tenant)
      ? 'Your card data will live in a database in your own Supabase account. The Velox team sets it up and switches your card on.'
      : 'Your own Supabase database is being created and secured. This usually takes one to three minutes.';

  return (
    <AuthShell title="Creating your private workspace" subtitle={subtitle}>
      <WorkspaceSetup initial={toProvisioningStatus(tenant)} />
    </AuthShell>
  );
}
