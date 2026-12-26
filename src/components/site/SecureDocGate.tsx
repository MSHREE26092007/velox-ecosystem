'use client';

import { useState } from 'react';
import { ExternalLink, FileLock2 } from 'lucide-react';

export function SecureDocGate({ token, title, requiresPasscode }: { token: string; title: string; requiresPasscode: boolean }) {
  const [passcode, setPasscode] = useState('');
  const [unlocked, setUnlocked] = useState<{ documentUrl: string; sha256: string; watermarkText: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch(`/api/secure-docs/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok || !data?.ok) setError(data?.error || 'Could not unlock document.');
    else setUnlocked({ documentUrl: data.documentUrl, sha256: data.sha256, watermarkText: data.watermarkText });
  };

  return (
    <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl space-y-4">
      <div className="flex items-center gap-3">
        <FileLock2 className="h-7 w-7 text-amber-300" />
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">Secure Document Exchange</p>
          <h1 className="text-lg font-bold text-white">{title}</h1>
        </div>
      </div>

      {!unlocked ? (
        <form onSubmit={unlock} className="space-y-3">
          {requiresPasscode ? (
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter document passcode"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white"
            />
          ) : (
            <p className="text-xs text-zinc-400">Click below to log your audited download and reveal the document link.</p>
          )}
          {error ? <p className="text-xs text-red-300">{error}</p> : null}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-zinc-950"
          >
            {loading ? 'Verifying…' : 'Unlock & verify checksum'}
          </button>
        </form>
      ) : (
        <div className="space-y-3 text-xs">
          {unlocked.watermarkText ? (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-200">
              Confidential · {unlocked.watermarkText}
            </p>
          ) : null}
          <p className="break-all font-mono text-[10px] text-zinc-400">SHA-256: {unlocked.sha256}</p>
          <a
            href={unlocked.documentUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 font-bold text-zinc-950"
          >
            Open document <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
    </div>
  );
}
