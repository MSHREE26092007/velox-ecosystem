'use client';

import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

export function QuoteAcceptClient({ token, alreadyAccepted }: { token: string; alreadyAccepted: boolean }) {
  const [name, setName] = useState('');
  const [done, setDone] = useState(alreadyAccepted);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (done) {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-center text-sm font-bold text-emerald-200">
        <CheckCircle2 className="mx-auto mb-1 h-6 w-6" /> Quotation Accepted
      </div>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const res = await fetch(`/api/quotes/${encodeURIComponent(token)}/accept`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ acceptedByName: name }),
        });
        const json = await res.json();
        setBusy(false);
        if (!json.ok) setErr(json.error || 'Could not accept quotation.');
        else setDone(true);
      }}
      className="flex flex-col gap-2 sm:flex-row"
    >
      <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Type your full name to accept" className="min-w-0 flex-1 rounded-xl border border-amber-500/40 bg-black px-3 py-2.5 text-sm text-white" />
      <button type="submit" disabled={busy} className="rounded-xl bg-gradient-to-r from-amber-300 to-yellow-500 px-6 py-2.5 text-sm font-extrabold text-zinc-950">
        {busy ? 'Confirming…' : 'Accept Quotation'}
      </button>
      {err ? <p className="text-xs text-red-300">{err}</p> : null}
    </form>
  );
}
