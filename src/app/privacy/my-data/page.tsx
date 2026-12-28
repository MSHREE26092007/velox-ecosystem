'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ShieldAlert, ShieldCheck } from 'lucide-react';

function VisitorDataDeletionForm() {
  const searchParams = useSearchParams();
  const linkToken = searchParams.get('token')?.trim() ?? '';

  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [channel, setChannel] = useState<'email' | 'whatsapp' | null>(null);
  const [otp, setOtp] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const requestChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setInfo(null);
    setError(null);
    try {
      const payload = mode === 'email' ? { action: 'request', email } : { action: 'request', phone };
      const res = await fetch('/api/privacy/visitor-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not send verification.');
      } else {
        setChallengeId(data.challengeId);
        setChannel(data.channel);
        setInfo(data.message);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const confirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch('/api/privacy/visitor-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', challengeId, otp }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Verification failed.');
      } else {
        setResult(
          `Done — removed ${data.removedConsents} consent record(s) and anonymized ${data.anonymizedLeads} lead record(s)` +
            (data.dedicatedDatabasesChecked ? ` across ${data.dedicatedDatabasesChecked} dedicated workspace(s).` : '.')
        );
        setChallengeId(null);
        setOtp('');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const confirmLinkToken = async () => {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch('/api/privacy/visitor-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirm', token: linkToken }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Link verification failed.');
      } else {
        setResult(
          `Done — removed ${data.removedConsents} consent record(s) and anonymized ${data.anonymizedLeads} lead record(s)` +
            (data.dedicatedDatabasesChecked ? ` across ${data.dedicatedDatabasesChecked} dedicated workspace(s).` : '.')
        );
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-zinc-100">
      <div className="w-full max-w-md space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-7 w-7 text-red-400" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-red-300">DPDP / Privacy Control</p>
            <h1 className="text-xl font-extrabold text-white">Delete My Shared Data</h1>
          </div>
        </div>
        <p className="text-xs text-zinc-400">
          For your security, we verify ownership with a one-time OTP or emailed link before erasing matching consent and lead records across shared and dedicated workspaces.
        </p>

        {error ? <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200">{error}</p> : null}
        {info ? <p className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-2.5 text-xs text-cyan-200">{info}</p> : null}
        {result ? (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{result}</span>
          </div>
        ) : null}

        {linkToken && !result ? (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300">
              Click below to confirm erasure using your emailed verification link.
            </p>
            <button
              type="button"
              onClick={confirmLinkToken}
              disabled={loading}
              className="w-full rounded-xl bg-red-500 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {loading ? 'Verifying & deleting…' : 'Confirm & delete my records'}
            </button>
          </div>
        ) : challengeId && !result ? (
          <form onSubmit={confirmOtp} className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-zinc-300">
                Enter the 6-digit code sent to your {channel === 'whatsapp' ? 'WhatsApp' : 'email'}
              </span>
              <input
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 font-mono text-center text-base tracking-[0.3em] text-white"
              />
            </label>
            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full rounded-xl bg-red-500 py-2.5 font-bold text-white disabled:opacity-50"
            >
              {loading ? 'Verifying & deleting…' : 'Verify code & erase my records'}
            </button>
            <button
              type="button"
              onClick={() => {
                setChallengeId(null);
                setOtp('');
                setInfo(null);
                setError(null);
              }}
              className="w-full rounded-xl border border-zinc-700 py-2 font-semibold text-zinc-300"
            >
              Start over
            </button>
          </form>
        ) : !result ? (
          <form onSubmit={requestChallenge} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
              <button
                type="button"
                onClick={() => setMode('email')}
                className={`rounded-lg py-1.5 font-semibold ${mode === 'email' ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
              >
                Verify by Email
              </button>
              <button
                type="button"
                onClick={() => setMode('phone')}
                className={`rounded-lg py-1.5 font-semibold ${mode === 'phone' ? 'bg-zinc-800 text-white' : 'text-zinc-400'}`}
              >
                Verify by Phone
              </button>
            </div>
            {mode === 'email' ? (
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email you shared on the card"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white"
              />
            ) : (
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number you shared (WhatsApp OTP)"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white"
              />
            )}
            <button
              type="submit"
              disabled={loading || (mode === 'email' ? !email.trim() : !phone.trim())}
              className="w-full rounded-xl bg-red-500 py-2.5 font-bold text-white disabled:opacity-50"
            >
              {loading ? 'Sending verification…' : mode === 'email' ? 'Send OTP & confirmation link' : 'Send WhatsApp OTP'}
            </button>
          </form>
        ) : null}

        <Link href="/privacy" className="block text-center text-xs text-zinc-400 underline">
          Read Privacy Policy
        </Link>
      </div>
    </main>
  );
}

export default function VisitorDataDeletionPage() {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-xs text-zinc-400">Loading…</main>}>
      <VisitorDataDeletionForm />
    </Suspense>
  );
}
