'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Send } from 'lucide-react';

export function LostCardRecoveryForm({ cardCode }: { cardCode: string }) {
  const [finderName, setFinderName] = useState('');
  const [finderPhone, setFinderPhone] = useState('');
  const [message, setMessage] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  const shareGps = () => {
    setGpsStatus('Requesting location...');
    if (!navigator.geolocation) {
      setGpsStatus('GPS is unavailable on this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setGpsStatus(`Location attached (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      () => setGpsStatus('Location permission declined. You can still send your message.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/hardware/${encodeURIComponent(cardCode)}/found`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          finderName: finderName.trim() || 'Anonymous finder',
          finderPhone: finderPhone.trim() || undefined,
          message: message.trim() || undefined,
          ...(coords ?? {}),
        }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Could not send report.');
      setDone(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not send report.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
        <h2 className="mt-3 text-lg font-bold text-white">Thank you! The owner has been alerted.</h2>
        <p className="mt-1 text-sm text-emerald-200/80">
          Your recovery message{coords ? ' and GPS pin' : ''} were sent securely.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 sm:p-6">
      <h2 className="text-base font-bold text-white">Help return this Velox card</h2>
      <p className="text-xs text-zinc-400">Your note goes privately to the card owner. Private contact details on this card are frozen.</p>
      <input
        type="text"
        required
        value={finderName}
        onChange={(e) => setFinderName(e.target.value)}
        placeholder="Your name"
        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
      />
      <input
        type="tel"
        value={finderPhone}
        onChange={(e) => setFinderPhone(e.target.value)}
        placeholder="Phone or WhatsApp (optional)"
        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
      />
      <textarea
        rows={3}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Where did you find this card?"
        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
      />
      <button
        type="button"
        onClick={shareGps}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/20"
      >
        <MapPin className="h-4 w-4" />
        {coords ? 'GPS Pin Attached' : 'Attach Current GPS Location (Optional)'}
      </button>
      {gpsStatus ? <p className="text-[11px] text-zinc-400">{gpsStatus}</p> : null}
      {err ? <p className="text-xs text-red-300">{err}</p> : null}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Notify Card Owner
      </button>
    </form>
  );
}
