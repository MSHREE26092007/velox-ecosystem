'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  LocateFixed,
  MapPin,
  NotebookPen,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { buildGoogleMapsUrl } from '@/lib/location/geo';
import type { MeetingNoteRecord } from '@/lib/platform/meeting-notes';
import { VoiceMicButton } from '@/components/ui/VoiceMicButton';
import { formatDate } from '@/lib/format';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export function MeetingNotesPanel({
  initialNotes,
}: {
  initialNotes: MeetingNoteRecord[];
}) {
  const [notes, setNotes] = useState<MeetingNoteRecord[]>(initialNotes);
  const [selectedId, setSelectedId] = useState<string | null>(initialNotes[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pinned' | 'followup'>('all');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastSaved, setLastSaved] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  // Optional A->Z contact picker when typing contact name
  const [suggestions, setSuggestions] = useState<
    Array<{ id: string; name: string; company: string | null; slug: string | null; category: string }>
  >([]);
  const [showPicker, setShowPicker] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = notes.find((n) => n.id === selectedId) ?? null;

  useEffect(() => {
    if (!showPicker || !active) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ q: active.contact_name.trim(), category: 'all' });
      fetch(`/api/contacts/search?${qs.toString()}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json?.ok && Array.isArray(json.results)) setSuggestions(json.results);
        })
        .catch(() => undefined);
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [showPicker, active?.contact_name]);

  const persistNote = useCallback(async (note: MeetingNoteRecord) => {
    setSaveState('saving');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/meeting-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: note.id.startsWith('tmp-') ? undefined : note.id,
          cardSlug: note.card_slug ?? '',
          contactName: note.contact_name.trim() || 'General Meeting',
          eventName: note.event_name ?? '',
          locationLabel: note.location_label ?? '',
          lat: note.lat,
          lng: note.lng,
          noteBody: note.note_body,
          meetingDate: note.meeting_date ?? '',
          followUpDate: note.follow_up_date ?? '',
          followUpDone: note.follow_up_done,
          isPinned: note.is_pinned,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setSaveState('error');
        setErrorMsg(json.error || 'Auto-save failed.');
        return;
      }
      const saved = json.note as MeetingNoteRecord;
      setNotes((prev) => prev.map((n) => (n.id === note.id ? saved : n)));
      if (note.id.startsWith('tmp-')) setSelectedId(saved.id);
      setSaveState('saved');
      setLastSaved(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch {
      setSaveState('error');
      setErrorMsg('Network issue — will retry when you edit.');
    }
  }, []);

  const updateActive = (patch: Partial<MeetingNoteRecord>, immediate = false) => {
    if (!active) return;
    const updated: MeetingNoteRecord = {
      ...active,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    setNotes((prev) => prev.map((n) => (n.id === active.id ? updated : n)));
    if (timerRef.current) clearTimeout(timerRef.current);
    if (immediate) {
      persistNote(updated);
    } else {
      setSaveState('saving');
      timerRef.current = setTimeout(() => persistNote(updated), 700);
    }
  };

  const createNote = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const res = await fetch('/api/meeting-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contactName: 'New Meeting / Event',
        eventName: '',
        noteBody: '',
        meetingDate: today,
      }),
    });
    const json = await res.json();
    if (res.ok && json.ok && json.note) {
      const created = json.note as MeetingNoteRecord;
      setNotes((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setSaveState('saved');
      setLastSaved(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } else {
      setErrorMsg(json.error || 'Could not create note.');
    }
  };

  const deleteNote = async (id: string) => {
    setNotes((prev) => {
      const next = prev.filter((n) => n.id !== id);
      if (selectedId === id) setSelectedId(next[0]?.id ?? null);
      return next;
    });
    await fetch(`/api/meeting-notes?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
  };

  const stampGps = () => {
    if (!active || typeof navigator === 'undefined' || !navigator.geolocation) return;
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        const la = Math.round(pos.coords.latitude * 1e5) / 1e5;
        const ln = Math.round(pos.coords.longitude * 1e5) / 1e5;
        updateActive(
          {
            lat: la,
            lng: ln,
            location_label: active.location_label?.trim() || `GPS ${la.toFixed(4)}, ${ln.toFixed(4)}`,
          },
          true,
        );
      },
      () => {
        setGpsBusy(false);
        setErrorMsg('Allow location permission to stamp GPS venue.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const visibleNotes = notes.filter((n) => {
    if (filter === 'pinned' && !n.is_pinned) return false;
    if (filter === 'followup' && (!n.follow_up_date || n.follow_up_done)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      n.contact_name.toLowerCase().includes(q) ||
      (n.event_name ?? '').toLowerCase().includes(q) ||
      (n.location_label ?? '').toLowerCase().includes(q) ||
      n.note_body.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-500/30 bg-zinc-900/80 p-5 shadow-xl">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
            <NotebookPen className="h-5 w-5 text-amber-300" />
            Meeting &amp; Event Notes
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Every note you write here or on a tapped NFC card auto-saves privately into your{' '}
            <strong className="text-emerald-300">Supabase</strong> database (<code className="text-zinc-300">meeting_notes</code>).
          </p>
        </div>
        <button
          type="button"
          onClick={createNote}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300"
        >
          <Plus className="h-4 w-4" /> New Meeting / Event Note
        </button>
      </section>

      <div className="grid gap-4 lg:grid-cols-[310px_1fr]">
        {/* Left: List */}
        <aside className="flex max-h-[70vh] flex-col overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-900/80 shadow-xl">
          <div className="space-y-2 border-b border-zinc-800 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search person, event, venue…"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 py-2 pl-8 pr-3 text-xs text-white outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex gap-1 text-[11px] font-semibold">
              {([
                { id: 'all', label: `All (${notes.length})` },
                { id: 'pinned', label: 'Pinned' },
                { id: 'followup', label: 'Follow-ups' },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`flex-1 rounded-lg py-1.5 transition ${
                    filter === f.id ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-950 text-zinc-400 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/70">
            {visibleNotes.length === 0 ? (
              <p className="p-5 text-center text-xs text-zinc-500">
                No notes match yet. Tap <strong>New Meeting / Event Note</strong> or add one while tapping any NFC card.
              </p>
            ) : (
              visibleNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(n.id);
                    setSaveState('idle');
                  }}
                  className={`block w-full px-4 py-3 text-left transition ${
                    selectedId === n.id ? 'bg-amber-500/15' : 'hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-xs font-bold text-white">
                      {n.is_pinned ? '📌 ' : ''}
                      {n.contact_name}
                    </p>
                    <span className="shrink-0 text-[10px] text-zinc-500">
                      {n.meeting_date || formatDate(n.updated_at)}
                    </span>
                  </div>
                  {n.event_name ? <p className="truncate text-[11px] font-semibold text-amber-300">{n.event_name}</p> : null}
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-400">{n.note_body || 'Empty note…'}</p>
                  {n.follow_up_date && !n.follow_up_done ? (
                    <span className="mt-1 inline-block rounded-full bg-cyan-500/15 px-2 py-0.5 text-[9px] font-bold text-cyan-300">
                      Follow up {n.follow_up_date}
                    </span>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right: Auto-saving editor */}
        <section className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 shadow-xl space-y-4">
          {!active ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center text-center">
              <NotebookPen className="h-10 w-10 text-zinc-600" />
              <p className="mt-2 text-sm font-bold text-white">Select or create a meeting note</p>
              <p className="mt-1 text-xs text-zinc-400">Everything auto-saves directly to Supabase as you type.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {saveState === 'saving' ? (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Saving to Supabase…
                    </span>
                  ) : saveState === 'error' ? (
                    <span className="font-bold text-rose-300">{errorMsg || 'Save failed'}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                      <Cloud className="h-3.5 w-3.5" />
                      Saved in Supabase{lastSaved ? ` · ${lastSaved}` : ''}
                    </span>
                  )}
                  {active.card_slug ? (
                    <Link
                      href={`/c/${active.card_slug}`}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200 hover:border-amber-400"
                    >
                      <ExternalLink className="h-3 w-3" /> /c/{active.card_slug}
                    </Link>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => updateActive({ is_pinned: !active.is_pinned }, true)}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-semibold ${
                      active.is_pinned
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    <Pin className="h-3.5 w-3.5" /> {active.is_pinned ? 'Pinned' : 'Pin'}
                  </button>
                  {active.follow_up_date ? (
                    <button
                      type="button"
                      onClick={() => updateActive({ follow_up_done: !active.follow_up_done }, true)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-semibold ${
                        active.follow_up_done
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> {active.follow_up_done ? 'Followed up' : 'Mark done'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => deleteNote(active.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 font-semibold text-rose-200 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="relative">
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                    Who You Met / Title (type A–Z to pick)
                  </label>
                  <input
                    value={active.contact_name}
                    onFocus={() => setShowPicker(true)}
                    onBlur={() => setTimeout(() => setShowPicker(false), 180)}
                    onChange={(e) => {
                      updateActive({ contact_name: e.target.value });
                      setShowPicker(true);
                    }}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-white outline-none focus:border-amber-400"
                  />
                  {showPicker && suggestions.length > 0 ? (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-44 overflow-y-auto rounded-xl border border-amber-500/40 bg-zinc-950 shadow-2xl">
                      {suggestions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(ev) => {
                            ev.preventDefault();
                            const realSlug =
                              c.slug && !/^(vcf|hs|conn)-/.test(c.slug) ? c.slug : null;
                            updateActive(
                              {
                                contact_name: c.company ? `${c.name} (${c.company})` : c.name,
                                card_slug: realSlug || active.card_slug,
                              },
                              true,
                            );
                            setShowPicker(false);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-amber-500/15"
                        >
                          <span className="truncate font-semibold text-white">{c.name}</span>
                          <span className="ml-2 text-[10px] uppercase text-amber-300">{c.category}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                    Event / Conference Name
                  </label>
                  <input
                    value={active.event_name ?? ''}
                    onChange={(e) => updateActive({ event_name: e.target.value })}
                    placeholder="e.g. Chennai Startup Expo 2026"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                    Venue / Location
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={active.location_label ?? ''}
                      onChange={(e) => updateActive({ location_label: e.target.value })}
                      placeholder="Where did you tap the card?"
                      className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={gpsBusy}
                      onClick={stampGps}
                      title="Stamp current GPS location"
                      className="inline-flex shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <LocateFixed className="h-4 w-4" />
                    </button>
                  </div>
                  {active.lat != null && active.lng != null ? (
                    <a
                      href={buildGoogleMapsUrl(active.lat, active.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 hover:underline"
                    >
                      <MapPin className="h-3 w-3" /> Open stamped location in Google Maps
                    </a>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                      Meeting Date
                    </label>
                    <input
                      type="date"
                      value={active.meeting_date ?? ''}
                      onChange={(e) => updateActive({ meeting_date: e.target.value }, true)}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                      Follow-up Date
                    </label>
                    <input
                      type="date"
                      value={active.follow_up_date ?? ''}
                      onChange={(e) => updateActive({ follow_up_date: e.target.value }, true)}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-[10px] font-semibold uppercase text-zinc-400">
                    Meeting / Event Notes (auto-saves automatically)
                  </label>
                  <VoiceMicButton
                    label="Dictate Notes"
                    onTranscript={(text) => {
                      const updated = active.note_body ? `${active.note_body.trimEnd()} ${text}` : text;
                      updateActive({ note_body: updated });
                    }}
                  />
                </div>
                <textarea
                  rows={10}
                  value={active.note_body}
                  onChange={(e) => updateActive({ note_body: e.target.value })}
                  onBlur={() => persistNote(active)}
                  placeholder="Write or speak takeaways, deal sizes, commitments, referrals, or next steps…"
                  className="w-full rounded-2xl border border-zinc-700 bg-zinc-950 p-4 text-sm leading-relaxed text-white outline-none focus:border-amber-400"
                />
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
