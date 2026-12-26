'use client';

import { useState, useTransition } from 'react';
import { Award, Cpu, ShieldAlert } from 'lucide-react';
import {
  registerNtag424KeyAction,
  runImpersonationScanAction,
  updateImpersonationAlertAction,
  verifyAndSignCredentialAction,
} from '@/app/dashboard/features50-actions';
import { Notice } from '@/components/ui/form';

interface Props {
  tenants: Array<{ id: string; full_name: string; slug: string }>;
  credentials: Array<{ id: string; title: string; issuer: string; status: string; signer_key_id: string | null; tenants?: { full_name?: string; slug?: string } | null }>;
  alerts: Array<{ id: string; candidate_slug: string | null; candidate_name: string | null; matched_slug: string | null; risk_score: number; reasons: string[]; status: string }>;
  hardwareKeys: Array<{ id: string; tag_uid_hex: string; key_label: string; last_counter: number; last_verified_at: string | null }>;
}

export function SecurityAdminConsole({ tenants, credentials, alerts, hardwareKeys }: Props) {
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
  const [uidHex, setUidHex] = useState('');
  const [aesHex, setAesHex] = useState('');

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* Impersonation Scanner (#50) */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <ShieldAlert className="h-5 w-5 text-red-400" />
            Business Impersonation Detection ({alerts.length})
          </h2>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await runImpersonationScanAction();
                if (res.ok) {
                  setNotice({ tone: 'success', text: `Scanned ${res.data.scannedRequests} pending request(s), created ${res.data.alertsCreated} alert(s).` });
                  window.location.reload();
                } else setNotice({ tone: 'error', text: res.error });
              })
            }
            className="rounded-xl bg-red-500 px-3.5 py-2 text-xs font-bold text-white"
          >
            Run impersonation scan
          </button>
        </div>
        {alerts.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">No open impersonation alerts.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-xs">
            {alerts.map((a) => (
              <li key={a.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
                <p className="font-bold text-white">
                  {a.candidate_name} (<code>/c/{a.candidate_slug}</code>) vs <code>/c/{a.matched_slug}</code> · Risk {a.risk_score}/100 <span className="ml-1 text-[10px] uppercase text-amber-300">{a.status}</span>
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">{(a.reasons ?? []).join(' · ')}</p>
                {a.status === 'open' ? (
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => startTransition(async () => { await updateImpersonationAlertAction(a.id, 'confirmed_fraud'); window.location.reload(); })} className="rounded-lg bg-red-500 px-2.5 py-1 font-bold text-white">Flag fraud</button>
                    <button type="button" onClick={() => startTransition(async () => { await updateImpersonationAlertAction(a.id, 'dismissed'); window.location.reload(); })} className="rounded-lg border border-zinc-700 px-2.5 py-1 text-zinc-300">Dismiss</button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Ed25519 Signed Credentials Queue (#42, #48) */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-xl">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Award className="h-5 w-5 text-emerald-400" />
          Credential Verification &amp; Ed25519 Signing Queue ({credentials.length})
        </h2>
        <ul className="mt-3 space-y-2 text-xs">
          {credentials.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
              <div>
                <p className="font-bold text-white">{c.title} · {c.issuer} <span className="ml-1 text-[10px] uppercase text-cyan-300">{c.status}</span></p>
                <p className="text-[11px] text-zinc-400">{c.tenants?.full_name ?? 'Member'} {c.signer_key_id ? `· Key ${c.signer_key_id}` : ''}</p>
              </div>
              {c.status === 'pending' ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => startTransition(async () => { const res = await verifyAndSignCredentialAction(c.id); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-zinc-950"
                >
                  Verify &amp; Sign (Ed25519)
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {/* NTAG 424 DNA Hardware Key Registry (#41) */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-5 shadow-xl">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Cpu className="h-5 w-5 text-cyan-400" />
          Cryptographic NFC Key Registry (NTAG 424 DNA)
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Registers encrypted AES-128 keys for <code>GET /api/nfc/verify?uid=…&amp;ctr=…&amp;cmac=…</code> (RFC 4493 CMAC + replay counter check). Requires NTAG 424 DNA chips — standard NTAG215/216 tags cannot compute AES CMAC.
        </p>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
          <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-white">
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>{t.full_name} (/c/{t.slug})</option>
            ))}
          </select>
          <input value={uidHex} onChange={(e) => setUidHex(e.target.value)} placeholder="UID 14 hex (04A1…)" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-white" />
          <input type="password" value={aesHex} onChange={(e) => setAesHex(e.target.value)} placeholder="AES-128 key 32 hex" className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-white" />
        </div>
        <button
          type="button"
          disabled={pending || !tenantId || !uidHex.trim() || !aesHex.trim()}
          onClick={() => startTransition(async () => { const res = await registerNtag424KeyAction({ tenantId, tagUidHex: uidHex, aesKeyHex: aesHex }); if (res.ok) window.location.reload(); else setNotice({ tone: 'error', text: res.error }); })}
          className="mt-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-zinc-950"
        >
          Register NTAG 424 key
        </button>
        <ul className="mt-3 space-y-1.5 text-xs">
          {hardwareKeys.map((k) => (
            <li key={k.id} className="rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2 font-mono">
              {k.tag_uid_hex} · {k.key_label} · counter={k.last_counter}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
