import { CardEncoder } from '@/components/admin/CardEncoder';
import { listEncoderCards } from '@/lib/platform/encoder';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getIsPlatformAdmin, getMyTenant, requireUser } from '@/lib/platform/session';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NFC Card Encoder | Velox Connect' };

export default async function AdminEncodePage() {
  // Without a configured platform the encoder still validates slugs and exports QR codes.
  if (!getControlPlaneEnv()) return <CardEncoder initialCards={[]} isAdmin={false} offline />;

  const user = await requireUser('/admin/encode');
  const isAdmin = await getIsPlatformAdmin();
  if (!isAdmin) {
    const tenant = await getMyTenant();
    if (!tenant || tenant.provisioning_state !== 'active') redirect('/onboarding');
  }
  const cards = await listEncoderCards(user.id, isAdmin);
  return <CardEncoder initialCards={cards} isAdmin={isAdmin} offline={false} />;
}
