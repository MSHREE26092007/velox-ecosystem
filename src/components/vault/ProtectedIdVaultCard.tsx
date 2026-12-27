'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Lock, ShieldCheck } from 'lucide-react';
import type { PublicLockedIdBadge } from '@/lib/platform/id-vault';

export function ProtectedIdVaultCard({
  slug,
  ownerName,
  lockedIds,
}: {
  slug: string;
  ownerName: string;
  lockedIds: PublicLockedIdBadge[];
}) {
  const [selectedDoc, setSelectedDoc] = useState<PublicLockedIdBadge | null>(null);
  const [requesterName, setRequesterName] = useState('');
  const [requesterPhone, setRequesterPhone] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [purpose, setPurpose] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ statusUrl: string; docLabel: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);

  if (lockedIds.length === 0) return null;

  const submitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc) return;
    setBusy(true);
    setError(null);
    setSubmitted(null);
    try {
      const res = await fetch('/api/id-vault/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          documentId: selectedDoc.id,
          requesterName: requesterName.trim(),
          requesterPhone: requesterPhone.trim(),
          requesterEmail: requesterEmail.trim(),
          purpose: purpose.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || 'Could not submit request.');
        return;
      }
      setSubmitted({ statusUrl: json.statusUrl, docLabel: json.docLabel, token: json.token });
      setRequesterName('');
      setRequesterPhone('');
      setRequesterEmail('');
      setPurpose('');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-[2rem] border border-amber-400/35 bg-zinc-950/90 p-4 shadow-xl backdrop-blur-md space-y-3 sm:p-5">
      <div className="flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-300">
          <Lock className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-extrabold text-white">Protected ID &amp; Document Vault</h2>
          <p className="text-[11px] text-zinc-400">
            Locked by {ownerName}. ID numbers are hidden and require owner approval before viewing.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {lockedIds.map((doc) => {
          const active = selectedDoc?.id === doc.id;
          return (
            <button
              key={doc.id}
              type="button"
              onClick={() => {
                setSelectedDoc(active ? null : doc);
                setSubmitted(null);
                setError(null);
              }}
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs transition ${
                active
                  ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                  : 'border-zinc-800 bg-zinc-900/80 text-zinc-200 hover:border-amber-400/50'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-bold">
                <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                {doc.doc_label}
              </span>
              <span className="shrink-0 rounded-full border border-amber-400/35 bg-black/50 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                Request
              </span>
            </button>
          );
        })}
      </div>

      {selectedDoc ? (
        <form onSubmit={submitRequest} className="space-y-2.5 rounded-2xl border border-amber-400/30 bg-black/75 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <p className="font-bold text-amber-200">
              Request access to <span className="text-white">{selectedDoc.doc_label}</span>
            </p>
            <button type="button" onClick={() => setSelectedDoc(null)} className="text-[11px] text-zinc-400 underline">
              Cancel
            </button>
          </div>
          <p className="text-[11px] text-zinc-400">
            This sends a notification directly to <strong>{ownerName}</strong>. Nothing is shown until they click <strong>Approve</strong>.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              required
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              placeholder="Your full name"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
            <input
              value={requesterPhone}
              onChange={(e) => setRequesterPhone(e.target.value)}
              placeholder="Phone / WhatsApp"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-amber-400"
            />
          </div>
          <input
            type="email"
            value={requesterEmail}
            onChange={(e) => setRequesterEmail(e.target.value)}
            placeholder="Email (optional)"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-amber-400"
          />
          <input
            required
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Reason (e.g. Hotel check-in / KYC / Vendor onboarding)"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-amber-400 py-2.5 text-xs font-extrabold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
          >
            {busy ? 'Sending Request…' : `Request ${ownerName}'s Approval`}
          </button>
          {error ? <p className="text-[11px] text-rose-300">{error}</p> : null}
        </form>
      ) : null}

      {submitted ? (
        <div className="space-y-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-bold text-emerald-200">
            <ShieldCheck className="h-4 w-4" />
            Request sent to {ownerName} for {submitted.docLabel}!
          </p>
          <p className="text-[11px] text-zinc-300">
            Save this private status link — it unlocks once {ownerName} approves your request:
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/id-view/${submitted.token}`}
              className="rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-zinc-950 hover:bg-emerald-400"
            >
              Open Approval Status Page
            </Link>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(submitted.statusUrl).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-[11px] font-semibold text-zinc-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
