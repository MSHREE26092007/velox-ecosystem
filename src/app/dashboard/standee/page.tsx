import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { StandeeGenerator } from '@/components/dashboard/StandeeGenerator';
import { requireActiveTenant } from '@/lib/platform/session';
import { evaluateDashboardUnlock } from '@/lib/platform/tap-gate';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadProfile } from '@/lib/platform/workspace';
import { buildQrCardUrl } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Print QR Standee | Velox Connect' };

export default async function StandeePage() {
  const { user, tenant } = await requireActiveTenant('/dashboard/standee');
  const unlock = await evaluateDashboardUnlock({ tenantId: tenant.id, userId: user.id });
  if (!unlock.unlocked) redirect('/dashboard');
  const db = getTenantDb(tenant);
  const profile = await loadProfile(db, tenant.owner_user_id).catch(() => null);
  const cardUrl = buildQrCardUrl(tenant.slug);

  return (
    <div className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100 print:bg-white print:p-0 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-5 print:max-w-none">
        <div className="print:hidden">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Customer Portal
          </Link>
        </div>

        <StandeeGenerator
          slug={tenant.slug}
          fullName={profile?.full_name ?? tenant.full_name}
          businessName={profile?.business_name ?? tenant.business_name ?? null}
          jobTitle={profile?.job_title ?? tenant.job_title ?? null}
          phone={profile?.phone ?? tenant.phone ?? null}
          websiteUrl={profile?.website_url ?? null}
          upiId={profile?.upi_id ?? null}
          cardUrl={cardUrl}
        />
      </div>
    </div>
  );
}
