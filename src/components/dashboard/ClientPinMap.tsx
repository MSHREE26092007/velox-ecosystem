'use client';

import { useMemo, useState } from 'react';
import { MapPin, Navigation, Route, Radio } from 'lucide-react';
import {
  buildGoogleMapsMultiStopRouteUrl,
  buildOsmEmbedUrl,
  distanceKm,
  formatDistanceLabel,
  isLocationActive,
  projectPinsToPercent,
} from '@/lib/location/geo';

export interface PinMapEntry {
  id: string;
  sender_name: string;
  label: string;
  lat: number;
  lng: number;
  is_active: boolean;
  expires_at: string | null;
  is_live_stream?: boolean;
  arrived?: boolean;
}

export function ClientPinMap({
  pins,
  myCoords,
}: {
  pins: PinMapEntry[];
  myCoords: { lat: number; lng: number } | null;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(pins[0]?.id ?? null);
  const [routeIds, setRouteIds] = useState<string[]>([]);

  const points = useMemo(() => {
    const list = pins.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng }));
    if (myCoords) list.push({ id: '__me__', lat: myCoords.lat, lng: myCoords.lng });
    return list;
  }, [pins, myCoords]);

  const projected = useMemo(() => projectPinsToPercent(points), [points]);
  const selectedPin = pins.find((p) => p.id === selectedId) ?? pins[0] ?? null;

  const toggleRouteStop = (id: string) => {
    setRouteIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const multiStopUrl = useMemo(() => {
    const stops = routeIds
      .map((id) => pins.find((p) => p.id === id))
      .filter((p): p is PinMapEntry => Boolean(p))
      .map((p) => ({ lat: p.lat, lng: p.lng }));
    return buildGoogleMapsMultiStopRouteUrl(stops, myCoords);
  }, [routeIds, pins, myCoords]);

  if (pins.length === 0) return null;

  return (
    <section className="space-y-4 rounded-3xl border border-amber-500/30 bg-zinc-900/80 p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Route className="h-4 w-4 text-amber-300" />
            Client Pin Map &amp; Multi-Stop Route
          </h2>
          <p className="text-xs text-zinc-400">
            Click any pin to inspect it. Select up to 5 stops to launch a multi-stop driving route in Google Maps.
          </p>
        </div>
        {multiStopUrl ? (
          <a
            href={multiStopUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-zinc-950 hover:bg-amber-300"
          >
            <Navigation className="h-3.5 w-3.5" />
            Open {routeIds.length}-Stop Route
          </a>
        ) : (
          <span className="text-[11px] text-zinc-500">Pick pins below to build a route</span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        {/* Relative geo-projected interactive radar */}
        <div className="relative h-64 overflow-hidden rounded-2xl border border-zinc-800 bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.08),rgba(9,9,11,0.98))]">
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(63,63,70,0.18)_1px,transparent_1px),linear-gradient(to_bottom,rgba(63,63,70,0.18)_1px,transparent_1px)] bg-[size:25%_25%]" />
          <div className="pointer-events-none absolute left-3 top-2.5 flex flex-wrap gap-2 text-[10px] text-zinc-400">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> You</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Client</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-300" /> Live Stream</span>
          </div>

          {myCoords && projected.has('__me__') ? (
            <div
              style={{ left: `${projected.get('__me__')!.x}%`, top: `${projected.get('__me__')!.y}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
              title="Your current location"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[9px] font-black text-zinc-950 shadow-lg">
                Y
              </span>
            </div>
          ) : null}

          {pins.map((p) => {
            const pos = projected.get(p.id);
            if (!pos) return null;
            const live = Boolean(p.is_live_stream && isLocationActive(p));
            const routeIdx = routeIds.indexOf(p.id);
            const selected = selectedPin?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 transition ${
                  selected ? 'z-30 scale-125' : 'z-20 hover:scale-110'
                }`}
                title={`${p.sender_name} — ${p.label}`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-extrabold shadow-xl ${
                    routeIdx >= 0
                      ? 'border-white bg-amber-400 text-zinc-950'
                      : live
                        ? 'border-cyan-100 bg-cyan-400 text-zinc-950 animate-pulse'
                        : 'border-amber-200 bg-amber-500/90 text-zinc-950'
                  }`}
                >
                  {routeIdx >= 0 ? routeIdx + 1 : live ? <Radio className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected pin preview */}
        {selectedPin ? (
          <div className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">{selectedPin.sender_name}</p>
                <p className="truncate text-xs text-amber-300">
                  {selectedPin.label}
                  {myCoords ? ` · ${formatDistanceLabel(distanceKm(myCoords.lat, myCoords.lng, selectedPin.lat, selectedPin.lng))}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleRouteStop(selectedPin.id)}
                className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                  routeIds.includes(selectedPin.id)
                    ? 'border-amber-400 bg-amber-400 text-zinc-950'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-amber-400'
                }`}
              >
                {routeIds.includes(selectedPin.id)
                  ? `Stop #${routeIds.indexOf(selectedPin.id) + 1}`
                  : '+ Add to Route'}
              </button>
            </div>
            <iframe
              title={`Selected pin ${selectedPin.label}`}
              src={buildOsmEmbedUrl(selectedPin.lat, selectedPin.lng)}
              className="h-44 w-full rounded-xl border border-zinc-800 bg-zinc-900"
              loading="lazy"
            />
          </div>
        ) : null}
      </div>

      {/* Quick stop chips */}
      <div className="flex flex-wrap gap-1.5">
        {pins.slice(0, 10).map((p) => {
          const idx = routeIds.indexOf(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelectedId(p.id);
                toggleRouteStop(p.id);
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                idx >= 0
                  ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                  : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-400'
              }`}
            >
              {idx >= 0 ? <span className="font-mono font-bold">#{idx + 1}</span> : null}
              {p.sender_name}
            </button>
          );
        })}
        {routeIds.length > 0 ? (
          <button
            type="button"
            onClick={() => setRouteIds([])}
            className="rounded-full px-2.5 py-1 text-[11px] text-zinc-400 underline hover:text-white"
          >
            Clear route
          </button>
        ) : null}
      </div>
    </section>
  );
}
