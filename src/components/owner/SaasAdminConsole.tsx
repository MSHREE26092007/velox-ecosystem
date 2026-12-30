'use client';

import { useState, useTransition } from 'react';
import { Check, Copy, Cpu, KeyRound, Layers, ShieldAlert, ShieldCheck, Trash2, Webhook } from 'lucide-react';
import {
  assignTenantPlanAction,
  createApiKeyAction,
  createWebhookAction,
  deleteWebhookAction,
  reviewDeletionAction,
  reviewVerificationAction,
  revokeApiKeyAction,
  testWebhookAction,
  updateClientThemeAction,
} from '@/app/owner/saas/actions';
import { Notice } from '@/components/ui/form';
import { CARD_THEMES, type CardTheme } from '@/lib/security/smart-links';
import { formatDate, formatDateTime } from '@/lib/format';

interface SaasData {
  plans: Array<{ id: string; name: string; price_inr_monthly: number; max_cards: number; max_smart_links: number }>;
  subscriptions: Array<{ tenant_id: string; plan_id: string; status: string }>;
  tenants: Array<{ id: string; full_name: string; business_name: string | null; owner_email: string; slug: string; provisioning_state: string; card_theme?: string }>;
  verifications: Array<{ id: string; tenant_id: string; gst_number: string | null; msme_number: string | null; business_legal_name: string | null; status: string; created_at: string; tenants?: { full_name?: string; slug?: string } | null }>;
  deletions: Array<{ id: string; tenant_id: string; reason: string | null; status: string; created_at: string; tenants?: { full_name?: string; slug?: string; owner_email?: string } | null }>;
  apiKeys: Array<{ id: string; name: string; key_prefix: string; scope: string; last_used_at: string | null; revoked_at: string | null; created_at: string }>;
  webhooks: Array<{ id: string; name: string; url: string; events: string[]; is_active: boolean; created_at: string }>;
  deliveries: Array<{ id: string; webhook_id: string; event_type: string; status_code: number | null; ok: boolean; error_text: string | null; created_at: string }>;
  audit: Array<{ id: string; actor_label: string | null; action: string; target_type: string | null; target_id: string | null; created_at: string }>;
}

const EXTERNAL_MATRIX = [
  { group: 'AI Suite', item: 'Digital Twin, Voice Receptionist, Multilingual AI, Proposals, Negotiation, OCR', needs: 'GEMINI_API_KEY or OPENAI_API_KEY (+ optional STT/TTS provider)' },
  { group: 'Wallets', item: 'Apple Wallet (.pkpass) & Google Wallet JWT passes', needs: 'Apple Developer Pass Type cert + Google Wallet Issuer Service Account' },
  { group: 'Payments & Billing', item: 'Automated subscriptions, commissions, payouts & e-invoices', needs: 'Razorpay / Stripe API keys & webhook secret' },
  { group: 'Messaging', item: 'WhatsApp AI Cloud API & automated email/SMS follow-ups', needs: 'Meta WhatsApp Business API token + Resend / SMS provider key' },
  { group: 'India APIs', item: 'Automated GSTIN/MSME lookup, ONDC & IndiaMART lead sync', needs: 'GSP Sandbox/Protean API key, ONDC signing keys, IndiaMART CRM key' },
  { group: 'Smart Hardware', item: 'NTAG 424 DNA CMAC, E-ink, LED indicator, Biometrics, AR, GPS tracking', needs: 'Compatible NFC/BLE hardware devices & vendor SDK keys' },
];

