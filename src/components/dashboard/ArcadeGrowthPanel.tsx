'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Award, Flame, Gift, Handshake, Megaphone, Target, Trophy } from 'lucide-react';
import {
  addGreetingContactAction,
  completeChallengeAction,
  confirmHandshakeAction,
  contributeCollaborativeGoalAction,
  createCollaborativeGoalAction,
  postOpportunityNoticeAction,
  toggleLeaderboardOptInAction,
} from '@/app/dashboard/experience-actions';
import { Notice } from '@/components/ui/form';
import { xpToLevel, type AchievementBadge } from '@/lib/experience/gamification';
import { buildGreetingMessage, getTodaysFestival } from '@/lib/experience/greetings';

interface Props {
  tenantId: string;
  businessName: string;
  initial: {
    badgeInfo: { xp: number; streakDays: number; optInLeaderboard: boolean; badges: AchievementBadge[] };
    challenges: Array<{ id: string; title: string; description: string; xp_reward: number; done: boolean }>;
    leaderboard: Array<{ rank: number; tenant_id: string; name: string; business: string | null; slug: string; xp: number; streak_days: number }>;
    notices: Array<Record<string, unknown>>;
    goals: Array<{ id: string; title: string; unit_label: string; target_count: number; current_count: number }>;
    greetings: Array<{ id: string; contact_name: string; phone: string | null; occasion: 'birthday' | 'anniversary' | 'festival'; mm_dd: string; custom_message: string | null }>;
    handshakes: Array<{ id: string; visitor_name: string; visitor_note: string | null; owner_confirmed: boolean }>;
  };
}

