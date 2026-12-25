'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, PauseCircle } from 'lucide-react';
import { ownerApproveClientAction, ownerRejectClientAction } from '@/app/owner/card-actions';
import { Notice } from '@/components/ui/form';

export function ApproveClientButtons({
  tenantId,
  name,
  slug,
  canApprove,
  compact = false,
}: {
  tenantId: string;
  name: string;
  slug: string;
  canApprove: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const handleApprove = () => {
    if (!window.confirm(`Approve ${name}'s card (/c/${slug})? This activates their profile so you can write their NFC card.`)) {
      return;
    }
    setMessage(null);
    start(async () => {
      try {
        const result = await ownerApproveClientAction(tenantId);
        if (!result.ok) {
          setMessage({ tone: 'error', text: result.error });
          return;
        }
        setMessage({
          tone: 'success',
          text:
            result.data === 'active'
              ? 'Approved and live. You can now write their NFC card or assign a pre-written code.'
              : 'Approved. Setup has started.',
        });
        router.refresh();
      } catch {
        setMessage({ tone: 'error', text: 'Could not reach the server. Refresh and check the status.' });
      }
    });
  };

  const handleReject = () => {
    if (!window.confirm(`Pause or decline ${name}'s submission (/c/${slug})? Their card will stay offline.`)) {
      return;
    }
    setMessage(null);
    start(async () => {
      try {
        const result = await ownerRejectClientAction(tenantId);
        if (!result.ok) {
          setMessage({ tone: 'error', text: result.error });
          return;
        }
        setMessage({ tone: 'success', text: 'Submission paused.' });
        router.refresh();
      } catch {
        setMessage({ tone: 'error', text: 'Could not reach the server. Refresh and check the status.' });
      }
    });
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <div className="flex flex-wrap gap-2">
        {canApprove ? (
          <button
            type="button"
            disabled={pending}
            onClick={handleApprove}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {pending ? 'Working…' : 'Approve & activate'}
          </button>
        ) : null}
        <button
          type="button"
          disabled={pending}
          onClick={handleReject}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-60"
        >
          <PauseCircle className="h-4 w-4" />
          Decline / pause
        </button>
      </div>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  );
}
