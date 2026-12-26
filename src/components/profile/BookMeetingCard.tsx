'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock } from 'lucide-react';

function formatSlotIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

export function BookMeetingCard({ slug, ownerName }: { slug: string; ownerName: string }) {
  const [enabled, setEnabled] = useState(false);
  const [slotMinutes, setSlotMinutes] = useState(30);
  const [meetingNote, setMeetingNote] = useState<string | null>(null);
  const [slots, setSlots] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('');
  const [consent, setConsent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/public/bookings/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.ok) return;
        setEnabled(Boolean(data.enabled));
        setSlotMinutes(data.slotMinutes ?? 30);
        setMeetingNote(data.meetingNote ?? null);
        setSlots(Array.isArray(data.slots) ? data.slots : []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [slug]);

  if (!enabled || slots.length === 0) return null;

  return (
    <section
      aria-labelledby="book-meeting-heading"
      className="rounded-[2rem] border border-cyan-500/35 bg-zinc-900/80 p-5 shadow-2xl backdrop-blur-md sm:p-6"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
          <CalendarDays className="h-6 w-6" />
        </span>
        <div>
          <h2 id="book-meeting-heading" className="text-lg font-extrabold text-white">
            Book a Meeting
          </h2>
          <p className="text-xs text-zinc-400">
            {slotMinutes}-min slot with {ownerName} (IST){meetingNote ? ` · ${meetingNote}` : ''}
          </p>
        </div>
      </div>

      {done ? (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div>
            <p className="font-bold text-white">Meeting requested!</p>
            <p className="mt-0.5">Slot: {formatSlotIst(done)} IST. {ownerName} will confirm shortly.</p>
          </div>
        </div>
      ) : (
        <form
          className="mt-4 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!selected) {
              setError('Select a time slot first.');
              return;
            }
            setError(null);
            setSubmitting(true);
            try {
              const res = await fetch(`/api/public/bookings/${encodeURIComponent(slug)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  visitorName: name,
                  visitorPhone: phone,
                  visitorEmail: email,
                  topic,
                  scheduledStart: selected,
                  consent,
                }),
              });
              const data = await res.json();
              if (!res.ok || !data.ok) {
                setError(data.error || 'Could not book slot.');
                return;
              }
              setDone(selected);
              setSlots((prev) => prev.filter((s) => s !== selected));
            } catch {
              setError('Network error. Please try again.');
            } finally {
              setSubmitting(false);
            }
          }}
        >
          <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto pr-1">
            {slots.slice(0, 12).map((iso) => {
              const active = selected === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelected(iso)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/20 text-white'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-cyan-500/50'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 text-cyan-400" />
                  {formatSlotIst(iso)}
                </button>
              );
            })}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Your name *"
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-500"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              type="tel"
              placeholder="Phone / WhatsApp *"
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-500"
            />
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="Email (optional)"
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-500"
            />
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Meeting topic (optional)"
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-cyan-500"
            />
          </div>
          <label className="flex items-start gap-2 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-zinc-600"
            />
            <span>I consent to sharing my contact details to confirm this appointment.</span>
          </label>
          {error ? <p className="text-xs text-red-300">{error}</p> : null}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-cyan-400 px-4 py-3 text-sm font-extrabold text-zinc-950 transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {submitting ? 'Booking…' : 'Confirm Meeting Request'}
          </button>
        </form>
      )}
    </section>
  );
}
