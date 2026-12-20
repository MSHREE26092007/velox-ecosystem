import { PosTerminal } from '@/components/pos/PosTerminal';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requireActiveTenant } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Velox Pay POS | Velox Connect' };

export default async function VeloxPayPosPage() {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  const { tenant } = await requireActiveTenant('/pos');
  return <PosTerminal merchantName={tenant.business_name || tenant.full_name} />;
}
