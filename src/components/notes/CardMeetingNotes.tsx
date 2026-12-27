'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Cloud,
  LocateFixed,
  Lock,
  NotebookPen,
  RefreshCw,
} from 'lucide-react';
import { VoiceMicButton } from '@/components/ui/VoiceMicButton';

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved_cloud' | 'saved_local' | 'error';

export function CardMeetingNotes({
  slug,
  ownerName,
  businessName,
  signedIn = false,
}: {
  slug: string;
  ownerName: string;
  businessName?: string | null;
  signedIn?: boolean;
}) {
  const localKey = `velox_meeting_note_draft_${slug}`;
  const today = new Date().toISOString().slice(0, 10);

  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [eventName, setEventName] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [meetingDate, setMeetingDate] = useState(today);
  const [followUpDate, setFollowUpDate] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [savedTime, setSavedTime] = useState<string>('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);

  const contactLabel = businessName ? `${ownerName} (${businessName})` : ownerName;

  const persistNow = useCallback(
    async (payload: {
      id: string | null;
      eventName: string;
      locationLabel: string;
      lat: number | null;
      lng: number | null;
      meetingDate: string;
      followUpDate: string;
      noteBody: string;
    }) => {
      if (!payload.noteBody.trim() && !payload.eventName.trim() && !payload.id) return;

      if (!signedIn) {
        try {
          localStorage.setItem(localKey, JSON.stringify({ ...payload, savedAt: new Date().toISOString() }));
          setSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          setStatus('saved_local');
        } catch {
          setStatus('error');
        }
        return;
      }

      if (savingRef.current) return;
      savingRef.current = true;
      setStatus('saving');
      setErrMsg(null);
      try {
        const res = await fetch('/api/meeting-notes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: payload.id ?? undefined,
            cardSlug: slug,
            contactName: contactLabel.slice(0, 120),
            eventName: payload.eventName,
            locationLabel: payload.locationLabel,
            lat: payload.lat,
            lng: payload.lng,
            meetingDate: payload.meetingDate,
            followUpDate: payload.followUpDate,
            noteBody: payload.noteBody,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          setErrMsg(json.error || 'Auto-save failed.');
          setStatus('error');
          return;
        }
        if (json.note?.id) setNoteId(String(json.note.id));
        try {
          localStorage.removeItem(localKey);
        } catch {
          // ignore
        }
        setSavedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
        setStatus('saved_cloud');
      } catch {
        setErrMsg('Offline — could not sync to Supabase right now.');
        setStatus('error');
      } finally {
        savingRef.current = false;
      }
    },
    [signedIn, localKey, slug, contactLabel],
  );

  // Load existing note from Supabase (or local draft if signed out / syncing draft on login)
  useEffect(() => {
    if (loaded) return;
    let cancelled = false;

    const loadLocal = () => {
      try {
        const raw = localStorage.getItem(localKey);
        if (!raw) return null;
        return JSON.parse(raw) as {
          eventName?: string;
          locationLabel?: string;
          lat?: number | null;
          lng?: number | null;
          meetingDate?: string;
          followUpDate?: string;
          noteBody?: string;
        };
      } catch {
        return null;
      }
    };

    if (!signedIn) {
      const draft = loadLocal();
      if (draft && !cancelled) {
        if (draft.eventName) setEventName(draft.eventName);
        if (draft.locationLabel) setLocationLabel(draft.locationLabel);
        if (typeof draft.lat === 'number') setLat(draft.lat);
        if (typeof draft.lng === 'number') setLng(draft.lng);
        if (draft.meetingDate) setMeetingDate(draft.meetingDate);
        if (draft.followUpDate) setFollowUpDate(draft.followUpDate);
        if (draft.noteBody) setNoteBody(draft.noteBody);
        setStatus('saved_local');
        setOpen(true);
      }
      setLoaded(true);
      return;
    }

    fetch(`/api/meeting-notes?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return;
        const latest = json?.ok && Array.isArray(json.notes) ? json.notes[0] : null;
        if (latest) {
          setNoteId(String(latest.id));
          setEventName(latest.event_name ? String(latest.event_name) : '');
          setLocationLabel(latest.location_label ? String(latest.location_label) : '');
          setLat(typeof latest.lat === 'number' ? latest.lat : null);
          setLng(typeof latest.lng === 'number' ? latest.lng : null);
          setMeetingDate(latest.meeting_date ? String(latest.meeting_date) : today);
          setFollowUpDate(latest.follow_up_date ? String(latest.follow_up_date) : '');
          setNoteBody(String(latest.note_body ?? ''));
          setStatus('saved_cloud');
          setSavedTime(
            new Date(String(latest.updated_at)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          );
        } else {
          // If the user wrote a local draft before signing in, automatically migrate it to Supabase!
          const draft = loadLocal();
          if (draft && (draft.noteBody?.trim() || draft.eventName?.trim())) {
            const ev = draft.eventName ?? '';
            const loc = draft.locationLabel ?? '';
            const dLat = typeof draft.lat === 'number' ? draft.lat : null;
            const dLng = typeof draft.lng === 'number' ? draft.lng : null;
            const md = draft.meetingDate ?? today;
            const fd = draft.followUpDate ?? '';
            const nb = draft.noteBody ?? '';
            setEventName(ev);
            setLocationLabel(loc);
            setLat(dLat);
            setLng(dLng);
            setMeetingDate(md);
            setFollowUpDate(fd);
            setNoteBody(nb);
            setOpen(true);
            persistNow({ id: null, eventName: ev, locationLabel: loc, lat: dLat, lng: dLng, meetingDate: md, followUpDate: fd, noteBody: nb });
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [loaded, signedIn, slug, localKey, today, persistNow]);

  // Schedule debounced auto-save whenever any field changes after load
  const scheduleSave = (overrides?: Partial<{
    eventName: string;
    locationLabel: string;
    lat: number | null;
    lng: number | null;
    meetingDate: string;
    followUpDate: string;
    noteBody: string;
  }>) => {
    const next = {
      id: noteId,
      eventName: overrides?.eventName ?? eventName,
      locationLabel: overrides?.locationLabel ?? locationLabel,
      lat: overrides?.lat !== undefined ? overrides.lat : lat,
      lng: overrides?.lng !== undefined ? overrides.lng : lng,
      meetingDate: overrides?.meetingDate ?? meetingDate,
      followUpDate: overrides?.followUpDate ?? followUpDate,
      noteBody: overrides?.noteBody ?? noteBody,
    };
    setStatus('dirty');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      persistNow(next);
    }, 750);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const stampLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrMsg('GPS is not supported in this browser.');
      return;
    }
    setGpsBusy(true);
    setErrMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsBusy(false);
        const la = Math.round(pos.coords.latitude * 1e5) / 1e5;
        const ln = Math.round(pos.coords.longitude * 1e5) / 1e5;
        const label = locationLabel.trim() || `GPS ${la.toFixed(4)}, ${ln.toFixed(4)}`;
        setLat(la);
        setLng(ln);
        setLocationLabel(label);
        scheduleSave({ lat: la, lng: ln, locationLabel: label });
      },
      () => {
        setGpsBusy(false);
        setErrMsg('Allow location permission to stamp where you met.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const statusBadge = () => {
    if (status === 'saving') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
          <RefreshCw className="h-3 w-3 animate-spin" /> Saving to Supabase…
        </span>
      );
    }
    if (status === 'saved_cloud') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
          <Cloud className="h-3 w-3" /> Saved to Supabase{savedTime ? ` · ${savedTime}` : ''}
        </span>
      );
    }
    if (status === 'saved_local') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
          <CheckCircle2 className="h-3 w-3" /> Saved on device (sign in to sync)
        </span>
      );
    }
    if (status === 'dirty') {
      return <span className="text-[10px] font-semibold text-zinc-400">Typing… auto-save pending</span>;
    }
    if (status === 'error') {
      return <span className="text-[10px] font-bold text-rose-300">Save failed — retrying on edit</span>;
    }
    return null;
  };

  return (
    <section className="rounded-[2rem] border border-amber-500/30 bg-zinc-950/85 p-4 shadow-xl backdrop-blur-md space-y-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
            <NotebookPen className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-white">Meeting &amp; Event Notes</h2>
            <p className="text-[11px] text-zinc-400">
              Auto-saves privately as you type {noteBody ? '• Note saved' : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-extrabold text-amber-200 hover:bg-amber-500/25"
        >
          {open ? 'Hide Notes' : noteBody || eventName ? 'Open My Note' : '+ Add Note'}
        </button>
      </div>

      {open ? (
        <div className="space-y-3 rounded-2xl border border-zinc-800 bg-black/75 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
              <Lock className="h-3 w-3 text-emerald-400" />
              {signedIn ? (
                <>Private note synced to <strong>Supabase</strong> (only you can see it)</>
              ) : (
                <>
                  Draft saved on this phone.{' '}
                  <Link href={`/login?next=${encodeURIComponent(`/c/${slug}`)}`} className="font-bold text-amber-300 underline">
                    Sign in
                  </Link>{' '}
                  to auto-sync to Supabase.
                </>
              )}
            </span>
            {statusBadge()}
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={eventName}
              onChange={(e) => {
                setEventName(e.target.value);
                scheduleSave({ eventName: e.target.value });
              }}
              onBlur={() => persistNow({ id: noteId, eventName, locationLabel, lat, lng, meetingDate, followUpDate, noteBody })}
              placeholder="Event or meeting (e.g. Chennai Startup Expo)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
            <div className="flex gap-1.5">
              <input
                value={locationLabel}
                onChange={(e) => {
                  setLocationLabel(e.target.value);
                  scheduleSave({ locationLabel: e.target.value });
                }}
                onBlur={() => persistNow({ id: noteId, eventName, locationLabel, lat, lng, meetingDate, followUpDate, noteBody })}
                placeholder="Venue / city"
                className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-amber-400"
              />
              <button
                type="button"
                disabled={gpsBusy}
                onClick={stampLocation}
                title="Stamp current GPS"
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-emerald-300 hover:bg-emerald-500/20"
              >
                <LocateFixed className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="space-y-1 text-[10px] font-semibold uppercase text-zinc-400">
              Meeting Date
              <input
                type="date"
                value={meetingDate}
                onChange={(e) => {
                  setMeetingDate(e.target.value);
                  scheduleSave({ meetingDate: e.target.value });
                }}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs normal-case text-white outline-none focus:border-amber-400"
              />
            </label>
            <label className="space-y-1 text-[10px] font-semibold uppercase text-zinc-400">
              Follow-up Date (optional)
              <input
                type="date"
                value={followUpDate}
                onChange={(e) => {
                  setFollowUpDate(e.target.value);
                  scheduleSave({ followUpDate: e.target.value });
                }}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs normal-case text-white outline-none focus:border-amber-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase text-zinc-400">Notes</span>
            <VoiceMicButton
              label="Voice Note"
              onTranscript={(text) => {
                const updated = noteBody ? `${noteBody.trimEnd()} ${text}` : text;
                setNoteBody(updated);
                scheduleSave({ noteBody: updated });
              }}
            />
          </div>

          <textarea
            rows={4}
            value={noteBody}
            onChange={(e) => {
              setNoteBody(e.target.value);
              scheduleSave({ noteBody: e.target.value });
            }}
            onBlur={() => persistNow({ id: noteId, eventName, locationLabel, lat, lng, meetingDate, followUpDate, noteBody })}
            placeholder={`Write or speak key points from meeting ${ownerName} — pricing discussed, commitments, next steps… (auto-saves automatically)`}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs leading-relaxed text-white outline-none focus:border-amber-400"
          />

          {errMsg ? <p className="text-[11px] text-rose-300">{errMsg}</p> : null}

          {signedIn ? (
            <div className="flex justify-end">
              <Link href="/dashboard?tab=notes" className="text-[11px] font-semibold text-amber-300 hover:underline">
                View all my meeting notes →
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
