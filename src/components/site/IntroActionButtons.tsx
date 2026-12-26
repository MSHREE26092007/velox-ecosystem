'use client';

import { useTransition } from 'react';
import { respondBusinessIntroAction } from '@/app/dashboard/features50-actions';

export function IntroActionButtons({ token, party }: { token: string; party: 'a' | 'b' }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="mt-2 flex gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => { await respondBusinessIntroAction(token, party, 'accepted'); window.location.reload(); })}
        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950"
      >
        Accept intro
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => { await respondBusinessIntroAction(token, party, 'declined'); window.location.reload(); })}
        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
      >
        Decline
      </button>
    </div>
  );
}
