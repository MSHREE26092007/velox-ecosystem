'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  ExternalLink,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Square,
} from 'lucide-react';
import { stopLocationShareAction } from '@/app/dashboard/network-actions';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  buildOsmEmbedUrl,
  buildWhatsAppLocationShareUrl,
  distanceKm,
  formatDistanceLabel,
  isLocationActive,
} from '@/lib/location/geo';

interface LocationItem {
  id: string;
  token: string;
  sender_name: string;
  sender_phone: string | null;
  sender_email: string | null;
  label: string;
  note: string | null;
  lat: number;
  lng: number;
  accuracy_m: number | null;
  is_public_on_card: boolean;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}

export function LocationSharesPanel({
  ownerName,
  slug,
  siteOrigin,
  initialReceived,
  initialSent,
}: {
  ownerName: string;
  slug: string;
  siteOrigin: string;
  initialReceived: LocationItem[];
  initialSent: LocationItem[];
}) {
  const [received, setReceived] = useState(initialReceived);
  const [sent, setSent] = useState(initialSent);
  const [label, setLabel] = useState('Office / Meeting Point');
  const [note, setNote] = useState('');
  const [expiry, setExpiry] = useState<'15m' | '1h' | '4h' | '24h' | 'until_stopped'>('4h');
  const [publicOnCard, setPublicOnCard] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [myCoords, setMyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const origin = siteOrigin.replace(/\/$/, '');

  const shareMyLocation = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMessage({ text: 'Location services are not supported in this browser.', isError: true });
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          setMyCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          const res = await fetch('/api/location-shares', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderName: ownerName,
              label: label.trim() || 'Current Location',
              note: note.trim(),
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyM: pos.coords.accuracy ?? null,
              expiry,
              publicOnCard,
            }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) {
            setMessage({ text: json.error || 'Could not share location.', isError: true });
            return;
          }
          setSent((prev) => {
            const updatedPrev = publicOnCard
              ? prev.map((r) => (r.is_public_on_card ? { ...r, is_active: false } : r))
              : prev;
            return [json.share as LocationItem, ...updatedPrev];
          });
          setNote('');
          setMessage({
            text: publicOnCard
              ? `Live pin published on /c/${slug} and share link ready!`
              : 'Private live location link created!',
          });
        } catch {
          setMessage({ text: 'Network error while saving location.', isError: true });
        } finally {
          setBusy(false);
        }
      },
      (geoErr) => {
        setBusy(false);
        setMessage({
          text:
            geoErr.code === geoErr.PERMISSION_DENIED
              ? 'Location permission denied. Enable location access in browser settings.'
              : 'Could not capture GPS coordinates right now.',
          isError: true,
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const captureForDistance = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setMyCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setMessage({ text: 'Allow GPS to compute distances to client pins.', isError: true }),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const stopShare = (id: string, list: 'received' | 'sent') => {
    startTransition(async () => {
      const res = await stopLocationShareAction(id);
      if (!res.ok) {
        setMessage({ text: res.error, isError: true });
        return;
      }
      if (list === 'received') {
        setReceived((prev) => prev.map((r) => (r.id === id ? { ...r, is_active: false } : r)));
      } else {
        setSent((prev) => prev.map((r) => (r.id === id ? { ...r, is_active: false } : r)));
      }
      setMessage({ text: 'Location share stopped.' });
    });
  };

  const copyUrl = async (id: string, url: string) => {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const renderRow = (item: LocationItem, list: 'received' | 'sent') => {
    const active = isLocationActive(item);
    const shareUrl = `${origin}/loc/${item.token}`;
    const gUrl = buildGoogleMapsUrl(item.lat, item.lng);
    const aUrl = buildAppleMapsUrl(item.lat, item.lng, item.label);
    const waUrl = buildWhatsAppLocationShareUrl({
      senderName: item.sender_name,
      label: item.label,
      shareUrl,
      mapsUrl: gUrl,
      note: item.note,
    });
    const dist = myCoords ? distanceKm(myCoords.lat, myCoords.lng, item.lat, item.lng) : null;

    return (
      <div key={item.id} className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-white">{item.label}</p>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {active ? 'Live' : item.is_active ? 'Expired' : 'Stopped'}
              </span>
              {item.is_public_on_card ? (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  Public on Card
                </span>
              ) : null}
              {dist !== null ? (
                <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                  {formatDistanceLabel(dist)}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-zinc-300">
              {list === 'received' ? `From: ${item.sender_name}` : `Shared by you`}
              {item.sender_phone ? ` · ${item.sender_phone}` : ''}
            </p>
            {item.note ? <p className="mt-0.5 text-xs text-zinc-400">{item.note}</p> : null}
          </div>
          <div className="text-right text-[11px] text-zinc-500">
            <p className="font-mono">{item.lat.toFixed(4)}, {item.lng.toFixed(4)}</p>
            <p>{new Date(item.created_at).toLocaleString()}</p>
          </div>
        </div>

        {expandedMapId === item.id ? (
          <iframe
            title={`Map for ${item.label}`}
            src={buildOsmEmbedUrl(item.lat, item.lng)}
            className="h-52 w-full rounded-xl border border-zinc-800 bg-zinc-900"
            loading="lazy"
          />
        ) : null}

        <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setExpandedMapId(expandedMapId === item.id ? null : item.id)}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200 hover:border-emerald-400"
          >
            <MapPin className="h-3.5 w-3.5 text-emerald-400" />
            {expandedMapId === item.id ? 'Hide Map' : 'Preview Map'}
          </button>
          <a href={gUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-zinc-950 hover:bg-emerald-400">
            <Navigation className="h-3.5 w-3.5" /> Google Maps
          </a>
          <a href={aUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200">
            <ExternalLink className="h-3.5 w-3.5" /> Apple Maps
          </a>
          <a href={waUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-[#25D366]/45 bg-[#25D366]/15 px-3 py-1.5 text-[#4ade80]">
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </a>
          <Link href={`/loc/${item.token}`} className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200">
            Open Link
          </Link>
          <button
            type="button"
            onClick={() => copyUrl(item.id, shareUrl)}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-200"
          >
            {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedId === item.id ? 'Copied' : 'Copy'}
          </button>
          {item.is_active ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => stopShare(item.id, list)}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <Square className="h-3 w-3" /> Stop Sharing
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-emerald-500/30 bg-zinc-900/80 p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">Share Your Live Location</h2>
            <p className="text-xs text-zinc-400">
              Share your current GPS pin privately via link/WhatsApp or show it directly on your public card{' '}
              <code className="text-emerald-300">/c/{slug}</code>.
            </p>
          </div>
          <Link href="/network" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/20">
            Post Check-In on Network →
          </Link>
        </div>

        <form onSubmit={shareMyLocation} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Location label (e.g. Booth 14 / Office)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-400"
          />
          <select
            value={expiry}
            onChange={(e) => setExpiry(e.target.value as '15m' | '1h' | '4h' | '24h' | 'until_stopped')}
            aria-label="Share duration"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-400"
          >
            <option value="15m">Expires in 15 min</option>
            <option value="1h">Expires in 1 hour</option>
            <option value="4h">Expires in 4 hours</option>
            <option value="24h">Expires in 24 hours</option>
            <option value="until_stopped">Active until I stop</option>
          </select>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional landmark or directions"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-400 sm:col-span-2"
          />
          <label className="flex items-center gap-2 text-xs text-zinc-300 sm:col-span-2">
            <input
              type="checkbox"
              checked={publicOnCard}
              onChange={(e) => setPublicOnCard(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-500"
            />
            Display this live pin publicly on my card (<code className="text-emerald-300">/c/{slug}</code>)
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-60 sm:col-span-2"
          >
            <LocateFixed className="h-4 w-4" />
            {busy ? 'Capturing GPS…' : 'Capture GPS & Share Location'}
          </button>
        </form>

        {message ? (
          <p
            className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
              message.isError
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            {message.text}
          </p>
        ) : null}
      </section>

      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Client &amp; Customer Locations Shared With You</h2>
            <p className="text-xs text-zinc-400">When someone taps your NFC card and shares their location, it appears here.</p>
          </div>
          <button
            type="button"
            onClick={captureForDistance}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
          >
            <Navigation className="h-3.5 w-3.5" />
            {myCoords ? 'Refresh My Distance' : 'Show Distances'}
          </button>
        </div>
        {received.length === 0 ? (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-400">
            No locations shared with you yet. Clients can tap <strong>Share My Location</strong> on your card.
          </p>
        ) : (
          <div className="space-y-3">{received.map((item) => renderRow(item, 'received'))}</div>
        )}
      </section>

      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-5 sm:p-6">
        <h2 className="text-base font-bold text-white">Your Shared Locations</h2>
        {sent.length === 0 ? (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-400">
            You haven&apos;t shared any locations yet.
          </p>
        ) : (
          <div className="space-y-3">{sent.map((item) => renderRow(item, 'sent'))}</div>
        )}
      </section>
    </div>
  );
}
