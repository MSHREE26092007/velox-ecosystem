'use client';

import { useState } from 'react';
import { LifeBuoy, Search } from 'lucide-react';

export function ServicePortalClient({ slug, ownerName }: { slug: string; ownerName: string }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupRes, setLookupRes] = useState<{ ticket_code: string; subject: string; status: string; resolution_note: string | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="w-full max-w-2xl space-y-5">
      <section className="rounded-[2rem] border border-amber-500/35 bg-zinc-950 p-6 shadow-2xl space-y-3 text-xs">
        <h1 className="flex items-center gap-2 text-xl font-extrabold text-white">
          <LifeBuoy className="h-6 w-6 text-amber-400" />
          Service Portal · {ownerName}
        </h1>
        {createdCode ? (
          <p className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-200">
            Ticket created! Save your tracking code: <code className="font-mono text-base font-bold text-white">{createdCode}</code>
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErr(null);
              const res = await fetch('/api/service-requests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slug, requesterName: name, requesterContact: contact, subject, description, priority }),
              });
              const json = await res.json();
              if (!json.ok) setErr(json.error || 'Could not create ticket.');
              else setCreatedCode(json.ticketCode);
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-2 gap-2">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
              <input required value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone or email" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="col-span-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
              <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="rounded-xl border border-zinc-700 bg-zinc-900 px-2 py-2 text-white">
                <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
              </select>
            </div>
            <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your service request…" className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-white" />
            {err ? <p className="text-red-300">{err}</p> : null}
            <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 font-bold text-zinc-950">Submit Service Request</button>
          </form>
        )}
      </section>

      <section className="rounded-[2rem] border border-zinc-800 bg-zinc-950 p-5 text-xs space-y-3">
        <p className="font-bold text-white">Check Ticket Status</p>
        <div className="flex gap-2">
          <input value={lookupCode} onChange={(e) => setLookupCode(e.target.value)} placeholder="SRV-XXXXXX" className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-white" />
          <button
            type="button"
            onClick={async () => {
              const res = await fetch(`/api/service-requests?ticket=${encodeURIComponent(lookupCode)}`);
              const json = await res.json();
              setLookupRes(json.ok ? json.ticket : null);
              if (!json.ok) setErr(json.error);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/40 px-4 font-bold text-amber-200"
          ><Search className="h-3.5 w-3.5" /> Track</button>
        </div>
        {lookupRes ? (
          <div className="rounded-xl border border-zinc-800 bg-black p-3">
            <p className="font-mono font-bold text-amber-300">{lookupRes.ticket_code} · <span className="uppercase">{lookupRes.status}</span></p>
            <p className="text-white">{lookupRes.subject}</p>
            {lookupRes.resolution_note ? <p className="mt-1 text-zinc-400">{lookupRes.resolution_note}</p> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
