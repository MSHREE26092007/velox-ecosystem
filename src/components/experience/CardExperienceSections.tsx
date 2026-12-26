'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Clock,
  Handshake,
  Heart,
  Network,
  PhoneCall,
  Sparkles,
  Star,
  ThumbsUp,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { computeCountdown } from '@/lib/experience/greetings';
import { SignatureAnimation } from '@/components/experience/SignatureAnimation';
import { BusinessGlobe3D, type GlobePin } from '@/components/experience/BusinessGlobe3D';

export interface PublicExperiencePayload {
  meta: Record<string, unknown> | null;
  stories: Array<{ id: string; title: string; caption: string; metric_highlight: string | null; accent_hex: string }>;
  activeDeal: { id: string; title: string; discount_label: string; cta_label: string | null; cta_url: string | null; expires_at: string } | null;
  milestones: Array<{ id: string; title: string; description: string | null; target_at: string }>;
  votes: Array<{ id: string; title: string; description: string | null; vote_count: number; status: string }>;
  journey: Array<{ id: string; year_label: string; title: string; description: string | null; kind: string }>;
  appreciations: Array<{ id: string; author_name: string; author_company: string | null; message: string; rating: number; created_at: string }>;
  achievements: Array<{ id: string; title: string; metric_value: string; year_label: string | null; category: string }>;
  orgNodes: Array<{ id: string; parent_id: string | null; name: string; role_title: string; department: string | null; linked_slug: string | null }>;
  globePins: GlobePin[];
}

function CountdownBadge({ targetIso, label }: { targetIso: string; label: string }) {
  const [cd, setCd] = useState(() => computeCountdown(targetIso));
  useEffect(() => {
    const id = setInterval(() => setCd(computeCountdown(targetIso)), 1000);
    return () => clearInterval(id);
  }, [targetIso]);
  if (cd.expired) return null;
  return (
    <span className="font-mono text-xs font-bold text-amber-200">
      {label}: {cd.days}d {cd.hours}h {cd.minutes}m {cd.seconds}s
    </span>
  );
}

