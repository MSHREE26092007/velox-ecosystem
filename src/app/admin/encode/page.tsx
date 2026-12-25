import { CardEncoder } from '@/components/admin/CardEncoder';
import { listEncoderCards, toEncoderCard } from '@/lib/platform/encoder';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { getMyTenant, requireUser, showAdminTools } from '@/lib/platform/session';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NFC Card Encoder | Velox Connect' };

export default async function AdminEncodePage() {
  // Without a configured platform the encoder still validates slugs and exports QR codes.
  if (!getControlPlaneEnv()) return <CardEncoder initialCards={[]} isAdmin={false} offline ownCardId={null} />;

  const user = await requireUser('/admin/encode');
  const [isAdmin, tenant] = await Promise.all([showAdminTools(), getMyTenant()]);
  const ownActive = tenant && tenant.provisioning_state === 'active' ? tenant : null;
  if (!isAdmin && !ownActive) redirect('/onboarding');
  const cards = isAdmin ? await listEncoderCards(user.id, true) : ownActive ? [toEncoderCard(ownActive)] : [];
  // Only the user's own card is chosen at first: an owner writes someone else's card by choosing it on purpose.
  return <CardEncoder initialCards={cards} isAdmin={isAdmin} offline={false} ownCardId={ownActive?.id ?? null} />;
}
