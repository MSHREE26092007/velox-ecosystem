'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';
import { VeloxProfileHub } from '@/components/profile/VeloxProfileHub';
import type { VendorProfile } from '@/types/velox';

export function SmartLinkPasscodeGate({
  token,
  label,
  greeting,
}: {
  token: string;
  label: string;
  greeting: string | null;
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [unlockedProfile, setUnlockedProfile] = useState<VendorProfile | null>(null);

  if (unlockedProfile) {
    return (
      <>
        {greeting ? (
          <div className="bg-emerald-500/15 px-4 py-2.5 text-center text-xs font-semibold text-emerald-200">
            {greeting}
          </div>
        ) : null}
        <VeloxProfileHub profile={unlockedProfile} />
      </>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
      <form
        className="w-full max-w-sm space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          setLoading(true);
          try {
            const res = await fetch(`/api/smart-links/${encodeURIComponent(token)}/unlock`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ passcode: pin }),
            });
            const data = await res.json();
            if (!res.ok || !data.ok) {
              setError(data.error || 'Incorrect passcode.');
              return;
            }
            setUnlockedProfile(data.profile);
          } catch {
            setError('Could not verify passcode. Please try again.');
          } finally {
            setLoading(false);
          }
        }}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-white">Protected Card Link</h1>
            <p className="text-xs text-zinc-400">{label}</p>
          </div>
        </div>
        <div>
          <label htmlFor="smart-link-pin" className="block text-xs font-semibold text-zinc-300">
            Enter access passcode
          </label>
          <input
            id="smart-link-pin"
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            required
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            placeholder="Passcode"
          />
        </div>
        {error ? <p className="text-xs text-red-300">{error}</p> : null}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {loading ? 'Unlocking…' : 'Unlock card'}
        </button>
      </form>
    </main>
  );
}
