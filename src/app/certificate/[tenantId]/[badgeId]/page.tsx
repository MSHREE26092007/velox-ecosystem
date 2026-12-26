import Link from 'next/link';
import { Award } from 'lucide-react';
import { z } from 'zod';
import { PrintInvoiceButton } from '@/components/dashboard/PrintInvoiceButton';
import { QrCodePanel } from '@/components/ui/QrCodePanel';
import { getTenantById } from '@/lib/platform/control-plane';
import { computeBadgeProgress } from '@/lib/platform/experience';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Achievement Certificate | Velox Connect' };

export default async function CertificatePage({
  params,
}: {
  params: Promise<{ tenantId: string; badgeId: string }>;
}) {
  const { tenantId, badgeId } = await params;
  if (!z.string().uuid().safeParse(tenantId).success) {
    return <main className="flex min-h-screen items-center justify-center bg-black text-zinc-300">Invalid certificate.</main>;
  }
  const [tenant, info] = await Promise.all([getTenantById(tenantId), computeBadgeProgress(tenantId)]);
  const badge = info.badges.find((b) => b.id === badgeId);
  if (!tenant || !badge || !badge.unlocked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-6 text-center text-zinc-200">
        <div><h1 className="text-lg font-bold text-white">Certificate not yet unlocked</h1><Link href="/" className="mt-3 inline-block text-xs text-amber-300 underline">Back Home</Link></div>
      </main>
    );
  }
  const verifyUrl = `${VELOX_SITE_ORIGIN}/certificate/${tenant.id}/${badge.id}`;

  return (
    <main className="min-h-screen bg-black p-4 text-zinc-100 sm:p-10">
      <div className="mx-auto mb-4 flex max-w-3xl justify-between print:hidden">
        <Link href={`/passport/${tenant.slug}`} className="text-xs text-amber-300 underline">← Digital Passport</Link>
        <PrintInvoiceButton />
      </div>
      <article className="mx-auto max-w-3xl rounded-[2rem] border-4 border-amber-400 bg-gradient-to-br from-zinc-950 via-[#191206] to-black p-8 text-center shadow-2xl space-y-5 sm:p-12">
        <Award className="mx-auto h-12 w-12 text-amber-400" />
        <p className="text-xs font-bold uppercase tracking-[0.35em] text-amber-300">Velox Connect · Certificate of Achievement</p>
        <h1 className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 bg-clip-text text-4xl font-extrabold text-transparent">{badge.title}</h1>
        <p className="text-sm text-zinc-300">Awarded to</p>
        <p className="font-serif text-3xl font-bold text-white">{tenant.full_name}</p>
        {tenant.business_name ? <p className="text-sm text-amber-200">{tenant.business_name}</p> : null}
        <p className="mx-auto max-w-md text-xs text-zinc-400">{badge.description} · Tier: <span className="uppercase text-amber-300">{badge.tier}</span></p>
        <div className="flex justify-center pt-2">
          <QrCodePanel value={verifyUrl} size={120} showDownloads={false} caption={`XP Balance: ${info.xp}`} />
        </div>
      </article>
    </main>
  );
}
