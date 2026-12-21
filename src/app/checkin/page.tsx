import { CheckInDesk } from '@/components/checkin/CheckInDesk';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { countEntriesToday, loadEntryLogs, loadEntryPasses } from '@/lib/platform/entry';
import { requireActiveTenant } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Entry check-in | Velox Connect' };

export default async function CheckInPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { tenant } = await requireActiveTenant('/checkin');
  const db = getTenantDb(tenant);
  const [passes, entries, todayCount] = await Promise.all([loadEntryPasses(db), loadEntryLogs(db), countEntriesToday(db)]);
  return (
    <CheckInDesk
      placeName={tenant.business_name || tenant.full_name}
      initialPasses={passes}
      initialEntries={entries}
      initialTodayCount={todayCount}
    />
  );
}
