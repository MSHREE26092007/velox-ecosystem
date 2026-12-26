import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CheckCircle2, Clock, Nfc, XCircle } from 'lucide-react';
import { z } from 'zod';
import { CardRequestReviewForm } from '@/components/owner/CardRequestReviewForm';
import { BackButton } from '@/components/site/BackButton';
import { FloatingNfcCards } from '@/components/site/FloatingNfcCards';
import { formatDate } from '@/lib/format';
import { getCardRequestById } from '@/lib/platform/card-requests';
import { requireCardOwner } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review card request | Velox owner console', robots: { index: false } };

export default async function CustomerRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireCardOwner('/owner/requests');
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const req = await getCardRequestById(id);
  if (!req) notFound();

  return (
    <main className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100">
      <FloatingNfcCards variant="studio" />
      <div className="relative z-10 mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href={`/owner/requests?status=${req.status}`} />

        <header className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 backdrop-blur-sm sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 font-mono text-xs font-bold text-cyan-300">
              {req.reference_code}
            </span>
            {req.status === 'pending' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                <Clock className="h-3.5 w-3.5" /> Waiting for approval
              </span>
            ) : req.status === 'approved' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Approved
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-200">
                <XCircle className="h-3.5 w-3.5" /> Rejected
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">{req.full_name}</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Submitted {formatDate(req.created_at)} via {req.source} · Requested URL{' '}
            <span className="font-mono text-emerald-300">/c/{req.requested_slug}</span>
          </p>
          {req.status === 'approved' && req.tenant_id ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                href={`/admin/encode?client=${req.tenant_id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
              >
                <Nfc className="h-4 w-4" />
                Open in NFC Studio
              </Link>
              <Link
                href={`/c/${req.requested_slug}`}
                target="_blank"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
              >
                Preview /c/{req.requested_slug}
              </Link>
            </div>
          ) : null}
        </header>

        <CardRequestReviewForm request={req} />
      </div>
    </main>
  );
}
