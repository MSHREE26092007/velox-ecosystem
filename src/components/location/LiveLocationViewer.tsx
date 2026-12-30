'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  Navigation,
  Phone,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  buildOsmEmbedUrl,
  buildWhatsAppLocationShareUrl,
  formatSpeedKmh,
} from '@/lib/location/geo';
import { formatDateTime } from '@/lib/format';

interface LiveShareState {
  token: string;
  senderName: string;
  senderPhone: string | null;
  label: string;
  note: string | null;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  is_live_stream: boolean;
  last_updated_at: string;
  updates_count: number;
  arrived: boolean;
  speed_mps: number | null;
  expires_at: string | null;
  active: boolean;
}

export function LiveLocationViewer({
  initial,
  shareUrl,
  target,
}: {
  initial: LiveShareState;
  shareUrl: string;
  target: { slug: string; fullName: string } | null;
}) {
  const [state, setState] = useState(initial);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!state.active || !state.is_live_stream) return;
    const poll = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      const res = await fetch(`/api/location-shares/${encodeURIComponent(state.token)}`, {
        cache: 'no-store',
      }).catch(() => null);
      if (!res || !res.ok) return;
      const json = await res.json();
      if (json?.ok) {
        setState((prev) => ({
          ...prev,
          active: Boolean(json.active),
          lat: Number(json.lat),
          lng: Number(json.lng),
          accuracy_m: json.accuracy_m ?? prev.accuracy_m,
          is_live_stream: Boolean(json.is_live_stream),
          last_updated_at: String(json.last_updated_at ?? prev.last_updated_at),
          updates_count: Number(json.updates_count ?? prev.updates_count),
          arrived: Boolean(json.arrived),
          speed_mps: json.speed_mps ?? null,
        }));
      }
    }, 10_000);
    return () => clearInterval(poll);
  }, [state.active, state.is_live_stream, state.token]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  if (!state.active) {
    return (
      <div className="space-y-3 rounded-3xl border border-amber-500/40 bg-zinc-900 p-6">
        <div className="flex items-center gap-2 text-amber-300">
          <ShieldAlert className="h-5 w-5" />
          <h1 className="text-lg font-bold">This location share has ended</h1>
        </div>
        <p className="text-sm text-zinc-300">
          <strong>{state.senderName}</strong> stopped sharing or this link expired for privacy.
        </p>
        {target ? (
          <Link
            href={`/c/${target.slug}`}
            className="inline-flex rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950"
          >
            Open {target.fullName}&apos;s Card
          </Link>
        ) : null}
      </div>
    );
  }

  const gUrl = buildGoogleMapsUrl(state.lat, state.lng);
  const aUrl = buildAppleMapsUrl(state.lat, state.lng, state.label);
  const waUrl = buildWhatsAppLocationShareUrl({
    senderName: state.senderName,
    label: state.label,
    shareUrl,
    mapsUrl: gUrl,
    note: state.note,
  });
  const speed = formatSpeedKmh(state.speed_mps);
  const secsAgo = Math.max(0, Math.floor((Date.now() - Date.parse(state.last_updated_at)) / 1000));
  void tick;

  return (
    <div className="space-y-4 rounded-3xl border border-emerald-500/35 bg-zinc-900/90 p-5 shadow-2xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                state.is_live_stream
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {state.is_live_stream ? (
                <>
                  <Radio className="h-3 w-3 animate-pulse" />
                  Continuous Live Stream
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Share
                </>
              )}
            </span>
            {state.arrived ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-extrabold text-zinc-950">
                <CheckCircle2 className="h-3 w-3" /> Arrived!
              </span>
            ) : null}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-white">{state.label}</h1>
          <p className="text-sm text-zinc-300">
            Shared by <strong className="text-white">{state.senderName}</strong>
            {target ? (
              <>
                {' '}with{' '}
                <Link href={`/c/${target.slug}`} className="font-semibold text-amber-300 underline">
                  {target.fullName}
                </Link>
              </>
            ) : null}
          </p>
          {state.note ? <p className="mt-1 text-sm text-zinc-400">{state.note}</p> : null}
        </div>
        <div className="text-right text-[11px] text-zinc-400 space-y-0.5">
          <p className="font-mono text-zinc-200">
            {state.lat.toFixed(5)}, {state.lng.toFixed(5)}
          </p>
          {state.accuracy_m ? <p>±{Math.round(state.accuracy_m)} m accuracy</p> : null}
          {speed ? <p className="font-semibold text-cyan-300">Moving · {speed}</p> : null}
          {state.is_live_stream ? (
            <p className="text-emerald-300">
              Updated {secsAgo < 60 ? `${secsAgo}s` : `${Math.floor(secsAgo / 60)}m`} ago · #{state.updates_count}
            </p>
          ) : null}
          {state.expires_at ? (
            <p className="inline-flex items-center gap-1 text-amber-300">
              <Clock className="h-3 w-3" />
              Until {formatDateTime(state.expires_at)}
            </p>
          ) : (
            <p className="text-emerald-300">Active until stopped</p>
          )}
        </div>
      </div>

      <iframe
        key={`${state.lat.toFixed(4)}-${state.lng.toFixed(4)}`}
        title={`Map for ${state.label}`}
        src={buildOsmEmbedUrl(state.lat, state.lng)}
        className="h-80 w-full rounded-2xl border border-zinc-800 bg-zinc-950"
      />

      <div className="flex flex-wrap gap-2.5 text-xs font-bold">
        <a
          href={gUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-zinc-950 hover:bg-emerald-400"
        >
          <Navigation className="h-4 w-4" /> Navigate in Google Maps
        </a>
        <a
          href={aUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-zinc-200 hover:border-amber-400"
        >
          <ExternalLink className="h-4 w-4" /> Apple Maps
        </a>
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366]/50 bg-[#25D366]/15 px-4 py-2.5 text-[#4ade80]"
        >
          <MessageCircle className="h-4 w-4" /> Forward on WhatsApp
        </a>
        {state.senderPhone ? (
          <a
            href={`tel:${state.senderPhone.replace(/[^+\d]/g, '')}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-zinc-200 hover:border-emerald-400"
          >
            <Phone className="h-4 w-4" /> Call {state.senderName}
          </a>
        ) : null}
      </div>

      <div className="border-t border-zinc-800 pt-3 text-[11px] text-zinc-500">
        Map data © OpenStreetMap contributors. {state.is_live_stream ? 'Auto-refreshes every 10s while tab is open.' : 'Coordinates are only captured after explicit consent.'}
      </div>
    </div>
  );
}