const AVAIL_STYLE: Record<string, { label: string; cls: string }> = {
  available: { label: 'Available now', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' },
  busy: { label: 'Busy', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-200' },
  in_meeting: { label: 'In a meeting', cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200' },
  traveling: { label: 'Traveling', cls: 'border-purple-500/40 bg-purple-500/15 text-purple-200' },
  offline: { label: 'Offline', cls: 'border-zinc-700 bg-zinc-900 text-zinc-400' },
};

export function CardExperienceSections({
  slug,
  ownerName,
  data,
}: {
  slug: string;
  ownerName: string;
  data: PublicExperiencePayload;
}) {
  const [storyIdx, setStoryIdx] = useState<number | null>(null);
  const [panel, setPanel] = useState<'none' | 'handshake' | 'callback' | 'appreciate' | 'waitlist'>('none');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [votes, setVotes] = useState(data.votes);

  const availKey = String(data.meta?.availability_status ?? 'available');
  const avail = AVAIL_STYLE[availKey] ?? AVAIL_STYLE.available;
  const sigText = (data.meta?.signature_text as string | null) ?? ownerName;
  const sigStyle = (data.meta?.signature_style as 'script' | 'crest' | 'monogram' | undefined) ?? 'script';

  const submitPanel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    let url = '/api/handshakes';
    let body: Record<string, unknown> = { slug, visitorName: name, visitorPhone: phone, visitorEmail: email, note };
    if (panel === 'callback') {
      url = '/api/callbacks';
      body = { slug, visitorName: name, phone, preferredTime: email, topic: note };
    } else if (panel === 'appreciate') {
      url = '/api/appreciations';
      body = { slug, authorName: name, authorCompany: email, message: note, rating: 5 };
    } else if (panel === 'waitlist') {
      url = '/api/waitlist';
      body = { slug, productName: note || 'Upcoming launch', visitorName: name, phone, email };
    }
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      setFeedback(json.error || 'Could not submit.');
      return;
    }
    setFeedback(json.thankYouUrl ? `Done! View your thank-you card at ${json.thankYouUrl}` : json.message || 'Submitted! Thank you.');
    setName(''); setPhone(''); setEmail(''); setNote('');
  };

  return (
    <div className="space-y-5">
      {/* Live Availability + Identity Links (#56, #71, #86) */}
      <section className="rounded-[2rem] border border-amber-500/30 bg-zinc-950/85 p-4 shadow-xl backdrop-blur-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${avail.cls}`}>
            <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
            {avail.label}
            {data.meta?.availability_note ? ` · ${String(data.meta.availability_note)}` : ''}
          </span>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <Link href={`/passport/${slug}`} className="rounded-full border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 font-bold text-amber-200 hover:bg-amber-500/20">Passport</Link>
            <Link href={`/room/${slug}`} className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400">Waiting Room</Link>
            <Link href={`/support/${slug}`} className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400">Support</Link>
            <Link href={`/recap/${slug}`} className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-zinc-200 hover:border-amber-400">Recap</Link>
          </div>
        </div>

        {/* Deal Countdown Banner (#66) */}
        {data.activeDeal ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 to-yellow-600/10 px-4 py-2.5">
            <div>
              <p className="text-xs font-extrabold text-amber-200">
                <Timer className="mr-1 inline h-3.5 w-3.5" />
                {data.activeDeal.title} · {data.activeDeal.discount_label}
              </p>
              <CountdownBadge targetIso={data.activeDeal.expires_at} label="Ends in" />
            </div>
            {data.activeDeal.cta_url ? (
              <a href={data.activeDeal.cta_url} target="_blank" rel="noreferrer" className="rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-zinc-950">
                {data.activeDeal.cta_label || 'Claim Offer'}
              </a>
            ) : null}
          </div>
        ) : null}

        {/* Smart Interaction Quick Actions (#53, #57, #68, #73) */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
          <button type="button" onClick={() => setPanel(panel === 'handshake' ? 'none' : 'handshake')} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 font-bold text-amber-200">
            <Handshake className="h-4 w-4" /> Handshake
          </button>
          <button type="button" onClick={() => setPanel(panel === 'callback' ? 'none' : 'callback')} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 font-semibold text-zinc-200">
            <PhoneCall className="h-4 w-4 text-emerald-400" /> Callback
          </button>
          <button type="button" onClick={() => setPanel(panel === 'appreciate' ? 'none' : 'appreciate')} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 font-semibold text-zinc-200">
            <Heart className="h-4 w-4 text-rose-400" /> Appreciate
          </button>
          <button type="button" onClick={() => setPanel(panel === 'waitlist' ? 'none' : 'waitlist')} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 font-semibold text-zinc-200">
            <Clock className="h-4 w-4 text-cyan-400" /> Waitlist
          </button>
        </div>

        {panel !== 'none' ? (
          <form onSubmit={submitPanel} className="space-y-2 rounded-2xl border border-zinc-800 bg-black/60 p-3.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-amber-300">
              {panel === 'handshake' ? 'Offer Mutual Digital Handshake' : panel === 'callback' ? 'Request a Callback' : panel === 'appreciate' ? 'Write on the Appreciation Wall' : 'Join Product Waitlist'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
              <input required={panel === 'callback'} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone / WhatsApp" className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
            </div>
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder={panel === 'callback' ? 'Preferred time (e.g. Today 5 PM)' : panel === 'appreciate' ? 'Company (optional)' : 'Email (optional)'} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
            <textarea rows={2} required={panel === 'appreciate' || panel === 'waitlist'} value={note} onChange={(e) => setNote(e.target.value)} placeholder={panel === 'waitlist' ? 'Product name you want' : 'Short message…'} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white" />
            {feedback ? <p className="rounded-lg bg-emerald-500/15 p-2 text-emerald-200">{feedback}</p> : null}
            <button type="submit" className="w-full rounded-xl bg-amber-400 py-2 font-bold text-zinc-950">Send</button>
          </form>
        ) : null}
      </section>

      {/* Interactive Story Reels (#59) */}
      {data.stories.length > 0 ? (
        <section className="rounded-[2rem] border border-zinc-800/90 bg-zinc-900/75 p-4 shadow-xl">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3.5 w-3.5" /> Interactive Story
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {data.stories.map((s, idx) => (
              <button key={s.id} type="button" onClick={() => setStoryIdx(idx)} className="shrink-0 rounded-2xl border border-amber-500/40 bg-zinc-950 px-4 py-2.5 text-left text-xs hover:border-amber-300">
                <p className="font-bold text-white">{s.title}</p>
                {s.metric_highlight ? <p className="font-mono text-[11px] text-amber-300">{s.metric_highlight}</p> : null}
              </button>
            ))}
          </div>
          {storyIdx !== null ? (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-6">
              <div className="relative w-full max-w-sm rounded-3xl border border-amber-400/50 bg-zinc-950 p-6 text-center space-y-4">
                <button type="button" onClick={() => setStoryIdx(null)} className="absolute right-3 top-3 rounded-full bg-zinc-900 p-1.5 text-zinc-400" aria-label="Close story"><X className="h-4 w-4" /></button>
                <div className="flex gap-1">
                  {data.stories.map((_, i) => <div key={i} className={`h-1 flex-1 rounded-full ${i <= storyIdx ? 'bg-amber-400' : 'bg-zinc-800'}`} />)}
                </div>
                {data.stories[storyIdx].metric_highlight ? <p className="font-mono text-3xl font-extrabold text-amber-300">{data.stories[storyIdx].metric_highlight}</p> : null}
                <h3 className="text-xl font-bold text-white">{data.stories[storyIdx].title}</h3>
                <p className="text-sm text-zinc-300">{data.stories[storyIdx].caption}</p>
                <div className="flex justify-between pt-2 text-xs">
                  <button type="button" disabled={storyIdx === 0} onClick={() => setStoryIdx((i) => Math.max(0, (i ?? 0) - 1))} className="text-zinc-400 disabled:opacity-30">← Prev</button>
                  <button type="button" onClick={() => setStoryIdx((i) => ((i ?? 0) + 1 < data.stories.length ? (i ?? 0) + 1 : null))} className="font-bold text-amber-300">{storyIdx + 1 < data.stories.length ? 'Next →' : 'Done'}</button>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Company Milestone Countdown (#79) */}
      {data.milestones.length > 0 ? (
        <section className="rounded-[2rem] border border-amber-500/30 bg-zinc-950/80 p-4 space-y-2">
          {data.milestones.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div><p className="font-bold text-white">{m.title}</p>{m.description ? <p className="text-[11px] text-zinc-400">{m.description}</p> : null}</div>
              <CountdownBadge targetIso={m.target_at} label="T-minus" />
            </div>
          ))}
        </section>
      ) : null}

      {/* Achievements (#74) & Journey Timeline (#72) */}
      {data.achievements.length > 0 ? (
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {data.achievements.map((a) => (
            <div key={a.id} className="rounded-2xl border border-amber-500/30 bg-zinc-950/85 p-3.5 text-center">
              <Award className="mx-auto h-4 w-4 text-amber-400" />
              <p className="mt-1 font-mono text-xl font-extrabold text-amber-200">{a.metric_value}</p>
              <p className="text-[11px] text-zinc-300">{a.title}</p>
            </div>
          ))}
        </section>
      ) : null}

      {data.journey.length > 0 ? (
        <section className="rounded-[2rem] border border-zinc-800 bg-zinc-900/75 p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-300">Journey Timeline</h3>
          <ol className="space-y-3 border-l-2 border-amber-500/40 pl-4 text-xs">
            {data.journey.map((j) => (
              <li key={j.id}>
                <span className="font-mono font-bold text-amber-300">{j.year_label}</span> · <span className="font-bold text-white">{j.title}</span>
                {j.description ? <p className="mt-0.5 text-zinc-400">{j.description}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* Customer Appreciation Wall (#73) */}
      {data.appreciations.length > 0 ? (
        <section className="rounded-[2rem] border border-zinc-800 bg-zinc-900/75 p-5 space-y-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-300">Appreciation Wall</h3>
          <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
            {data.appreciations.map((a) => (
              <div key={a.id} className="rounded-2xl border border-amber-500/20 bg-zinc-950/80 p-3.5">
                <div className="flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: a.rating }).map((_, i) => <Star key={i} className="h-3 w-3 fill-current" />)}
                </div>
                <p className="mt-1.5 text-zinc-200">&ldquo;{a.message}&rdquo;</p>
                <p className="mt-2 font-semibold text-amber-200">— {a.author_name}{a.author_company ? `, ${a.author_company}` : ''}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Interactive Business Family Tree (#75) */}
      {data.orgNodes.length > 0 ? (
        <section className="rounded-[2rem] border border-zinc-800 bg-zinc-900/75 p-5 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-amber-300">
            <Network className="h-4 w-4" /> Team &amp; Business Family Tree
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 text-xs">
            {data.orgNodes.map((n) => (
              <div key={n.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3">
                <p className="font-bold text-white">{n.name}</p>
                <p className="text-amber-300">{n.role_title}{n.department ? ` · ${n.department}` : ''}</p>
                {n.linked_slug ? <Link href={`/c/${n.linked_slug}`} className="text-[11px] text-cyan-300 underline">View card →</Link> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Customer Requirement Voting (#64) */}
      {votes.length > 0 ? (
        <section className="rounded-[2rem] border border-zinc-800 bg-zinc-900/75 p-5 space-y-2.5 text-xs">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-amber-300">
            <Users className="h-4 w-4" /> Vote What We Build Next
          </h3>
          {votes.map((v) => (
            <div key={v.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2">
              <div><p className="font-bold text-white">{v.title}</p>{v.description ? <p className="text-[11px] text-zinc-400">{v.description}</p> : null}</div>
              <button
                type="button"
                onClick={async () => {
                  const res = await fetch('/api/votes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: v.id }) });
                  const json = await res.json();
                  if (json.ok) setVotes((prev) => prev.map((x) => (x.id === v.id ? { ...x, vote_count: json.voteCount } : x)));
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 font-mono font-bold text-amber-200"
              >
                <ThumbsUp className="h-3 w-3" /> {v.vote_count}
              </button>
            </div>
          ))}
        </section>
      ) : null}

      {/* 3D Personal Business Globe (#87) */}
      {data.globePins.length > 0 ? <BusinessGlobe3D pins={data.globePins} /> : null}

      {/* Custom Digital Signature (#77) */}
      <div className="pt-2 text-center">
        <SignatureAnimation text={sigText} style={sigStyle} />
      </div>
    </div>
  );
}
