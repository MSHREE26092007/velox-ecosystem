import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, Clock, MailCheck } from 'lucide-react';
import { signOutAction } from '@/app/auth/actions';
import { AuthShell, PlatformSetupNotice } from '@/components/ui/AuthShell';
import { OnboardingForm, type OnboardingInitialValues } from '@/components/onboarding/OnboardingForm';
import { WorkspaceSetup } from '@/components/onboarding/WorkspaceSetup';
import { getControlPlaneEnv, getTenantDatabaseMode, missingPlatformSettings } from '@/lib/platform/env';
import { toProvisioningStatus } from '@/lib/platform/provisioning';
import { getMyTenant, requireUser, showAdminTools } from '@/lib/platform/session';
import { getTenantDb, isCustomerOwned, isSharedTenant } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Submit your card details | Velox Connect' };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ sent?: string; photo?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const user = await requireUser('/onboarding');
  const tenant = await getMyTenant();
  if (tenant?.provisioning_state === 'active') redirect('/dashboard');

  if (!tenant) {
    const metadataName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '';
    const isOwner = await showAdminTools();
    return (
      <AuthShell
        wide
        title={isOwner ? 'Set up your founder card' : 'Submit your card details'}
        subtitle={
          isOwner
            ? 'Your founder account activates immediately so you can manage clients and write NFC cards.'
            : 'Add your photo and the details you want on your Velox NFC card. Your submission goes straight to the Velox Connect founder for approval before your card is programmed.'
        }
        footer={
          isOwner ? (
            <Link href="/owner" className="font-semibold text-emerald-400 hover:text-emerald-300">
              Go to the owner console
            </Link>
          ) : undefined
        }
      >
        <OnboardingForm defaultName={metadataName} mode={isOwner ? 'founder' : 'submit'} withPhoto={!isOwner && getTenantDatabaseMode() === 'shared'} />
      </AuthShell>
    );
  }

  if (tenant.provisioning_state === 'suspended') {
    return (
      <AuthShell
        title="Your Velox card is paused"
        subtitle="The Velox Connect team has paused this card, so it is not active right now."
      >
        <p className="text-sm text-zinc-300">Contact Velox Connect to reactivate your card or update your submission.</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href="/contact"
            className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-center text-sm font-bold text-zinc-950 hover:bg-emerald-400"
          >
            Contact Velox Connect
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-zinc-500 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>
      </AuthShell>
    );
  }

  if (tenant.provisioning_state === 'waiting_for_owner') {
    const isOwner = await showAdminTools();
    const { sent, photo } = await searchParams;
    let initialValues: OnboardingInitialValues = {
      full_name: tenant.full_name,
      business_name: tenant.business_name ?? '',
      job_title: tenant.job_title ?? '',
      phone: tenant.phone ?? '',
      slug: tenant.slug,
    };
    if (isSharedTenant(tenant)) {
      const profile = await loadProfile(getTenantDb(tenant), tenant.owner_user_id).catch(() => null);
      if (profile) {
        initialValues = {
          full_name: profile.full_name,
          business_name: profile.business_name ?? '',
          job_title: profile.job_title ?? '',
          phone: profile.phone ?? '',
          whatsapp_number: profile.whatsapp_number ?? '',
          email: profile.email ?? '',
          bio: profile.bio ?? '',
          website_url: profile.website_url ?? '',
          linkedin_handle: profile.linkedin_handle ?? '',
          instagram_handle: profile.instagram_handle ?? '',
          location: profile.location ?? '',
          industry: profile.industry ?? '',
          upi_id: profile.upi_id ?? '',
          catalog_pdf_url: profile.catalog_pdf_url ?? '',
          links: profile.links,
          avatar_url: profile.avatar_url,
          slug: tenant.slug,
        };
      }
    }
    return (
      <AuthShell
        wide
        title="Details sent for approval"
        subtitle={
          isCustomerOwned(tenant)
            ? 'Your details are synced to Velox Connect. We will connect your database, approve your profile and write your NFC card.'
            : 'Your details are synced to the Velox Connect founder. Once approved, your profile goes live and your physical NFC card is programmed and handed over.'
        }
        footer={
          isOwner ? (
            <Link href="/owner/clients?view=pending" className="font-semibold text-emerald-400 hover:text-emerald-300">
              Review pending submissions
            </Link>
          ) : (
            <Link href="/shop" className="font-semibold text-emerald-400 hover:text-emerald-300">
              Visit the card shop
            </Link>
          )
        }
      >
        <div className="space-y-5">
          {sent === 'email' ? (
            <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs leading-relaxed text-emerald-100">
              <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <p>
                <strong className="text-white">A confirmation email is on its way</strong> to <span className="break-words">{user.email}</span>. If you don’t see it, look in Spam.
              </p>
            </div>
          ) : null}
          {photo === 'failed' ? (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-xs leading-relaxed text-red-100">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
              <p>
                <strong className="text-white">Your details arrived, but the photo did not.</strong> Add it again below and press “Update submitted details”.
              </p>
            </div>
          ) : null}
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <p className="font-bold text-amber-200">Status: Awaiting founder approval</p>
              <p className="mt-1">
                Requested card address: <code className="font-mono text-white">/c/{tenant.slug}</code>. You can update your submitted details below before approval.
              </p>
            </div>
          </div>

          <OnboardingForm defaultName={tenant.full_name} mode="pending" withPhoto={isSharedTenant(tenant)} initialValues={initialValues} />

          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-200 hover:border-zinc-500 hover:text-white"
            >
              Sign out
            </button>
          </form>
        </div>
      </AuthShell>
    );
  }

  const subtitle = isSharedTenant(tenant)
    ? 'Your workspace is being activated. This takes a few seconds.'
    : isCustomerOwned(tenant)
      ? 'Your card data will live in a database in your own Supabase account. The Velox team sets it up and switches your card on.'
      : 'Your private database is being created and secured. This usually takes one to three minutes.';

  return (
    <AuthShell title="Activating your card" subtitle={subtitle}>
      <WorkspaceSetup initial={toProvisioningStatus(tenant)} />
    </AuthShell>
  );
}
