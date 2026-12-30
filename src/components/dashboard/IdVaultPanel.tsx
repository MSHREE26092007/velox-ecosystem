'use client';

import { useState, useTransition } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  addIdVaultDocumentAction,
  decideIdAccessRequestAction,
  deleteIdVaultDocumentAction,
  revealIdVaultNumberAction,
  toggleIdDocShareableAction,
} from '@/app/dashboard/id-vault-actions';
import type { OwnerIdAccessRequestRow, OwnerIdDocumentRow } from '@/lib/platform/id-vault';
import { ID_DOC_META, ID_DOC_TYPES, type IdDocType } from '@/lib/security/id-vault';
import { formatDateTime } from '@/lib/format';

export function IdVaultPanel({
  initialDocuments,
  initialRequests,
  ownerName,
}: {
  initialDocuments: OwnerIdDocumentRow[];
  initialRequests: OwnerIdAccessRequestRow[];
  ownerName: string;
}) {
  const [docs, setDocs] = useState(initialDocuments);
  const [requests, setRequests] = useState(initialRequests);
  const [docType, setDocType] = useState<IdDocType>('aadhaar');
  const [docLabel, setDocLabel] = useState('');
  const [holderName, setHolderName] = useState(ownerName);
  const [issuer, setIssuer] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [isShareable, setIsShareable] = useState(true);
  const [revealed, setRevealed] = useState<Record<string, { idNumber: string; fileUrl: string | null; notes: string | null }>>({});
  const [ttlByReq, setTtlByReq] = useState<Record<string, number>>({});
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const meta = ID_DOC_META[docType];
  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    startTransition(async () => {
      const res = await addIdVaultDocumentAction({
        docType,
        docLabel: docLabel.trim(),
        holderName: holderName.trim(),
        issuer: issuer.trim(),
        idNumber: idNumber.trim(),
        fileUrl: fileUrl.trim(),
        notes: notes.trim(),
        isShareable,
      });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setDocs((prev) => [res.data, ...prev]);
      setIdNumber('');
      setDocLabel('');
      setIssuer('');
      setFileUrl('');
      setNotes('');
      setNotice({ text: `${res.data.doc_label} encrypted (AES-256-GCM) and saved in your Supabase ID Vault!` });
    });
  };

  const toggleReveal = (docId: string) => {
    if (revealed[docId]) {
      setRevealed((prev) => {
        const copy = { ...prev };
        delete copy[docId];
        return copy;
      });
      return;
    }
    startTransition(async () => {
      const res = await revealIdVaultNumberAction(docId);
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setRevealed((prev) => ({ ...prev, [docId]: res.data }));
    });
  };

  const toggleShare = (doc: OwnerIdDocumentRow) => {
    const next = !doc.is_shareable;
    startTransition(async () => {
      const res = await toggleIdDocShareableAction({ docId: doc.id, isShareable: next });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, is_shareable: next } : d)));
    });
  };

  const removeDoc = (docId: string) => {
    startTransition(async () => {
      const res = await deleteIdVaultDocumentAction(docId);
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      setRequests((prev) => prev.filter((r) => r.document_id !== docId));
    });
  };

  const decideRequest = (requestId: string, decision: 'approve' | 'deny' | 'revoke') => {
    const ttlMinutes = ttlByReq[requestId] ?? 60;
    startTransition(async () => {
      const res = await decideIdAccessRequestAction({ requestId, decision, ttlMinutes });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? {
                ...r,
                status: res.data.status as OwnerIdAccessRequestRow['status'],
                expires_at: res.data.expiresAt,
              }
            : r,
        ),
      );
      setNotice({
        text:
          decision === 'approve'
            ? `Approved for ${ttlMinutes} minutes (max 3 views).`
            : decision === 'deny'
              ? 'Access request denied.'
              : 'Access revoked immediately.',
      });
    });
  };

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            notice.isError
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {/* Incoming Requests Inbox */}
      <section className="space-y-3 rounded-3xl border border-amber-400/40 bg-zinc-900/85 p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
              <ShieldAlert className="h-5 w-5 text-amber-300" />
              ID View Requests ({pendingCount} pending)
            </h2>
            <p className="text-xs text-zinc-400">
              Nobody can view your Aadhaar, PAN, or other ID cards when tapping your NFC card unless you approve their request here.
            </p>
          </div>
        </div>

        {requests.length === 0 ? (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-400">
            No requests yet. When someone taps your NFC card and taps <strong>Request</strong> on a locked ID card, it will appear right here and ring your notification bell.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <div key={r.id} className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">{r.requester_name}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-200'
                            : r.status === 'approved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-200'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-amber-200 font-semibold">Requested: {r.doc_label}</p>
                    <p className="text-zinc-300">Reason: &ldquo;{r.purpose}&rdquo;</p>
                    <p className="text-[11px] text-zinc-500">
                      {[r.requester_phone, r.requester_email].filter(Boolean).join(' · ') || 'No contact provided'} ·{' '}
                      {formatDateTime(r.created_at)}
                    </p>
                    {r.status === 'approved' ? (
                      <p className="mt-0.5 text-[11px] text-emerald-300">
                        Views used: {r.view_count}/{r.max_views}
                        {r.expires_at ? ` · Expires ${formatDateTime(r.expires_at)}` : ''}
                      </p>
                    ) : null}
                  </div>

                  {r.status === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={ttlByReq[r.id] ?? 60}
                        onChange={(e) => setTtlByReq((p) => ({ ...p, [r.id]: Number(e.target.value) }))}
                        aria-label="Approval duration"
                        className="rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-white"
                      >
                        <option value={15}>15 min</option>
                        <option value={60}>1 hour</option>
                        <option value={1440}>24 hours</option>
                      </select>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => decideRequest(r.id, 'approve')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 font-extrabold text-zinc-950 hover:bg-emerald-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => decideRequest(r.id, 'deny')}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-bold text-rose-200"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Deny
                      </button>
                    </div>
                  ) : r.status === 'approved' ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => decideRequest(r.id, 'revoke')}
                      className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-500/20"
                    >
                      Revoke Now
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add New Government ID / Protected Card */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 shadow-xl sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Lock className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg font-extrabold text-white">Add Encrypted ID / Document</h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          Stored encrypted (AES-256-GCM) in Supabase — <strong>never</strong> written onto your physical NFC chip and never shown publicly without your approval.
        </p>

        <form onSubmit={handleAdd} className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">Document Type</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as IdDocType)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-amber-400"
            >
              {ID_DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ID_DOC_META[t].defaultLabel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">Custom Label (optional)</label>
            <input
              value={docLabel}
              onChange={(e) => setDocLabel(e.target.value)}
              placeholder={meta.defaultLabel}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-amber-400"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">ID / Card Number *</label>
            <input
              required
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder={meta.placeholder}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 font-mono text-white outline-none focus:border-amber-400"
            />
            <p className="mt-1 text-[10px] text-amber-200/80">{meta.hint}</p>
          </div>
          <input
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            placeholder="Name on card"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-amber-400"
          />
          <input
            value={issuer}
            onChange={(e) => setIssuer(e.target.value)}
            placeholder="Issuer (e.g. UIDAI / Income Tax Dept)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-amber-400"
          />
          <input
            value={fileUrl}
            onChange={(e) => setFileUrl(e.target.value)}
            placeholder="Private https:// document scan link (optional)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-amber-400 sm:col-span-2"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note (e.g. expiry date or office copy)"
            className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-white outline-none focus:border-amber-400 sm:col-span-2"
          />
          <label className="flex items-center gap-2 text-zinc-300 sm:col-span-2">
            <input
              type="checkbox"
              checked={isShareable}
              onChange={(e) => setIsShareable(e.target.checked)}
              className="h-4 w-4 rounded accent-amber-400"
            />
            Show locked badge on my NFC card so visitors can send a <strong>Request to View</strong>
          </label>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 sm:col-span-2"
          >
            <Plus className="h-4 w-4" /> Encrypt &amp; Save to Vault
          </button>
        </form>
      </section>

      {/* Saved Vault Documents */}
      <section className="space-y-3 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-5 sm:p-6">
        <h2 className="text-base font-bold text-white flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          My Encrypted ID Cards ({docs.length})
        </h2>
        {docs.length === 0 ? (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-4 text-xs text-zinc-400">
            No ID cards saved yet. Add Aadhaar, PAN, Driving License, Passport, GST, or MSME above.
          </p>
        ) : (
          <div className="space-y-2.5">
            {docs.map((d) => {
              const rev = revealed[d.id];
              return (
                <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-4 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white">
                      🔒 {d.doc_label}{' '}
                      <span className="font-normal text-zinc-500">
                        {d.is_shareable ? '· Requestable on card' : '· Hidden from card'}
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-amber-300">
                      {rev ? rev.idNumber : d.masked_hint}
                    </p>
                    {rev?.notes ? <p className="mt-0.5 text-zinc-400">{rev.notes}</p> : null}
                    {rev?.fileUrl ? (
                      <a href={rev.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-block text-emerald-300 underline">
                        Open encrypted link
                      </a>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggleReveal(d.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-200 hover:border-amber-400"
                    >
                      {rev ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {rev ? 'Hide' : 'Reveal'}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => toggleShare(d)}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-200 hover:border-emerald-400"
                    >
                      {d.is_shareable ? 'Hide on Card' : 'Show on Card'}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => removeDoc(d.id)}
                      className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-200 hover:bg-rose-500/20"
                      aria-label={`Delete ${d.doc_label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
