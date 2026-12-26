'use client';

import { useCallback, useEffect, useState } from 'react';
import { Clock, Users } from 'lucide-react';

export function WaitingRoomClient({ slug, ownerName }: { slug: string; ownerName: string }) {
  const [data, setData] = useState<{ serving: { queue_number: number; visitor_name: string } | null; waitingCount: number; queue: Array<{ queue_number: number; visitor_name: string; status: string }> } | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('');
  const [myToken, setMyToken] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/waiting-room?slug=${encodeURIComponent(slug)}`);
    const json = await res.json();
    if (json.ok) setData(json);
  }, [slug]);

  useEffect(() => {
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const res = await fetch('/api/waiting-room', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, visitorName: name, visitorPhone: phone, topic }),
    });
    const json = await res.json();
    if (!json.ok) setErr(json.error || 'Could not join queue.');
    else { setMyToken(json.queueNumber); setName(''); setPhone(''); setTopic(''); load(); }
  };

  return (
    <div className="w-full max-w-lg space-y-5 rounded-[2rem] border border-amber-500/35 bg-zinc-950/90 p-6 shadow-2xl">
      <div className="text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-300">Digital Waiting Room</p>
        <h1 className="mt-1 text-2xl font-extrabold text-white">{ownerName}</h1>
      </div>

      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-2xl border border-amber-500/30 bg-black p-4">
          <p className="text-[10px] uppercase text-zinc-400">Now Serving</p>
          <p className="mt-1 font-mono text-3xl font-extrabold text-amber-300">
            {data?.serving ? `#${String(data.serving.queue_number).padStart(2, '0')}` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-800 bg-black p-4">
          <p className="flex items-center justify-center gap-1 text-[10px] uppercase text-zinc-400"><Users className="h-3 w-3" /> In Queue</p>
          <p className="mt-1 font-mono text-3xl font-extrabold text-white">{data?.waitingCount ?? 0}</p>
        </div>
      </div>

      {myToken ? (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-center text-xs text-emerald-200">
          <Clock className="mx-auto mb-1 h-5 w-5" />
          You are token <span className="font-mono text-lg font-extrabold text-white">#{String(myToken).padStart(2, '0')}</span>. Keep this page open — updates every 8 seconds.
        </div>
      ) : (
        <form onSubmit={join} className="space-y-2 text-xs">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional)" className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white" />
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Reason for visit (optional)" className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-white" />
          {err ? <p className="text-red-300">{err}</p> : null}
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 font-bold text-zinc-950">Get Queue Token</button>
        </form>
      )}

      {(data?.queue?.length ?? 0) > 0 ? (
        <ul className="space-y-1.5 text-xs">
          {data!.queue.map((e) => (
            <li key={e.queue_number} className="flex justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2">
              <span className="font-mono text-amber-300">#{String(e.queue_number).padStart(2, '0')} · {e.visitor_name}</span>
              <span className="uppercase text-[10px] text-zinc-400">{e.status}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
