'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Award, FileLock2, ShieldCheck } from 'lucide-react';
import { createSecureDocAction, submitCredentialAction } from '@/app/dashboard/features50-actions';
import { Notice } from '@/components/ui/form';

interface Props {
  siteOrigin: string;
  credentials: Array<{ id: string; title: string; issuer: string; credential_code: string | null; status: string; signer_key_id: string | null }>;
  documents: Array<{ id: string; token: string; title: string; sha256_hex: string | null; download_count: number; max_downloads: number | null; expires_at: string | null }>;
}

export function SecurityTrustPanel({ siteOrigin, credentials, documents }: Props) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const [credTitle, setCredTitle] = useState('');
  const [credIssuer, setCredIssuer] = useState('');
  const [credCode, setCredCode] = useState('');
  const [credEvidence, setCredEvidence] = useState('');

  const [docTitle, setDocTitle] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [docPass, setDocPass] = useState('');
  const [docWatermark, setDocWatermark] = useState('');
  const [docMaxDl, setDocMaxDl] = useState('5');
  const [newDocUrl, setNewDocUrl] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Award className="h-5 w-5 text-emerald-400" />
          Verified &amp; Digitally Signed Credentials (Ed25519)
        </h2>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <input value={credTitle} onChange={(e) => setCredTitle(e.target.value)} placeholder="Credential title (e.g. ISO 9001:2015)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={credIssuer} onChange={(e) => setCredIssuer(e.target.value)} placeholder="Issuer (e.g. TUV Rheinland)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={credCode} onChange={(e) => setCredCode(e.target.value)} placeholder="Certificate ID (optional)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={credEvidence} onChange={(e) => setCredEvidence(e.target.value)} placeholder="Evidence URL https://… (optional)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
        </div>
        <button
          type="button"
          disabled={pending || !credTitle.trim() || !credIssuer.trim()}
          onClick={() => startTransition(async () => { const res = await submitCredentialAction({ title: credTitle, issuer: credIssuer, credentialCode: credCode, evidenceUrl: credEvidence }); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })}
          className="mt-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-zinc-950"
        >
          Submit for Ed25519 signing
        </button>
        <ul className="mt-3 space-y-2 text-xs">
          {credentials.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
              <div>
                <p className="font-bold text-white">{c.title} <span className="ml-1 text-[10px] uppercase text-cyan-300">{c.status}</span></p>
                <p className="text-[11px] text-zinc-400">{c.issuer} {c.signer_key_id ? `· Signed (${c.signer_key_id})` : ''}</p>
              </div>
              <Link href={`/verify/${c.id}`} className="rounded-lg border border-emerald-500/40 px-2.5 py-1 text-emerald-300">
                Public Verify
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <FileLock2 className="h-5 w-5 text-amber-300" />
          Secure Document Exchange (Passcode + Checksum + Download Cap)
        </h2>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document title (e.g. Investor Pitch Deck)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={docUrl} onChange={(e) => setDocUrl(e.target.value)} placeholder="https://drive.google.com/…" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input type="password" value={docPass} onChange={(e) => setDocPass(e.target.value)} placeholder="Passcode (optional)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input value={docWatermark} onChange={(e) => setDocWatermark(e.target.value)} placeholder="Watermark text (optional)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
          <input type="number" value={docMaxDl} onChange={(e) => setDocMaxDl(e.target.value)} placeholder="Max downloads" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white" />
        </div>
        <button
          type="button"
          disabled={pending || !docTitle.trim() || !docUrl.trim()}
          onClick={() => startTransition(async () => { const res = await createSecureDocAction({ title: docTitle, documentUrl: docUrl, passcode: docPass, watermarkText: docWatermark, maxDownloads: Number(docMaxDl) || null }); if (res.ok) setNewDocUrl(`${siteOrigin}/d/${res.data.token}`); else setNotice({ tone: 'error', text: res.error }); })}
          className="mt-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950"
        >
          Create protected link
        </button>
        {newDocUrl ? (
          <p className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 font-mono text-xs text-amber-200 break-all">
            {newDocUrl}
          </p>
        ) : null}
        <ul className="mt-3 space-y-1.5 text-xs">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
              <div>
                <p className="font-bold text-white">{d.title}</p>
                <p className="font-mono text-[10px] text-zinc-500">Downloads: {d.download_count}{d.max_downloads ? ` / ${d.max_downloads}` : ''} · SHA: {d.sha256_hex?.slice(0, 12)}…</p>
              </div>
              <Link href={`/d/${d.token}`} className="text-cyan-300 underline">Open gate</Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 text-xs">
        <p className="flex items-center gap-2 font-bold text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Visitor-Controlled Data Deletion
        </p>
        <p className="mt-1 text-zinc-400">
          Anyone who submits their contact info on your card can erase/anonymize their own records directly at{' '}
          <Link href="/privacy/my-data" className="text-emerald-300 underline">/privacy/my-data</Link>.
        </p>
      </section>
    </div>
  );
}
