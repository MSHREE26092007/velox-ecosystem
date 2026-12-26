'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import {
  approveCardRequestAction,
  rejectCardRequestAction,
} from '@/app/owner/requests/actions';

export function CardRequestActions({
  requestId,
  name,
  slug,
  openEncoderOnApprove = true,
}: {
  requestId: string;
  name: string;
  slug: string;
  openEncoderOnApprove?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleApprove = () => {
    setError(null);
    setDoneMsg(null);
    startTransition(async () => {
      const result = await approveCardRequestAction(requestId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDoneMsg(`Approved ${name}! Card /c/${result.data.slug} is ready to encode.`);
      if (openEncoderOnApprove) {
        router.push(`/admin/encode?client=${result.data.tenantId}`);
      } else {
        router.refresh();
      }
    });
  };

  const handleReject = () => {
    if (!window.confirm(`Reject the card request from ${name} (/c/${slug})?`)) return;
    setError(null);
    setDoneMsg(null);
    startTransition(async () => {
      const result = await rejectCardRequestAction(requestId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDoneMsg('Request rejected.');
      router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleApprove}
          disabled={pending}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          Approve &amp; Ready for NFC
        </button>
        <button
          type="button"
          onClick={handleReject}
          disabled={pending}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:border-red-500/50 hover:text-red-200 disabled:opacity-50"
        >
          <XCircle className="h-3.5 w-3.5" />
          Reject
        </button>
      </div>
      {error ? <p className="text-xs text-red-300">{error}</p> : null}
      {doneMsg ? <p className="text-xs text-emerald-300">{doneMsg}</p> : null}
    </div>
  );
}