export function ArcadeGrowthPanel({ tenantId, businessName, initial }: Props) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const [gName, setGName] = useState(''); const [gPhone, setGPhone] = useState(''); const [gOcc, setGOcc] = useState<'birthday' | 'anniversary' | 'festival'>('birthday'); const [gDate, setGDate] = useState('01-01');
  const [nTitle, setNTitle] = useState(''); const [nCat, setNCat] = useState('partnership'); const [nCity, setNCity] = useState('');
  const [goalTitle, setGoalTitle] = useState(''); const [goalTarget, setGoalTarget] = useState('25');

  const lvl = xpToLevel(initial.badgeInfo.xp);
  const festival = getTodaysFestival();

  return (
    <div className="space-y-6 text-xs">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* XP & Level Hero (#84) */}
      <section className="rounded-3xl border border-amber-500/40 bg-gradient-to-br from-zinc-950 via-[#151007] to-black p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300">Networking XP &amp; Streak</p>
            <h2 className="mt-1 font-mono text-3xl font-extrabold text-white">LVL {lvl.level} · {initial.badgeInfo.xp} XP</h2>
            <p className="mt-1 text-amber-200"><Flame className="mr-1 inline h-4 w-4 text-amber-400" /> {initial.badgeInfo.streakDays}-day active streak</p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-black px-3.5 py-2 font-semibold text-amber-100">
            <input type="checkbox" checked={initial.badgeInfo.optInLeaderboard} onChange={(e) => startTransition(async () => { await toggleLeaderboardOptInAction(e.target.checked); window.location.reload(); })} />
            Show me on Opt-in Leaderboard
          </label>
        </div>
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-yellow-500 transition-all" style={{ width: `${lvl.pct}%` }} />
        </div>
      </section>

      {/* Achievement Badges & Certificates (#81, #90) */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
        <h3 className="flex items-center gap-2 text-base font-bold text-white"><Award className="h-5 w-5 text-amber-400" /> Achievement Badges &amp; Shareable Certificates</h3>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {initial.badgeInfo.badges.map((b) => (
            <div key={b.id} className={`rounded-2xl border p-3 ${b.unlocked ? 'border-amber-400/50 bg-amber-500/10' : 'border-zinc-800 bg-black opacity-55'}`}>
              <p className="text-[10px] font-bold uppercase text-amber-300">{b.tier}</p>
              <p className="font-bold text-white">{b.title}</p>
              <p className="mt-1 text-[10px] text-zinc-400">{b.description}</p>
              {b.unlocked ? (
                <Link href={`/certificate/${tenantId}/${b.id}`} className="mt-2 inline-block font-bold text-amber-300 underline">Certificate →</Link>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {/* Daily Challenges (#83) & Opt-in Leaderboard (#82) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5">
          <h3 className="flex items-center gap-2 text-base font-bold text-white"><Target className="h-4 w-4 text-emerald-400" /> Daily Challenges</h3>
          {initial.challenges.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-2.5">
              <div><p className="font-bold text-white">{c.title}</p><p className="text-[11px] text-zinc-400">{c.description}</p></div>
              <button type="button" disabled={pending || c.done} onClick={() => startTransition(async () => { const res = await completeChallengeAction(c.id); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })} className={`shrink-0 rounded-lg px-3 py-1.5 font-mono font-bold ${c.done ? 'bg-zinc-800 text-zinc-500' : 'bg-amber-400 text-zinc-950'}`}>
                {c.done ? 'Done' : `+${c.xp_reward} XP`}
              </button>
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5">
          <h3 className="flex items-center gap-2 text-base font-bold text-white"><Trophy className="h-4 w-4 text-amber-400" /> Opt-in Leaderboard</h3>
          {initial.leaderboard.length === 0 ? <p className="text-zinc-500">Be the first to opt in above!</p> : (
            <ul className="space-y-1.5">
              {initial.leaderboard.map((l) => (
                <li key={l.tenant_id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-2">
                  <span><span className="mr-2 font-mono font-bold text-amber-300">#{l.rank}</span><Link href={`/c/${l.slug}`} className="font-bold text-white hover:underline">{l.name}</Link></span>
                  <span className="font-mono font-bold text-emerald-300">{l.xp} XP</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Handshakes (#53) & Birthday/Festival Greetings (#55) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5">
          <h3 className="flex items-center gap-2 text-base font-bold text-white"><Handshake className="h-4 w-4 text-amber-400" /> Mutual Digital Handshakes</h3>
          {initial.handshakes.length === 0 ? <p className="text-zinc-500">No handshakes yet.</p> : initial.handshakes.map((h) => (
            <div key={h.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-2">
              <div><p className="font-bold text-white">{h.visitor_name}</p>{h.visitor_note ? <p className="text-[11px] text-zinc-400">{h.visitor_note}</p> : null}</div>
              {h.owner_confirmed ? <span className="text-emerald-300 font-bold">Sealed ✓</span> : (
                <button type="button" onClick={() => startTransition(async () => { await confirmHandshakeAction(h.id); window.location.reload(); })} className="rounded-lg bg-amber-400 px-3 py-1 font-bold text-zinc-950">Confirm (+30 XP)</button>
              )}
            </div>
          ))}
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5">
          <h3 className="flex items-center gap-2 text-base font-bold text-white"><Gift className="h-4 w-4 text-rose-400" /> Birthday &amp; Festival Greetings</h3>
          {festival ? <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-2 text-amber-200">Today: <strong>{festival.name}</strong> — {festival.greeting}</p> : null}
          <div className="grid grid-cols-2 gap-2">
            <input value={gName} onChange={(e) => setGName(e.target.value)} placeholder="Contact name" className="rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" />
            <input value={gPhone} onChange={(e) => setGPhone(e.target.value)} placeholder="WhatsApp digits" className="rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" />
            <select value={gOcc} onChange={(e) => setGOcc(e.target.value as typeof gOcc)} className="rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white"><option value="birthday">Birthday</option><option value="anniversary">Anniversary</option><option value="festival">Festival</option></select>
            <input value={gDate} onChange={(e) => setGDate(e.target.value)} placeholder="MM-DD (e.g. 08-15)" className="rounded-xl border border-zinc-700 bg-black px-2 py-1.5 font-mono text-white" />
          </div>
          <button type="button" onClick={() => startTransition(async () => { const res = await addGreetingContactAction({ contactName: gName, phone: gPhone, occasion: gOcc, mmDd: gDate }); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })} className="rounded-lg bg-rose-500 px-3 py-1.5 font-bold text-white">Save occasion</button>
          <ul className="space-y-1.5">
            {initial.greetings.slice(0, 6).map((g) => {
              const msg = buildGreetingMessage({ name: g.contact_name, occasion: g.occasion, senderBusiness: businessName, customMessage: g.custom_message, festivalName: festival?.name });
              return (
                <li key={g.id} className="flex items-center justify-between rounded-xl border border-zinc-800 bg-black px-3 py-1.5">
                  <span><span className="font-mono text-amber-300">{g.mm_dd}</span> · {g.contact_name} ({g.occasion})</span>
                  {g.phone ? <a href={`https://wa.me/${g.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="text-emerald-300 underline">Send WA</a> : null}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {/* Noticeboard (#88) & Collaborative Goals (#89) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-base font-bold text-white"><Megaphone className="h-4 w-4 text-amber-400" /> Opportunity Noticeboard</h3><Link href="/opportunities" className="text-amber-300 underline">Public board</Link></div>
          <div className="flex gap-2">
            <input value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="Opportunity title" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" />
            <input value={nCity} onChange={(e) => setNCity(e.target.value)} placeholder="City" className="w-24 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" />
            <button type="button" onClick={() => startTransition(async () => { await postOpportunityNoticeAction({ title: nTitle, category: nCat, city: nCity }); window.location.reload(); })} className="rounded-lg bg-amber-400 px-3 font-bold text-zinc-950">Post</button>
          </div>
          <select value={nCat} onChange={(e) => setNCat(e.target.value)} className="rounded-lg border border-zinc-700 bg-black px-2 py-1 text-white"><option value="partnership">Partnership</option><option value="hiring">Hiring</option><option value="funding">Funding</option><option value="deal">Deal</option></select>
        </section>

        <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-2.5">
          <h3 className="text-base font-bold text-white">Collaborative Networking Goals</h3>
          <div className="flex gap-2">
            <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="Community goal" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" />
            <input type="number" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} className="w-16 rounded-xl border border-zinc-700 bg-black px-2 py-1.5 text-white" />
            <button type="button" onClick={() => startTransition(async () => { await createCollaborativeGoalAction({ title: goalTitle, targetCount: Number(goalTarget), unitLabel: 'intros' }); window.location.reload(); })} className="rounded-lg bg-emerald-500 px-3 font-bold text-zinc-950">Add</button>
          </div>
          {initial.goals.map((g) => (
            <div key={g.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black px-3 py-2">
              <span className="font-bold text-white">{g.title} <span className="font-mono text-amber-300">({g.current_count}/{g.target_count} {g.unit_label})</span></span>
              <button type="button" onClick={() => startTransition(async () => { await contributeCollaborativeGoalAction(g.id); window.location.reload(); })} className="rounded bg-amber-400 px-2.5 py-1 font-bold text-zinc-950">+1</button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
