'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export default function VisitorDataDeletionPage() {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setError(null);
    const res = await fetch('/api/privacy/visitor-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, phone }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok || !data?.ok) setError(data?.error || 'Request failed.');
    else setResult(`Done — removed ${data.removedConsents} consent record(s) and anonymized ${data.anonymizedLeads} lead record(s).`);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-zinc-100">
      <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-7 w-7 text-red-400" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-red-300">DPDP / Privacy Control</p>
            <h1 className="text-xl font-extrabold text-white">Delete My Shared Data</h1>
          </div>
        </div>
        <p className="text-xs text-zinc-400">
          Previously dropped your details on a Velox Connect card? Enter the email or phone number you shared to anonymize lead records and erase matching consent entries immediately.
        </p>
        <form onSubmit={submit} className="space-y-3 text-xs">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email you shared (optional if phone provided)"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone number you shared (optional if email provided)"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white"
          />
          {error ? <p className="text-red-300">{error}</p> : null}
          {result ? <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-emerald-200">{result}</p> : null}
          <button
            type="submit"
            disabled={loading || (!email.trim() && !phone.trim())}
            className="w-full rounded-xl bg-red-500 py-2.5 font-bold text-white disabled:opacity-50"
          >
            {loading ? 'Processing…' : 'Anonymize & erase my records'}
          </button>
        </form>
        <Link href="/privacy" className="block text-center text-xs text-zinc-400 underline">
          Read Privacy Policy
        </Link>
      </div>
    </main>
  );
}
