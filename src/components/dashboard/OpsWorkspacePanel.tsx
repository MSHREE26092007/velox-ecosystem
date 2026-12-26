'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Bell, CalendarX, CheckSquare, Clock, LifeBuoy, Package, PhoneCall, Timer } from 'lucide-react';
import {
  addCommitmentAction,
  createCustomerOrderAction,
  createDealOfferAction,
  createSharedWorkspaceAction,
  markNotificationsReadAction,
  toggleBlockedDateAction,
  updateCallbackStatusAction,
  updateCommitmentStatusAction,
  updateOrderStageAction,
  updateServiceTicketAction,
  updateWaitingRoomAction,
} from '@/app/dashboard/experience-actions';
import { Notice } from '@/components/ui/form';
import { computeReliabilityPct } from '@/lib/experience/gamification';

interface OpsProps {
  slug: string;
  siteOrigin: string;
  initial: {
    day: string;
    callbacks: Array<{ id: string; visitor_name: string; phone: string; preferred_time: string | null; topic: string | null; status: string }>;
    waitingRoom: Array<{ id: string; queue_number: number; visitor_name: string; topic: string | null; status: string }>;
    workspaces: Array<{ id: string; token: string; title: string; client_name: string | null }>;
    commitments: Array<{ id: string; title: string; counterparty: string | null; due_date: string | null; status: string }>;
    orders: Array<{ id: string; tracking_code: string; customer_name: string; item_summary: string; stage: string }>;
    waitlist: Array<{ id: string; product_name: string; visitor_name: string; email: string | null; phone: string | null }>;
    blocks: Array<{ id: string; block_date: string; reason: string | null }>;
    tickets: Array<{ id: string; ticket_code: string; requester_name: string; subject: string; priority: string; status: string }>;
    appointments: Array<{ id: string; visitor_name: string; scheduled_start: string; status: string }>;
    notifications: Array<{ id: string; title: string; body: string | null; href: string | null; is_read: boolean; created_at: string }>;
  };
}

