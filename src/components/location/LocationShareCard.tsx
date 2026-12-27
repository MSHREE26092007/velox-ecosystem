'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  ExternalLink,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Share2,
} from 'lucide-react';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  buildOsmEmbedUrl,
} from '@/lib/location/geo';

export interface PublicOwnerLocation {
  token: string;
  label: string;
  note: string | null;
  lat: number;
  lng: number;
  expires_at: string | null;
  created_at: string;
}

interface ShareResult {
  token: string;
  shareUrl: string;
  mapsUrl: string;
  appleMapsUrl: string;
  whatsappUrl: string;
  expiresAt: string | null;
}

export function LocationShareCard({
  slug,
  ownerName,
  businessName,
  signedIn = false,
  ownerLocation = null,
}: {
  slug: string;
  ownerName: string;
  businessName?: string | null;
  signedIn?: boolean;
  ownerLocation?: PublicOwnerLocation | null;
}) {
  const [openForm, setOpenForm] = useState(false);
  const [showOwnerMap, setShowOwnerMap] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [label, setLabel] = useState('Current Location');
  const [note, setNote] = useState('');
  const [expiry, setExpiry] = useState<'15m' | '1h' | '4h' | '24h'>('1h');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ShareResult | null>(null);
  const [copied, setCopied] = useState(false);

  // Optional A->Z contact autofill for signed-in Velox members
  const [suggestions, setSuggestions] = useState<
    Array<{ id: string; name: string; phone: string | null; company: string | null; category: string }>
  >([]);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    if (!signedIn || !openForm || !showDropdown) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      const qs = new URLSearchParams({ q: name.trim(), category: 'all' });
      fetch(`/api/contacts/search?${qs.toString()}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json?.ok && Array.isArray(json.results)) setSuggestions(json.results);
        })
        .catch(() => undefined);
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [signedIn, openForm, showDropdown, name]);

  const recipientLabel = businessName ? `${ownerName} (${businessName})` : ownerName;

  const handleCaptureAndShare = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!name.trim()) {
      setError('Enter your name so they know who shared this location.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Location services are not supported in this browser.');
      return;
    }

    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch('/api/location-shares', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetSlug: slug,
              senderName: name.trim(),
              senderPhone: phone.trim(),
              label: label.trim() || 'Current Location',
              note: note.trim(),
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyM: pos.coords.accuracy ?? null,
              expiry,
              publicOnCard: false,
            }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) {
            setError(json.error || 'Could not share location.');
            return;
          }
          setResult({
            token: json.token,
            shareUrl: json.shareUrl,
            mapsUrl: json.mapsUrl,
            appleMapsUrl: json.appleMapsUrl,
            whatsappUrl: json.whatsappUrl,
            expiresAt: json.expiresAt,
          });
        } catch {
          setError('Network error while sharing your location.');
        } finally {
          setBusy(false);
        }
      },
      (geoErr) => {
        setBusy(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError('Location permission denied. Allow location access in your browser and tap again.');
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setError('GPS timed out. Move to an open area or enable precise location and retry.');
        } else {
          setError('Unable to detect your current location right now.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const copyShareUrl = async () => {
    if (!result) return;
    await navigator.clipboard?.writeText(result.shareUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section className="rounded-[2rem] border border-emerald-500/30 bg-zinc-950/85 p-4 shadow-xl backdrop-blur-md space-y-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
            <MapPin className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-white">Live Location Sharing</h2>
            <p className="text-[11px] text-zinc-400">Opt-in GPS sharing — never tracked automatically.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpenForm((v) => !v);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          {openForm ? 'Close' : 'Share My Location'}
        </button>
      </div>

      {/* Card Owner's Active Public Pin (if explicitly published by owner) */}
      {ownerLocation ? (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                {ownerName}&apos;s Live Pin
              </p>
              <p className="text-sm font-bold text-white">{ownerLocation.label}</p>
              {ownerLocation.note ? <p className="text-xs text-zinc-300">{ownerLocation.note}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => setShowOwnerMap((v) => !v)}
              className="rounded-xl border border-amber-400/40 bg-black/40 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-black/60"
            >
              {showOwnerMap ? 'Hide Map' : 'Preview Map'}
            </button>
          </div>
          {showOwnerMap ? (
            <iframe
              title={`${ownerName} live location map`}
              src={buildOsmEmbedUrl(ownerLocation.lat, ownerLocation.lng)}
              className="h-44 w-full rounded-xl border border-zinc-800 bg-zinc-900"
              loading="lazy"
            />
          ) : null}
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
            <a
              href={buildGoogleMapsUrl(ownerLocation.lat, ownerLocation.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-zinc-950 hover:bg-amber-300"
            >
              <Navigation className="h-3 w-3" /> Google Maps
            </a>
            <a
              href={buildAppleMapsUrl(ownerLocation.lat, ownerLocation.lng, ownerLocation.label)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 hover:border-amber-400"
            >
              <ExternalLink className="h-3 w-3" /> Apple Maps
            </a>
            <Link
              href={`/loc/${ownerLocation.token}`}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 hover:border-emerald-400"
            >
              <Share2 className="h-3 w-3" /> Open Full Map
            </Link>
          </div>
        </div>
      ) : null}

      {openForm ? (
        <form onSubmit={handleCaptureAndShare} className="space-y-2.5 rounded-2xl border border-emerald-500/30 bg-black/70 p-3.5 text-xs">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-100">
            Sending your current GPS pin directly to <strong>{recipientLabel}</strong> (saved in their{' '}
            <strong>Dashboard → Live Location</strong> inbox).
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="relative">
              <input
                required
                value={name}
                onFocus={() => {
                  if (signedIn) setShowDropdown(true);
                }}
                onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
                onChange={(e) => {
                  setName(e.target.value);
                  if (signedIn) setShowDropdown(true);
                }}
                placeholder={signedIn ? 'Your name (type A–Z to pick)…' : 'Your name'}
                autoComplete="off"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-emerald-400"
              />
              {signedIn && showDropdown && suggestions.length > 0 ? (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-44 overflow-y-auto rounded-xl border border-emerald-500/40 bg-zinc-950 shadow-2xl">
                  {suggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onMouseDown={(ev) => {
                        ev.preventDefault();
                        setName(c.name);
                        if (c.phone) setPhone(c.phone);
                        setShowDropdown(false);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-emerald-500/15"
                    >
                      <span className="truncate font-semibold text-white">{c.name}</span>
                      <span className="ml-2 shrink-0 text-[10px] uppercase text-emerald-300">{c.category}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone / WhatsApp (optional)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (e.g. Gate 2 / Office)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-emerald-400"
            />
            <select
              value={expiry}
              onChange={(e) => setExpiry(e.target.value as '15m' | '1h' | '4h' | '24h')}
              aria-label="Location link expiry"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-emerald-400"
            >
              <option value="15m">Expires in 15 minutes</option>
              <option value="1h">Expires in 1 hour</option>
              <option value="4h">Expires in 4 hours</option>
              <option value="24h">Expires in 24 hours</option>
            </select>
          </div>

          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Landmark or meeting note (optional)"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-emerald-400"
          />

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            <LocateFixed className="h-4 w-4" />
            {busy ? 'Capturing GPS…' : 'Allow GPS & Share My Location'}
          </button>

          {error ? <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">{error}</p> : null}

          {result ? (
            <div className="space-y-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
              <p className="font-bold text-emerald-200">Location shared with {ownerName}!</p>
              <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                <Link
                  href={`/loc/${result.token}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-zinc-950"
                >
                  <MapPin className="h-3 w-3" /> Open Live Map
                </Link>
                <a
                  href={result.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-200"
                >
                  <Navigation className="h-3 w-3" /> Google Maps
                </a>
                <a
                  href={result.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#25D366]/50 bg-[#25D366]/15 px-2.5 py-1.5 text-[#4ade80]"
                >
                  <MessageCircle className="h-3 w-3" /> WhatsApp
                </a>
                <button
                  type="button"
                  onClick={copyShareUrl}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-200"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          ) : null}
        </form>
      ) : null}

      <div className="flex items-center justify-between border-t border-zinc-800/80 pt-2.5 text-[11px] text-zinc-400">
        <span>Explore posts &amp; check-ins from Velox members</span>
        <Link href="/network" className="font-bold text-amber-300 hover:text-amber-200">
          Velox Network →
        </Link>
      </div>
    </section>
  );
}
