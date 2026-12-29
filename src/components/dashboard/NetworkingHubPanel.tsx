'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Activity, Flame, Handshake, Megaphone, Sparkles, Users } from 'lucide-react';
import {
  createBusinessIntroAction,
  createMarketplaceIntentAction,
  createReferralOfferAction,
} from '@/app/dashboard/features50-actions';
import { Notice } from '@/components/ui/form';
import { formatDateTime } from '@/lib/format';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface Props {
  siteOrigin: string;
  initial: {
    heatmap: Array<{ weekday_ist: number; hour_ist: number; hits: number }>;
    timeline: Array<{ id: string; connection_id: string; kind: string; body: string; created_at: string }>;
    offers: Array<{ id: string; title: string; description: string | null; reward_type: 'percent' | 'flat_inr'; reward_value: number; category: string | null; owner_name: string; owner_slug: string }>;
    intents: Array<{ id: string; tenant_id: string; kind: 'investor' | 'founder' | 'buyer' | 'supplier'; title: string; industry: string | null; city: string | null; ticket_or_moq: string | null; owner_name: string; owner_slug: string }>;
    introductions: Array<{ id: string; token: string; party_a_name: string; party_a_status: string; party_b_name: string; party_b_status: string; context_note: string; created_at: string }>;
    recommendations: Array<{ tenant_id: string; full_name: string; business_name: string | null; slug: string; industry: string | null; city: string | null; score: number; reasons: string[] }>;
    knownNetworkCount: number;
  };
}