export function OpsWorkspacePanel({ slug, siteOrigin, initial }: OpsProps) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const [wsTitle, setWsTitle] = useState('');
  const [wsClient, setWsClient] = useState('');
  const [comTitle, setComTitle] = useState('');
  const [comWho, setComWho] = useState('');
  const [comDue, setComDue] = useState('');
  const [dealTitle, setDealTitle] = useState('');
  const [dealLabel, setDealLabel] = useState('20% OFF');
  const [dealExp, setDealExp] = useState('');
  const [ordName, setOrdName] = useState('');
  const [ordSummary, setOrdSummary] = useState('');
  const [ordEta, setOrdEta] = useState('');

  const reliability = computeReliabilityPct(initial.commitments.map((c) => c.status));
  const blockedSet = new Set(initial.blocks.map((b) => b.block_date));
  const next14 = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() + 330 * 60 * 1000 + i * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
  const unread = initial.notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6 text-xs">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* Notifications Center */}
      <section className="rounded-3xl border border-amber-500/30 bg-zinc-950 p-5 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-white"><Bell className="h-4 w-4 text-amber-400" /> Notifications ({unread} unread)</h2>
          {unread > 0 ? <button type="button" onClick={() => startTransition(async () => { await markNotificationsReadAction(); window.location.reload(); })} className="text-amber-300 underline">Mark all read</button> : null}
        </div>
        {initial.notifications.length === 0 ? <p className="text-zinc-500">All quiet.</p> : (
          <ul className="max-h-40 space-y-1.5 overflow-y-auto">
            {initial.notifications.slice(0, 8).map((n) => (
              <li key={n.id} className={`rounded-xl border px-3 py-2 ${n.is_read ? 'border-zinc-800 text-zinc-400' : 'border-amber-500/40 bg-amber-500/10 text-white'}`}>
                <p className="font-bold">{n.title}</p>
                {n.body ? <p className="text-[11px] text-zinc-400">{n.body}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Waiting Room (#58) & Callbacks (#57) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-white"><Clock className="h-4 w-4 text-amber-400" /> Waiting Room Queue</h2>
            <Link href={`/room/${slug}`} className="text-amber-300 underline">Open /room/{slug}</Link>
          </div>
          {initial.waitingRoom.length === 0 ? <p className="text-zinc-500">No visitors queued today.</p> : (
            <ul className="space-y-1.5">
              {initial.waitingRoom.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black p-2.5">
                  <span className="font-mono text-amber-300">#{String(e.queue_number).padStart(2, '0')} <span className="font-sans text-white">{e.visitor_name}</span> ({e.status})</span>
                  <div className="flex gap-1">
                    {(['called', 'serving', 'done'] as const).map((s) => (
                      <button key={s} type="button" onClick={() => startTransition(async () => { await updateWaitingRoomAction(e.id, s); window.location.reload(); })} className="rounded border border-zinc-700 px-2 py-0.5 capitalize hover:border-amber-400">{s}</button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white"><PhoneCall className="h-4 w-4 text-emerald-400" /> Callback Requests</h2>
          {initial.callbacks.length === 0 ? <p className="text-zinc-500">No callback requests yet.</p> : (
            <ul className="space-y-1.5">
              {initial.callbacks.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black p-2.5">
                  <div><p className="font-bold text-white">{c.visitor_name} · {c.phone}</p><p className="text-[11px] text-zinc-400">{c.preferred_time || c.topic || c.status}</p></div>
                  <select value={c.status} onChange={(e) => startTransition(async () => { await updateCallbackStatusAction(c.id, e.target.value as 'pending' | 'scheduled' | 'completed' | 'missed'); window.location.reload(); })} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-white">
                    {['pending', 'scheduled', 'completed', 'missed'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Shared Workspaces (#61, #63) & Commitments (#62) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white"><CheckSquare className="h-4 w-4 text-cyan-400" /> Shared Meeting Workspaces</h2>
          <div className="flex gap-2">
            <input value={wsTitle} onChange={(e) => setWsTitle(e.target.value)} placeholder="Meeting title" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
            <input value={wsClient} onChange={(e) => setWsClient(e.target.value)} placeholder="Client" className="w-28 rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
            <button type="button" disabled={pending || !wsTitle.trim()} onClick={() => startTransition(async () => { const res = await createSharedWorkspaceAction(wsTitle, wsClient); if (res.ok) window.location.reload(); })} className="rounded-xl bg-cyan-500 px-3 font-bold text-zinc-950">Create</button>
          </div>
          <ul className="space-y-1.5">
            {initial.workspaces.map((w) => (
              <li key={w.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-2">
                <span className="font-bold text-white">{w.title} {w.client_name ? `· ${w.client_name}` : ''}</span>
                <Link href={`/workspace/${w.token}`} className="text-amber-300 underline">Open</Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Promise &amp; Commitment Tracker</h2>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono font-bold text-emerald-300">{reliability}% kept</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input value={comTitle} onChange={(e) => setComTitle(e.target.value)} placeholder="Promise made" className="col-span-3 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
            <input value={comWho} onChange={(e) => setComWho(e.target.value)} placeholder="To whom" className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
            <input type="date" value={comDue} onChange={(e) => setComDue(e.target.value)} className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
            <button type="button" disabled={pending || !comTitle.trim()} onClick={() => startTransition(async () => { await addCommitmentAction({ title: comTitle, counterparty: comWho, dueDate: comDue }); window.location.reload(); })} className="rounded-xl bg-amber-400 font-bold text-zinc-950">Track</button>
          </div>
          <ul className="space-y-1.5">
            {initial.commitments.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-2">
                <span><span className="font-bold text-white">{c.title}</span> {c.counterparty ? `→ ${c.counterparty}` : ''}</span>
                <select value={c.status} onChange={(e) => startTransition(async () => { await updateCommitmentStatusAction(c.id, e.target.value as 'open' | 'kept' | 'at_risk' | 'missed'); window.location.reload(); })} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-white">
                  {['open', 'kept', 'at_risk', 'missed'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Availability Calendar (#69) */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-white"><CalendarX className="h-4 w-4 text-amber-400" /> 14-Day Availability Calendar (tap date to block/open)</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
          {next14.map((d) => {
            const blocked = blockedSet.has(d);
            const apptCount = initial.appointments.filter((a) => a.scheduled_start.startsWith(d)).length;
            return (
              <button
                key={d}
                type="button"
                onClick={() => startTransition(async () => { await toggleBlockedDateAction(d); window.location.reload(); })}
                className={`rounded-xl border p-2.5 text-center ${blocked ? 'border-red-500/50 bg-red-500/15 text-red-200' : 'border-zinc-800 bg-black text-zinc-200 hover:border-amber-400'}`}
              >
                <p className="font-mono font-bold">{d.slice(5)}</p>
                <p className="text-[10px]">{blocked ? 'Blocked' : `${apptCount} booked`}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Deal Countdown (#66) & Order Tracker (#67) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white"><Timer className="h-4 w-4 text-amber-400" /> Deal Countdown Offer</h2>
          <div className="grid grid-cols-2 gap-2">
            <input value={dealTitle} onChange={(e) => setDealTitle(e.target.value)} placeholder="Limited launch offer" className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
            <input value={dealLabel} onChange={(e) => setDealLabel(e.target.value)} placeholder="20% OFF" className="rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
            <input type="datetime-local" value={dealExp} onChange={(e) => setDealExp(e.target.value)} className="col-span-2 rounded-xl border border-zinc-700 bg-black px-3 py-2 text-white" />
          </div>
          <button type="button" disabled={pending || !dealTitle.trim() || !dealExp} onClick={() => startTransition(async () => { const res = await createDealOfferAction({ title: dealTitle, discountLabel: dealLabel, expiresAt: dealExp }); setNotice(res.ok ? { tone: 'success', text: 'Countdown live on your card!' } : { tone: 'error', text: res.error }); })} className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-zinc-950">Launch countdown</button>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-white"><Package className="h-4 w-4 text-emerald-400" /> Customer Order Progress Tracker</h2>
          <div className="grid grid-cols-3 gap-2">
            <input value={ordName} onChange={(e) => setOrdName(e.target.value)} placeholder="Customer" className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
            <input value={ordSummary} onChange={(e) => setOrdSummary(e.target.value)} placeholder="5x Metal Cards" className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
            <input value={ordEta} onChange={(e) => setOrdEta(e.target.value)} placeholder="ETA" className="rounded-xl border border-zinc-700 bg-black px-2 py-2 text-white" />
          </div>
          <button type="button" disabled={pending || !ordName.trim() || !ordSummary.trim()} onClick={() => startTransition(async () => { const res = await createCustomerOrderAction({ customerName: ordName, itemSummary: ordSummary, etaNote: ordEta }); if (res.ok) { setNotice({ tone: 'success', text: `Tracking link: ${siteOrigin}/track/${res.data.trackingCode}` }); window.location.reload(); } })} className="rounded-xl bg-emerald-500 px-4 py-2 font-bold text-zinc-950">Create tracker</button>
          <ul className="space-y-1.5">
            {initial.orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-2">
                <span><Link href={`/track/${o.tracking_code}`} className="font-mono text-amber-300 underline">{o.tracking_code}</Link> · {o.customer_name}</span>
                <select value={o.stage} onChange={(e) => startTransition(async () => { await updateOrderStageAction(o.id, e.target.value as 'received' | 'design' | 'encoding' | 'shipped' | 'delivered'); window.location.reload(); })} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-white">
                  {['received', 'design', 'encoding', 'shipped', 'delivered'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Service Tickets (#70) & Waitlist (#68) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-white"><LifeBuoy className="h-4 w-4 text-cyan-400" /> Service Tickets ({initial.tickets.length})</h2>
            <Link href={`/support/${slug}`} className="text-amber-300 underline">/support/{slug}</Link>
          </div>
          {initial.tickets.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-2">
              <div><p className="font-mono text-amber-300">{t.ticket_code} · <span className="font-sans text-white">{t.subject}</span></p><p className="text-[10px] text-zinc-500">{t.requester_name} · {t.priority}</p></div>
              <select value={t.status} onChange={(e) => startTransition(async () => { await updateServiceTicketAction(t.id, e.target.value as 'open' | 'in_progress' | 'resolved' | 'closed'); window.location.reload(); })} className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-white">
                {['open', 'in_progress', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2">
          <h2 className="text-base font-bold text-white">Product Waitlist ({initial.waitlist.length})</h2>
          {initial.waitlist.map((w) => (
            <div key={w.id} className="rounded-xl border border-zinc-800 bg-black px-3 py-2">
              <p className="font-bold text-white">{w.product_name} — {w.visitor_name}</p>
              <p className="text-[11px] text-zinc-400">{[w.phone, w.email].filter(Boolean).join(' · ')}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
