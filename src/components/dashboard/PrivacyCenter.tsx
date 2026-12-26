'use client';

import { useState, useTransition } from 'react';
import { Check, Copy, Link2, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import {
  createSmartLinkAction,
  revokeSmartLinkAction,
  submitDeletionRequestAction,
  submitVerificationAction,
} from '@/app/dashboard/saas-actions';
import { Field, Notice, PrimaryButton, TextArea, TextInput } from '@/components/ui/form';
import type { SmartLinkRow } from '@/lib/platform/saas';
import { DEFAULT_PRIVACY_FLAGS, evaluateSmartLinkAccess } from '@/lib/security/smart-links';

export function PrivacyCenter({
  initialLinks,
  consents,
  deletions,
  verifications,
  businessNameDefault,
  siteOrigin,
}: {
  initialLinks: SmartLinkRow[];
  consents: Array<{ id: string; subject_email: string | null; subject_phone: string | null; purpose: string; policy_version: string; created_at: string }>;
  deletions: Array<{ id: string; reason: string | null; status: string; created_at: string }>;
  verifications: Array<{ id: string; gst_number: string | null; msme_number: string | null; business_legal_name: string | null; status: string; reviewer_note: string | null; created_at: string }>;
  businessNameDefault: string;
  siteOrigin: string;
}) {
  const [links, setLinks] = useState(initialLinks);
  const [label, setLabel] = useState('');
  const [greeting, setGreeting] = useState('');
  const [passcode, setPasscode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [maxViews, setMaxViews] = useState('');
  const [flags, setFlags] = useState({ ...DEFAULT_PRIVACY_FLAGS, show_upi: false });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [linkNotice, setLinkNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [gstNumber, setGstNumber] = useState('');
  const [msmeNumber, setMsmeNumber] = useState('');
  const [legalName, setLegalName] = useState(businessNameDefault);
  const [verifNotice, setVerifNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [delReason, setDelReason] = useState('');
  const [delNotice, setDelNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [pending, startTransition] = useTransition();

  const flagItems: Array<[keyof typeof flags, string]> = [
    ['show_phone', 'Phone'],
    ['show_email', 'Email'],
    ['show_whatsapp', 'WhatsApp'],
    ['show_upi', 'UPI QR'],
    ['show_location', 'Location'],
    ['show_catalog', 'Catalog'],
    ['show_links', 'Extra links'],
  ];

  return (
    <div className="space-y-6">
      {/* Smart Revocable Share Links */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Link2 className="h-5 w-5 text-emerald-400" />
          Smart Share Links &amp; Field-Level Privacy
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Generate temporary, revocable, or passcode-protected links that reveal only the fields you choose.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Link label *">
            <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Investor Pitch Deck / Trade Show" />
          </Field>
          <Field label="Custom greeting (optional)">
            <TextInput value={greeting} onChange={(e) => setGreeting(e.target.value)} placeholder="e.g. Great meeting you at SaaSBOOMi!" />
          </Field>
          <Field label="Passcode (optional)">
            <TextInput type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="Leave blank for open link" />
          </Field>
          <Field label="Max opens (optional)">
            <TextInput type="number" min={1} value={maxViews} onChange={(e) => setMaxViews(e.target.value)} placeholder="Unlimited" />
          </Field>
          <Field label="Expires at (optional)">
            <TextInput type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </Field>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-zinc-300">Visible fields on this link</p>
          <div className="flex flex-wrap gap-2">
            {flagItems.map(([key, name]) => (
              <label key={key} className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-200">
                <input
                  type="checkbox"
                  checked={flags[key]}
                  onChange={(e) => setFlags((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                {name}
              </label>
            ))}
          </div>
        </div>

        {linkNotice ? <div className="mt-3"><Notice tone={linkNotice.tone}>{linkNotice.text}</Notice></div> : null}

        <div className="mt-4">
          <PrimaryButton
            type="button"
            pending={pending}
            onClick={() => {
              setLinkNotice(null);
              startTransition(async () => {
                const res = await createSmartLinkAction({
                  label,
                  greeting,
                  passcode,
                  expiresAt,
                  maxViews: maxViews ? Number(maxViews) : null,
                  privacyFlags: flags,
                });
                if (!res.ok) {
                  setLinkNotice({ tone: 'error', text: res.error });
                  return;
                }
                setLinkNotice({ tone: 'success', text: `Created link: ${siteOrigin}/s/${res.data.token}` });
                setLabel('');
                setGreeting('');
                setPasscode('');
                setMaxViews('');
                setExpiresAt('');
                window.location.reload();
              });
            }}
          >
            Create smart link
          </PrimaryButton>
        </div>

        {links.length > 0 ? (
          <ul className="mt-5 space-y-2.5">
            {links.map((link) => {
              const status = evaluateSmartLinkAccess({
                revokedAt: link.revoked_at,
                expiresAt: link.expires_at,
                maxViews: link.max_views,
                viewCount: link.view_count,
              });
              const fullUrl = `${siteOrigin}/s/${link.token}`;
              return (
                <li key={link.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white">
                      {link.label}{' '}
                      {link.passcode_hash ? <Lock className="ml-1 inline h-3 w-3 text-amber-300" /> : null}
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] uppercase ${status === 'active' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                        {status.replace('_', ' ')}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-cyan-300">{fullUrl}</p>
                    <p className="text-[11px] text-zinc-500">
                      Views: {link.view_count}{link.max_views ? ` / ${link.max_views}` : ''}
                      {link.expires_at ? ` · Expires ${new Date(link.expires_at).toLocaleString('en-IN')}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(fullUrl).catch(() => undefined);
                        setCopiedId(link.id);
                        setTimeout(() => setCopiedId(null), 1800);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-200"
                    >
                      {copiedId === link.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === link.id ? 'Copied' : 'Copy'}
                    </button>
                    {status === 'active' ? (
                      <button
                        type="button"
                        onClick={() =>
                          startTransition(async () => {
                            const res = await revokeSmartLinkAction(link.id);
                            if (res.ok) setLinks((prev) => prev.map((l) => (l.id === link.id ? { ...l, revoked_at: new Date().toISOString() } : l)));
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-2.5 py-1.5 text-red-300 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      {/* GST / MSME Business Verification */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <ShieldCheck className="h-5 w-5 text-cyan-400" />
          Business Verification (GSTIN / MSME Udyam)
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Validated format submitted for manual founder verification badge. Automated GSP API lookup activates once GSP credentials are connected.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="Legal business name *">
            <TextInput value={legalName} onChange={(e) => setLegalName(e.target.value)} />
          </Field>
          <Field label="GSTIN (15 characters)">
            <TextInput value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} placeholder="33AABCU9603R1ZM" className="font-mono text-xs" />
          </Field>
          <Field label="MSME / Udyam number">
            <TextInput value={msmeNumber} onChange={(e) => setMsmeNumber(e.target.value)} placeholder="UDYAM-TN-02-0012345" className="font-mono text-xs" />
          </Field>
        </div>
        {verifNotice ? <div className="mt-3"><Notice tone={verifNotice.tone}>{verifNotice.text}</Notice></div> : null}
        <div className="mt-4">
          <PrimaryButton
            type="button"
            pending={pending}
            onClick={() => {
              setVerifNotice(null);
              startTransition(async () => {
                const res = await submitVerificationAction({ gstNumber, msmeNumber, businessLegalName: legalName });
                if (!res.ok) setVerifNotice({ tone: 'error', text: res.error });
                else setVerifNotice({ tone: 'success', text: 'Verification request submitted to the founder.' });
              });
            }}
          >
            Submit for verification badge
          </PrimaryButton>
        </div>
        {verifications.length > 0 ? (
          <ul className="mt-4 space-y-2 text-xs text-zinc-300">
            {verifications.map((v) => (
              <li key={v.id} className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
                <span className="font-bold uppercase text-cyan-300">{v.status}</span> · {v.business_legal_name} · {v.gst_number || v.msme_number}
                {v.reviewer_note ? ` · ${v.reviewer_note}` : ''}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* Consent Log & Data Deletion */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="text-lg font-bold text-white">Consent Log &amp; Data Deletion</h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Recent visitor consents ({consents.length}) and right-to-erasure request submission.
        </p>
        {consents.length > 0 ? (
          <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto text-[11px] text-zinc-400">
            {consents.map((c) => (
              <li key={c.id} className="rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2">
                {c.purpose} · {c.subject_email || c.subject_phone || 'visitor'} · v{c.policy_version} · {new Date(c.created_at).toLocaleDateString('en-IN')}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-4 space-y-2">
          <Field label="Request permanent data deletion (reviewed by founder)">
            <TextArea value={delReason} onChange={(e) => setDelReason(e.target.value)} placeholder="Optional reason for account/data removal" />
          </Field>
          {delNotice ? <Notice tone={delNotice.tone}>{delNotice.text}</Notice> : null}
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setDelNotice(null);
              startTransition(async () => {
                const res = await submitDeletionRequestAction(delReason);
                if (!res.ok) setDelNotice({ tone: 'error', text: res.error });
                else {
                  setDelReason('');
                  setDelNotice({ tone: 'success', text: 'Deletion request submitted. Founder review pending.' });
                }
              });
            }}
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-200 hover:bg-red-500/20"
          >
            Submit data deletion request
          </button>
          {deletions.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-zinc-400">
              {deletions.map((d) => (
                <li key={d.id}>Status: <strong className="uppercase text-amber-300">{d.status}</strong> ({new Date(d.created_at).toLocaleDateString('en-IN')})</li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>
    </div>
  );
}