export function NetworkingHubPanel({ siteOrigin, initial }: Props) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  // Referral Marketplace
  const [offerTitle, setOfferTitle] = useState('');
  const [offerValue, setOfferValue] = useState('10');
  const [offerType, setOfferType] = useState<'percent' | 'flat_inr'>('percent');

  // Marketplace Intent (#15 Investor/Founder, #20 Buyer/Supplier)
  const [intentKind, setIntentKind] = useState<'investor' | 'founder' | 'buyer' | 'supplier'>('buyer');
  const [intentTitle, setIntentTitle] = useState('');
  const [intentIndustry, setIntentIndustry] = useState('');
  const [intentCity, setIntentCity] = useState('');
  const [intentFilter, setIntentFilter] = useState<'all' | 'investor' | 'founder' | 'buyer' | 'supplier'>('all');

  // Warm Intro (#19)
  const [aName, setAName] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [bName, setBName] = useState('');
  const [bEmail, setBEmail] = useState('');
  const [introNote, setIntroNote] = useState('');
  const [newIntroUrl, setNewIntroUrl] = useState<string | null>(null);

  const heatMap = new Map(initial.heatmap.map((h) => [`${h.weekday_ist}:${h.hour_ist}`, h.hits]));
  const maxHits = Math.max(1, ...initial.heatmap.map((h) => h.hits));
  const filteredIntents = intentFilter === 'all' ? initial.intents : initial.intents.filter((i) => i.kind === intentFilter);

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* Heatmap (#13) */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <Flame className="h-5 w-5 text-amber-400" />
            Networking Tap Heatmap (IST)
          </h2>
          <span className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-[11px] text-zinc-300">
            {initial.knownNetworkCount} reachable network contacts
          </span>
        </div>
        <p className="mt-1 text-xs text-zinc-400">Aggregate card views by day &amp; hour (IST) — zero visitor tracking or personal identifiers.</p>
        <div className="mt-4 overflow-x-auto">
          <div className="min-w-[600px] space-y-1">
            {DAYS.map((day, dIdx) => (
              <div key={day} className="flex items-center gap-1">
                <span className="w-8 shrink-0 text-[10px] text-zinc-500">{day}</span>
                {Array.from({ length: 24 }, (_, hour) => {
                  const hits = heatMap.get(`${dIdx}:${hour}`) ?? 0;
                  const alpha = hits === 0 ? 0.08 : Math.min(1, 0.25 + (hits / maxHits) * 0.75);
                  return (
                    <div
                      key={hour}
                      title={`${day} ${hour}:00 IST — ${hits} taps`}
                      style={{ backgroundColor: hits === 0 ? 'rgba(63,63,70,0.45)' : `rgba(16,185,129,${alpha})` }}
                      className="h-5 flex-1 rounded-sm"
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recommendations (#9, #12) + Timeline (#16) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Sparkles className="h-5 w-5 text-emerald-400" />
            Smart Networking Recommendations
          </h2>
          {initial.recommendations.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">Opt into the Directory on My Card to unlock personalized member recommendations.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {initial.recommendations.map((r) => (
                <li key={r.tenant_id} className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
                  <div>
                    <p className="font-bold text-white">{r.full_name} {r.business_name ? `· ${r.business_name}` : ''}</p>
                    <p className="text-[11px] text-zinc-400">{[r.industry, r.city, ...r.reasons.slice(0, 1)].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold text-emerald-300">{r.score}%</p>
                    {r.slug ? <Link href={`/c/${r.slug}`} className="text-[11px] text-cyan-300 underline">View</Link> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Activity className="h-5 w-5 text-cyan-400" />
            Global Networking Timeline
          </h2>
          {initial.timeline.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">Add notes/calls/meetings on Leads &amp; CRM to build your relationship timeline.</p>
          ) : (
            <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
              {initial.timeline.map((t) => (
                <li key={t.id} className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-2.5">
                  <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">{t.kind}</span>
                  <span className="ml-2 text-[10px] text-zinc-500">{formatDateTime(t.created_at)}</span>
                  <p className="mt-1 text-zinc-200">{t.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Referral Marketplace (#14) & Investor/Buyer-Supplier Matching (#15, #20) */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Megaphone className="h-5 w-5 text-amber-300" />
            Referral Marketplace
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <input value={offerTitle} onChange={(e) => setOfferTitle(e.target.value)} placeholder="Bounty title" className="col-span-3 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <select value={offerType} onChange={(e) => setOfferType(e.target.value as 'percent' | 'flat_inr')} className="rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-2 text-white">
              <option value="percent">% share</option>
              <option value="flat_inr">Flat ₹</option>
            </select>
            <input type="number" value={offerValue} onChange={(e) => setOfferValue(e.target.value)} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <button
              type="button"
              disabled={pending || offerTitle.trim().length < 3}
              onClick={() => startTransition(async () => { const res = await createReferralOfferAction({ title: offerTitle, rewardType: offerType, rewardValue: Number(offerValue) }); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })}
              className="rounded-xl bg-amber-400 font-bold text-zinc-950"
            >
              Post
            </button>
          </div>
          <ul className="mt-3 space-y-2 text-xs">
            {initial.offers.map((o) => (
              <li key={o.id} className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-3">
                <p className="font-bold text-white">{o.title}</p>
                <p className="text-emerald-300">{o.reward_type === 'percent' ? `${o.reward_value}% commission` : `₹${o.reward_value} bounty`} · by <Link href={`/c/${o.owner_slug}`} className="underline">{o.owner_name}</Link></p>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-5 w-5 text-emerald-400" />
            Investor–Founder &amp; Buyer–Supplier Board
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <select value={intentKind} onChange={(e) => setIntentKind(e.target.value as typeof intentKind)} className="rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-2 text-white">
              <option value="buyer">Buyer looking</option>
              <option value="supplier">Supplier offering</option>
              <option value="investor">Investor thesis</option>
              <option value="founder">Founder raising</option>
            </select>
            <input value={intentCity} onChange={(e) => setIntentCity(e.target.value)} placeholder="City" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <input value={intentTitle} onChange={(e) => setIntentTitle(e.target.value)} placeholder="What you seek / offer" className="col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <input value={intentIndustry} onChange={(e) => setIntentIndustry(e.target.value)} placeholder="Industry" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
            <button
              type="button"
              disabled={pending || intentTitle.trim().length < 3}
              onClick={() => startTransition(async () => { const res = await createMarketplaceIntentAction({ kind: intentKind, title: intentTitle, industry: intentIndustry, city: intentCity }); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })}
              className="rounded-xl bg-emerald-500 font-bold text-zinc-950"
            >
              Publish
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {(['all', 'investor', 'founder', 'buyer', 'supplier'] as const).map((f) => (
              <button key={f} type="button" onClick={() => setIntentFilter(f)} className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase ${intentFilter === f ? 'bg-cyan-500 text-zinc-950' : 'border border-zinc-800 text-zinc-400'}`}>
                {f}
              </button>
            ))}
          </div>
          <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs">
            {filteredIntents.map((i) => (
              <li key={i.id} className="rounded-xl border border-zinc-800 bg-zinc-950/75 p-2.5">
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">{i.kind}</span>
                <span className="ml-2 font-bold text-white">{i.title}</span>
                <p className="text-[11px] text-zinc-400">{[i.industry, i.city, i.owner_name].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Double Opt-In Digital Business Introductions (#19) */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Handshake className="h-5 w-5 text-cyan-400" />
          Digital Business Introductions (Double Opt-In)
        </h2>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <input value={aName} onChange={(e) => setAName(e.target.value)} placeholder="Person A Name" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={aEmail} onChange={(e) => setAEmail(e.target.value)} placeholder="Person A Email (optional)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={bName} onChange={(e) => setBName(e.target.value)} placeholder="Person B Name" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={bEmail} onChange={(e) => setBEmail(e.target.value)} placeholder="Person B Email (optional)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <textarea rows={2} value={introNote} onChange={(e) => setIntroNote(e.target.value)} placeholder="Why should they meet?" className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
        </div>
        <button
          type="button"
          disabled={pending || !aName.trim() || !bName.trim() || introNote.trim().length < 3}
          onClick={() =>
            startTransition(async () => {
              const res = await createBusinessIntroAction({ partyAName: aName, partyAEmail: aEmail, partyBName: bName, partyBEmail: bEmail, contextNote: introNote });
              if (res.ok) setNewIntroUrl(`${siteOrigin}/intro/${res.data.token}`);
              else setNotice({ tone: 'error', text: res.error });
            })
          }
          className="mt-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-zinc-950"
        >
          Create warm intro link
        </button>
        {newIntroUrl ? (
          <p className="mt-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-2.5 font-mono text-xs text-cyan-200 break-all">
            Share this link: {newIntroUrl}
          </p>
        ) : null}
        <ul className="mt-3 space-y-1.5 text-xs">
          {initial.introductions.slice(0, 6).map((x) => (
            <li key={x.id} className="rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
              <span className="font-bold text-white">{x.party_a_name}</span> ({x.party_a_status}) ↔ <span className="font-bold text-white">{x.party_b_name}</span> ({x.party_b_status}) ·{' '}
              <Link href={`/intro/${x.token}`} className="text-cyan-300 underline">Open</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