export function SaasAdminConsole({ initial }: { initial: SaasData }) {
  const [subMap, setSubMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.subscriptions.map((s) => [s.tenant_id, s.plan_id]))
  );
  const [themeMap, setThemeMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.tenants.map((t) => [t.id, t.card_theme ?? 'emerald']))
  );
  const [keyName, setKeyName] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [hookName, setHookName] = useState('');
  const [hookUrl, setHookUrl] = useState('');
  const [newSecret, setNewSecret] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      {/* Subscriptions & Card Themes */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <Layers className="h-5 w-5 text-emerald-400" />
          Subscriptions, Plans &amp; Card Themes
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          {initial.plans.map((p) => (
            <div key={p.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3 text-xs">
              <p className="font-bold text-white">{p.name}</p>
              <p className="font-mono text-emerald-300">₹{p.price_inr_monthly}/mo</p>
              <p className="text-[11px] text-zinc-500">{p.max_cards} cards · {p.max_smart_links} smart links</p>
            </div>
          ))}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="text-[11px] uppercase text-zinc-500">
              <tr>
                <th className="py-2 pr-3">Client</th>
                <th className="py-2 pr-3">Slug</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2">Card Theme</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {initial.tenants.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-white">{t.full_name}</p>
                    <p className="text-[11px] text-zinc-500">{t.owner_email}</p>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-zinc-300">/c/{t.slug}</td>
                  <td className="py-2.5 pr-3">
                    <select
                      aria-label={`Plan for ${t.full_name}`}
                      value={subMap[t.id] ?? 'starter'}
                      disabled={pending}
                      onChange={(e) => {
                        const planId = e.target.value;
                        setSubMap((prev) => ({ ...prev, [t.id]: planId }));
                        startTransition(async () => {
                          const res = await assignTenantPlanAction(t.id, planId);
                          setNotice(res.ok ? { tone: 'success', text: `Assigned ${planId} to ${t.full_name}.` } : { tone: 'error', text: res.error });
                        });
                      }}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      {initial.plans.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5">
                    <select
                      aria-label={`Theme for ${t.full_name}`}
                      value={themeMap[t.id] ?? 'emerald'}
                      disabled={pending}
                      onChange={(e) => {
                        const theme = e.target.value as CardTheme;
                        const prev = themeMap[t.id] ?? 'emerald';
                        setThemeMap((m) => ({ ...m, [t.id]: theme }));
                        startTransition(async () => {
                          const res = await updateClientThemeAction(t.id, theme);
                          if (!res.ok) setThemeMap((m) => ({ ...m, [t.id]: prev }));
                          setNotice(res.ok ? { tone: 'success', text: `Updated theme for /c/${t.slug} to ${theme}.` } : { tone: 'error', text: res.error });
                        });
                      }}
                      className="rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      {CARD_THEMES.map((th) => (
                        <option key={th.id} value={th.id}>{th.label}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Verification & Deletion Queues */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
            GST / MSME Verification ({initial.verifications.length})
          </h2>
          {initial.verifications.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">No verification requests yet.</p>
          ) : (
            <ul className="mt-3 space-y-2.5 text-xs">
              {initial.verifications.map((v) => (
                <li key={v.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
                  <p className="font-bold text-white">
                    {v.business_legal_name || v.tenants?.full_name} <span className="ml-1 text-[10px] uppercase text-cyan-300">{v.status}</span>
                  </p>
                  <p className="font-mono text-[11px] text-zinc-400">{[v.gst_number, v.msme_number].filter(Boolean).join(' · ')}</p>
                  {v.status === 'pending' ? (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => startTransition(async () => { await reviewVerificationAction(v.id, 'verified'); window.location.reload(); })}
                        className="rounded-lg bg-emerald-500 px-3 py-1 font-bold text-zinc-950"
                      >
                        Verify badge
                      </button>
                      <button
                        type="button"
                        onClick={() => startTransition(async () => { await reviewVerificationAction(v.id, 'rejected'); window.location.reload(); })}
                        className="rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300"
                      >
                        Reject
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <ShieldAlert className="h-5 w-5 text-red-400" />
            Data Deletion Requests ({initial.deletions.length})
          </h2>
          {initial.deletions.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">No deletion requests pending.</p>
          ) : (
            <ul className="mt-3 space-y-2.5 text-xs">
              {initial.deletions.map((d) => (
                <li key={d.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/75 p-3">
                  <p className="font-bold text-white">
                    {d.tenants?.full_name ?? 'Client'} <span className="ml-1 text-[10px] uppercase text-amber-300">{d.status}</span>
                  </p>
                  <p className="text-[11px] text-zinc-400">{d.reason || 'No reason provided'}</p>
                  {d.status === 'pending' ? (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => startTransition(async () => { await reviewDeletionAction(d.id, 'approved'); window.location.reload(); })}
                        className="rounded-lg bg-red-500 px-3 py-1 font-bold text-white"
                      >
                        Approve &amp; Suspend
                      </button>
                      <button
                        type="button"
                        onClick={() => startTransition(async () => { await reviewDeletionAction(d.id, 'dismissed'); window.location.reload(); })}
                        className="rounded-lg border border-zinc-700 px-3 py-1 text-zinc-300"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* API Keys & Webhooks */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <KeyRound className="h-5 w-5 text-amber-300" />
            REST API Keys (<code>/api/v1/clients</code>)
          </h2>
          <div className="mt-3 flex gap-2">
            <input
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="Key name (e.g. CRM Sync)"
              className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              disabled={pending || keyName.trim().length < 2}
              onClick={() =>
                startTransition(async () => {
                  const res = await createApiKeyAction(keyName);
                  if (res.ok) {
                    setNewKey(res.data.key);
                    setKeyName('');
                  } else setNotice({ tone: 'error', text: res.error });
                })
              }
              className="shrink-0 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-zinc-950"
            >
              Generate key
            </button>
          </div>
          {newKey ? (
            <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <p className="font-bold text-amber-200">Copy now — shown once only:</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-white">{newKey}</code>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(newKey).catch(() => undefined);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="shrink-0 rounded-lg border border-amber-400/50 px-2 py-1 text-amber-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          ) : null}
          <ul className="mt-3 space-y-2 text-xs">
            {initial.apiKeys.map((k) => (
              <li key={k.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
                <div>
                  <p className="font-semibold text-white">{k.name} <code className="ml-1 font-mono text-[11px] text-zinc-400">{k.key_prefix}…</code></p>
                  <p className="text-[11px] text-zinc-500">{k.revoked_at ? 'Revoked' : k.last_used_at ? `Used ${formatDate(k.last_used_at)}` : 'Active · unused'}</p>
                </div>
                {!k.revoked_at ? (
                  <button
                    type="button"
                    onClick={() => startTransition(async () => { await revokeApiKeyAction(k.id); window.location.reload(); })}
                    className="rounded-lg border border-red-500/40 px-2.5 py-1 text-red-300"
                  >
                    Revoke
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Webhook className="h-5 w-5 text-emerald-400" />
            Outbound Webhooks (HMAC-SHA256)
          </h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <input
              value={hookName}
              onChange={(e) => setHookName(e.target.value)}
              placeholder="Webhook name"
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white"
            />
            <input
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://hooks.example.com/velox"
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <button
            type="button"
            disabled={pending || !hookName.trim() || !hookUrl.trim()}
            onClick={() =>
              startTransition(async () => {
                const res = await createWebhookAction({ name: hookName, url: hookUrl, events: ['card_request.created', 'card_request.approved'] });
                if (res.ok) {
                  setNewSecret(res.data.secret);
                  setHookName('');
                  setHookUrl('');
                } else setNotice({ tone: 'error', text: res.error });
              })
            }
            className="mt-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zinc-950"
          >
            Add webhook
          </button>
          {newSecret ? (
            <p className="mt-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 font-mono text-[11px] text-emerald-200 break-all">
              Signing secret (save now): {newSecret}
            </p>
          ) : null}
          <ul className="mt-3 space-y-2 text-xs">
            {initial.webhooks.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">{w.name}</p>
                  <p className="truncate font-mono text-[11px] text-zinc-400">{w.url}</p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => startTransition(async () => { await testWebhookAction(w.id); setNotice({ tone: 'success', text: 'Test ping dispatched — refresh to inspect delivery log.' }); })}
                    className="rounded-lg border border-cyan-500/40 px-2.5 py-1 text-cyan-200"
                  >
                    Ping
                  </button>
                  <button
                    type="button"
                    onClick={() => startTransition(async () => { await deleteWebhookAction(w.id); window.location.reload(); })}
                    className="rounded-lg border border-zinc-700 p-1.5 text-zinc-400 hover:text-red-300"
                    aria-label="Delete webhook"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {initial.deliveries.length > 0 ? (
            <ul className="mt-3 max-h-32 space-y-1 overflow-y-auto border-t border-zinc-800 pt-2 text-[11px] text-zinc-400">
              {initial.deliveries.slice(0, 10).map((d) => (
                <li key={d.id}>
                  <span className={d.ok ? 'text-emerald-300' : 'text-red-300'}>{d.ok ? 'OK' : 'FAIL'}</span> · {d.event_type} · HTTP {d.status_code ?? '—'} {d.error_text ? `(${d.error_text})` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </div>

      {/* Audit Log */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
        <h2 className="text-base font-bold text-white">Security &amp; Admin Audit Log ({initial.audit.length})</h2>
        <ul className="mt-3 max-h-60 space-y-1.5 overflow-y-auto text-xs text-zinc-300">
          {initial.audit.map((row) => (
            <li key={row.id} className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-3 py-2">
              <span className="font-mono font-bold text-emerald-300">{row.action}</span> · {row.actor_label || 'founder'} · {row.target_type ?? ''} {row.target_id ? `(${row.target_id.slice(0, 8)}…)` : ''} · {formatDateTime(row.created_at)}
            </li>
          ))}
        </ul>
      </section>

      {/* Honest External Integrations & Hardware Matrix */}
      <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/75 p-5 shadow-xl">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Cpu className="h-5 w-5 text-cyan-400" />
          Phase 2+ External Integrations &amp; Hardware Requirements
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Deliberately separated (no fake buttons or mock stubs). Each capability activates once real credentials, approvals, or compatible hardware are connected.
        </p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {EXTERNAL_MATRIX.map((row) => (
            <div key={row.group} className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs">
              <p className="font-bold text-cyan-300">{row.group}</p>
              <p className="mt-1 text-zinc-200">{row.item}</p>
              <p className="mt-1 text-[11px] text-zinc-500">Requires: {row.needs}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
