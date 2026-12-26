'use client';

import { useTransition } from 'react';
import { ownerModerateAppreciationAction, ownerToggleNoticeAction } from '@/app/dashboard/experience-actions';

export function ExperienceAdminConsole({
  appreciations,
  notices,
  orders,
  leaders,
}: {
  appreciations: Array<{ id: string; author_name: string; message: string; status: string }>;
  notices: Array<{ id: string; title: string; category: string; is_active: boolean }>;
  orders: Array<{ tracking_code: string; customer_name: string; item_summary: string; stage: string }>;
  leaders: Array<{ name: string; slug: string; xp: number; streak: number; optIn: boolean }>;
}) {
  const [, startTransition] = useTransition();

  return (
    <div className="grid gap-6 md:grid-cols-2 text-xs">
      <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
        <h2 className="text-base font-bold text-white">Appreciation Wall Moderation</h2>
        {appreciations.map((a) => (
          <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black p-2.5">
            <div className="min-w-0 flex-1"><p className="font-bold text-white">{a.author_name} ({a.status})</p><p className="truncate text-zinc-400">{a.message}</p></div>
            {a.status === 'pending' ? (
              <div className="flex gap-1">
                <button type="button" onClick={() => startTransition(async () => { await ownerModerateAppreciationAction(a.id, 'approved'); window.location.reload(); })} className="rounded bg-emerald-500 px-2 py-1 font-bold text-zinc-950">Approve</button>
                <button type="button" onClick={() => startTransition(async () => { await ownerModerateAppreciationAction(a.id, 'rejected'); window.location.reload(); })} className="rounded border border-zinc-700 px-2 py-1">Reject</button>
              </div>
            ) : null}
          </div>
        ))}
      </section>

      <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
        <h2 className="text-base font-bold text-white">Opportunity Noticeboard</h2>
        {notices.map((n) => (
          <div key={n.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black p-2.5">
            <span className="font-bold text-white">{n.title} <span className="text-[10px] uppercase text-amber-300">({n.category})</span></span>
            <button type="button" onClick={() => startTransition(async () => { await ownerToggleNoticeAction(n.id, !n.is_active); window.location.reload(); })} className="rounded border border-zinc-700 px-2 py-1">{n.is_active ? 'Active' : 'Hidden'}</button>
          </div>
        ))}
      </section>

      <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
        <h2 className="text-base font-bold text-white">Customer Order Trackers</h2>
        {orders.map((o) => (
          <div key={o.tracking_code} className="flex justify-between rounded-xl border border-zinc-800 bg-black p-2.5">
            <span><code className="text-amber-300">{o.tracking_code}</code> · {o.customer_name} ({o.item_summary})</span>
            <span className="uppercase text-emerald-300">{o.stage}</span>
          </div>
        ))}
      </section>

      <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
        <h2 className="text-base font-bold text-white">Top Networking XP</h2>
        {leaders.map((l) => (
          <div key={l.slug} className="flex justify-between rounded-xl border border-zinc-800 bg-black p-2.5">
            <span className="font-bold text-white">{l.name} {l.optIn ? '' : '(private)'}</span>
            <span className="font-mono text-amber-300">{l.xp} XP · {l.streak}d</span>
          </div>
        ))}
      </section>
    </div>
  );
}
