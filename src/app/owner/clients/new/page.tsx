import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { OnboardingForm } from '@/components/onboarding/OnboardingForm';
import { AuthShell } from '@/components/ui/AuthShell';
import { buyerForSetup } from '@/lib/platform/card-clients';
import { getTenantForOwner } from '@/lib/platform/control-plane';
import { requireCardOwner } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Create buyer profile | Velox owner console', robots: { index: false } };

export default async function CreateBuyerProfilePage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  await requireCardOwner('/owner/clients');
  const { order } = await searchParams;
  if (!order || !z.string().uuid().safeParse(order).success) notFound();
  const buyer = await buyerForSetup(order);
  if (!buyer) notFound();
  const existing = await getTenantForOwner(buyer.id);
  if (existing) redirect(`/owner/clients/${existing.id}`);
  return (
    <AuthShell title={`Create profile for ${buyer.orderNumber}`} back="/owner/clients"
      subtitle="Confirm the public details with the buyer first. Their account email and the details below will appear on their public page.">
      <OnboardingForm defaultName={buyer.name} purchase={{ order, email: buyer.email }} />
    </AuthShell>
  );
}
