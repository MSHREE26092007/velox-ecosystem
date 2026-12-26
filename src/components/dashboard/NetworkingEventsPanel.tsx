'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { CalendarDays, Sparkles, Users } from 'lucide-react';
import { createEventAction, joinEventAction } from '@/app/dashboard/growth-actions';
import { Notice } from '@/components/ui/form';

interface EventItem {
  id: string;
  title: string;
  city: string | null;
  industry_focus: string | null;
  starts_at: string | null;
  attendeeCount: number;
  joined: boolean;
  matches: Array<{
    tenant_id: string;
    full_name: string;
    business_name: string | null;
    slug: string;
    goal: string | null;
    score: number;
    reasons: string[];
  }>;
}

export function NetworkingEventsPanel({ initialEvents }: { initialEvents: EventItem[] }) {
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('');
  const [industry, setIndustry] = useState('');
  const [goal, setGoal] = useState('networking');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <CalendarDays className="h-5 w-5 text-emerald-400" />
          Host a Networking Event
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Members who check into an event are matched automatically using real industry, city, and goal compatibility scores.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title (e.g. Chennai Founders Meetup)"
            className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
          />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City"
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
          />
          <input
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="Industry focus"
            className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
          />
        </div>
        <button
          type="button"
          disabled={pending || title.trim().length < 2}
          onClick={() =>
            startTransition(async () => {
              const res = await createEventAction({ title, city, industryFocus: industry });
              if (res.ok) {
                setTitle('');
                setCity('');
                setIndustry('');
                setNotice({ tone: 'success', text: 'Event created! Refresh to see attendee matches.' });
                window.location.reload();
              } else {
                setNotice({ tone: 'error', text: res.error });
              }
            })
          }
          className="mt-3 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950 disabled:opacity-50"
        >
          Create event
        </button>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-5 w-5 text-cyan-400" />
            Active Events &amp; Smart Matchmaking
          </h2>
          <select
            aria-label="Your event goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-white"
          >
            <option value="networking">Goal: Networking</option>
            <option value="buying">Goal: Buying / Sourcing</option>
            <option value="selling">Goal: Selling / Supplying</option>
            <option value="investing">Goal: Investing</option>
            <option value="fundraising">Goal: Fundraising</option>
            <option value="hiring">Goal: Hiring</option>
          </select>
        </div>

        {initialEvents.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-400">
            No events yet. Host the first meetup above to unlock compatibility matchmaking.
          </div>
        ) : (
          initialEvents.map((ev) => (
            <article key={ev.id} className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-white">{ev.title}</h3>
                  <p className="text-xs text-zinc-400">
                    {[ev.city, ev.industry_focus, `${ev.attendeeCount} attendees`].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const res = await joinEventAction({ eventId: ev.id, goal });
                      if (res.ok) window.location.reload();
                      else setNotice({ tone: 'error', text: res.error });
                    })
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-bold ${
                    ev.joined ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200' : 'bg-cyan-500 text-zinc-950'
                  }`}
                >
                  {ev.joined ? `Update goal (${goal})` : 'Join event'}
                </button>
              </div>

              {ev.matches.length > 0 ? (
                <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {ev.matches.map((m) => (
                    <div key={m.tenant_id} className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-white">{m.full_name}</p>
                          <p className="text-[11px] text-zinc-400">{m.business_name || m.goal || 'Member'}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                          <Sparkles className="h-3 w-3" />
                          {m.score}%
                        </span>
                      </div>
                      {m.reasons.length > 0 ? (
                        <p className="mt-1.5 text-[11px] text-zinc-500">{m.reasons.slice(0, 2).join(' · ')}</p>
                      ) : null}
                      {m.slug ? (
                        <Link href={`/c/${m.slug}`} className="mt-2 inline-block font-semibold text-cyan-300 underline">
                          Open card →
                        </Link>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}
