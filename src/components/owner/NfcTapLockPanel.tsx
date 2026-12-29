'use client';

import { useState, useTransition } from 'react';
import { Check, Copy, KeyRound, Lock, ShieldAlert, ShieldCheck, Unlock } from 'lucide-react';
import {
  deriveChipWriteLockPasswordAction,
  provisionNtag424KeyAction,
  toggleGlobalDashboardNfcLockAction,
  toggleGlobalNfcLockAction,
  toggleNtag424KeyActiveAction,
  toggleTenantDashboardNfcLockAction,
  toggleTenantNfcLockAction,
} from '@/app/owner/security/actions';

interface TenantLockRow {
  id: string;
  full_name: string;
  slug: string;
  card_uid?: string | null;
  nfc_tap_only: boolean;
  dashboard_nfc_lock_enabled?: boolean;
}

interface HardwareKeyRow {
  id: string;
  tag_uid_hex: string;
  key_label: string;
  last_counter: number;
  last_verified_at: string | null;
  is_active: boolean;
}

export function NfcTapLockPanel({
  initialGlobalEnabled,
  initialTtlMinutes,
  initialDashboardLockEnabled = true,
  initialDashboardUnlockMinutes = 15,
  initialTenants,
  initialKeys,
}: {
  initialGlobalEnabled: boolean;
  initialTtlMinutes: number;
  initialDashboardLockEnabled?: boolean;
  initialDashboardUnlockMinutes?: number;
  initialTenants: TenantLockRow[];
  initialKeys: HardwareKeyRow[];
}) {
  const [globalEnabled, setGlobalEnabled] = useState(initialGlobalEnabled);
  const [ttlMinutes, setTtlMinutes] = useState(initialTtlMinutes);
  const [dashLockEnabled, setDashLockEnabled] = useState(initialDashboardLockEnabled);
  const [dashUnlockMinutes, setDashUnlockMinutes] = useState(initialDashboardUnlockMinutes);
  const [tenants, setTenants] = useState(initialTenants);
  const [keys, setKeys] = useState(initialKeys);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  // NTAG 424 DNA key generator
  const [selectedTenantId, setSelectedTenantId] = useState(initialTenants[0]?.id ?? '');
  const [dnaUid, setDnaUid] = useState('');
  const [dnaLabel, setDnaLabel] = useState('NTAG424-Founder-Lock');
  const [provisioned, setProvisioned] = useState<{ uidHex: string; aesKeyHex: string; sdmUrlTemplate: string } | null>(null);

  // NTAG213/215/216 founder write-lock password generator
  const [ntagUid, setNtagUid] = useState('');
  const [derivedPwd, setDerivedPwd] = useState<{ uidHex: string; pwdHex: string; packHex: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copy = async (id: string, val: string) => {
    await navigator.clipboard?.writeText(val).catch(() => undefined);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const toggleGlobal = () => {
    const next = !globalEnabled;
    startTransition(async () => {
      const res = await toggleGlobalNfcLockAction({ enabled: next, tapSessionMinutes: ttlMinutes });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setGlobalEnabled(res.data.enabled);
      setTtlMinutes(res.data.tapSessionMinutes);
      setNotice({
        text: res.data.enabled
          ? 'GLOBAL NFC-ONLY LOCK ENABLED: Typing /c/<name> in Chrome now shows the locked screen unless unlocked by tapping the NFC card (or signed-in owner/founder).'
          : 'Global NFC-only lock turned off (individual locked cards remain protected).',
      });
    });
  };

  const toggleDashboardGlobal = () => {
    const next = !dashLockEnabled;
    startTransition(async () => {
      const res = await toggleGlobalDashboardNfcLockAction({ enabled: next, dashboardUnlockMinutes: dashUnlockMinutes });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setDashLockEnabled(res.data.enabled);
      setDashUnlockMinutes(res.data.dashboardUnlockMinutes);
      setNotice({
        text: res.data.enabled
          ? `Dashboard Tap-to-Unlock ON (${res.data.dashboardUnlockMinutes} min session). Members with linked NFC cards must tap their own card to open /dashboard.`
          : 'Dashboard Tap-to-Unlock turned OFF globally.',
      });
    });
  };

  const toggleDashboardTenant = (tenantId: string, current: boolean) => {
    startTransition(async () => {
      const res = await toggleTenantDashboardNfcLockAction({ tenantId, enabled: !current });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setTenants((prev) => prev.map((t) => (t.id === tenantId ? { ...t, dashboard_nfc_lock_enabled: !current } : t)));
      setNotice({ text: !current ? 'Member dashboard locked to NFC tap.' : 'Member dashboard lock bypassed (e.g. lost card replacement).' });
    });
  };

  const toggleTenant = (tenantId: string, current: boolean) => {
    startTransition(async () => {
      const res = await toggleTenantNfcLockAction({ tenantId, enabled: !current });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setTenants((prev) => prev.map((t) => (t.id === tenantId ? { ...t, nfc_tap_only: !current } : t)));
      setNotice({ text: !current ? 'Card locked to NFC tap only.' : 'Card unlocked for normal link viewing.' });
    });
  };

  const provisionDnaKey = (e: React.FormEvent) => {
    e.preventDefault();
    setProvisioned(null);
    startTransition(async () => {
      const res = await provisionNtag424KeyAction({
        tenantId: selectedTenantId,
        tagUidHex: dnaUid,
        keyLabel: dnaLabel,
      });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setProvisioned(res.data);
      setNotice({ text: `AES-128 key generated & encrypted in Supabase for UID ${res.data.uidHex}! Save it in NXP TagWriter now.` });
      setDnaUid('');
    });
  };

  const toggleKey = (keyId: string, currentActive: boolean) => {
    startTransition(async () => {
      const res = await toggleNtag424KeyActiveAction({ keyId, isActive: !currentActive });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setKeys((prev) => prev.map((k) => (k.id === keyId ? { ...k, is_active: !currentActive } : k)));
    });
  };

  const derivePwd = (e: React.FormEvent) => {
    e.preventDefault();
    setDerivedPwd(null);
    startTransition(async () => {
      const res = await deriveChipWriteLockPasswordAction(ntagUid);
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setDerivedPwd(res.data);
    });
  };

  return (
    <div className="space-y-5">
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

      {/* Dashboard NFC Tap-to-Unlock Switch */}
      <section className="rounded-3xl border border-emerald-500/40 bg-zinc-900/90 p-5 shadow-xl space-y-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              {dashLockEnabled ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              Dashboard Physical NFC Security Lock
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-white">
              {dashLockEnabled
                ? 'ON: Owners Must Tap Their Own NFC Card to Open /dashboard'
                : 'Dashboard Tap-to-Unlock Is OFF'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Even if someone unlocks the owner&apos;s phone, <code className="text-emerald-300">/dashboard</code>, <code className="text-emerald-300">/dashboard/standee</code>, and <code className="text-emerald-300">/dashboard/export</code> stay locked until the owner taps their bound physical NFC card (Web NFC UID on Android Chrome, or direct <code className="text-amber-200">/t/&lt;code&gt;</code> / <code className="text-amber-200">/t/tap</code> on iPhone &amp; Android). Members without any linked card stay accessible until assigned.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-[11px] text-zinc-400">
              Session (min)
              <input
                type="number"
                min={5}
                max={240}
                value={dashUnlockMinutes}
                onChange={(e) => setDashUnlockMinutes(Number(e.target.value) || 15)}
                className="ml-2 w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
              />
            </label>
            <button
              type="button"
              disabled={pending}
              onClick={toggleDashboardGlobal}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition ${
                dashLockEnabled
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
              }`}
            >
              {dashLockEnabled ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {dashLockEnabled ? 'Turn OFF Dashboard Lock' : 'Enable Dashboard NFC Lock'}
            </button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tenants.map((t) => {
            const lockedOn = t.dashboard_nfc_lock_enabled !== false;
            return (
              <div key={`dash-${t.id}`} className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-bold text-white">{t.full_name}</p>
                  <p className="truncate font-mono text-[10px] text-zinc-500">
                    {t.card_uid ? `UID ${t.card_uid}` : 'No card UID bound yet'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => toggleDashboardTenant(t.id, lockedOn)}
                  className={`shrink-0 rounded-xl border px-2.5 py-1 text-[10px] font-bold ${
                    lockedOn
                      ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-emerald-400'
                  }`}
                >
                  {lockedOn ? 'Tap Lock ON' : 'Bypassed'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Global NFC-Tap-Only Lock Switch */}
      <section className="rounded-3xl border border-amber-400/40 bg-zinc-900/90 p-5 shadow-xl space-y-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              {globalEnabled ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              NFC-Tap-Only Access Gate
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-white">
              {globalEnabled
                ? 'LOCKED: Profiles Open Only After NFC Tap'
                : 'Currently Open: Click to Block Direct Chrome URL Access'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              When ON, typing <code className="text-amber-200">/c/&lt;name&gt;</code> or{' '}
              <code className="text-amber-200">/c/&lt;name&gt;/vcard</code> in Google Chrome shows only the Velox branding lock screen (and hides members from <code className="text-zinc-300">/directory</code>). Cards unlock ONLY via a real NFC tap through <code className="text-emerald-300">/t/tap</code> (NTAG 424 DNA CMAC) or <code className="text-emerald-300">/t/&lt;code&gt;</code>, which issues a short-lived HttpOnly signed cookie.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-[11px] text-zinc-400">
              Unlock TTL (min)
              <input
                type="number"
                min={1}
                max={120}
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(Number(e.target.value) || 15)}
                className="ml-2 w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-white"
              />
            </label>
            <button
              type="button"
              disabled={pending}
              onClick={toggleGlobal}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold transition ${
                globalEnabled
                  ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                  : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
              }`}
            >
              {globalEnabled ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {globalEnabled ? 'Turn OFF Global Lock' : 'Enable NFC-Only Mode for ALL Cards'}
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-3 text-[11px] text-amber-100">
          <strong>Important before turning ON globally:</strong> Re-encode any old physical card currently storing{' '}
          <code>/c/&lt;name&gt;</code> to use either an NTAG 424 DNA chip pointing to <code>/t/tap?uid=...&amp;ctr=...&amp;cmac=...</code> or a card code pointing to <code>/t/&lt;CODE&gt;</code>. You (founder) and each signed-in card owner can always preview their own card.
        </div>

        {/* Per-Customer Lock Toggles */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tenants.map((t) => (
            <div key={t.id} className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950/75 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="truncate font-bold text-white">{t.full_name}</p>
                <p className="truncate font-mono text-[10px] text-zinc-500">/c/{t.slug}</p>
              </div>
              <button
                type="button"
                disabled={pending}
                onClick={() => toggleTenant(t.id, t.nfc_tap_only)}
                className={`shrink-0 rounded-xl border px-2.5 py-1 text-[10px] font-bold ${
                  t.nfc_tap_only
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-400'
                }`}
              >
                {t.nfc_tap_only ? 'NFC-Only ON' : 'Lock Card'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Two Cryptographic Hardware Tools */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* 1. NTAG 424 DNA AES-128 Key Generator (Unclonable!) */}
        <section className="space-y-4 rounded-3xl border border-emerald-500/35 bg-zinc-900/85 p-5 shadow-xl">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <KeyRound className="h-3.5 w-3.5" /> Bank-Grade Anti-Clone Lock
            </p>
            <h3 className="mt-1 text-base font-extrabold text-white">NTAG 424 DNA AES-128 Key Provisioner</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Generates a random 128-bit AES master key stored encrypted in Supabase. Even if someone copies the URL from Chrome, the chip&apos;s rolling counter &amp; CMAC block clones and replays.
            </p>
          </div>
          <form onSubmit={provisionDnaKey} className="space-y-2.5 text-xs">
            <select
              value={selectedTenantId}
              onChange={(e) => setSelectedTenantId(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name} (/c/{t.slug})
                </option>
              ))}
            </select>
            <input
              required
              value={dnaUid}
              onChange={(e) => setDnaUid(e.target.value)}
              placeholder="7-byte chip UID (14 hex chars, e.g. 04AABBCCDD1122)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-white"
            />
            <input
              value={dnaLabel}
              onChange={(e) => setDnaLabel(e.target.value)}
              placeholder="Key label"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-white"
            />
            <button
              type="submit"
              disabled={pending || !selectedTenantId}
              className="w-full rounded-xl bg-emerald-500 py-2.5 font-extrabold text-zinc-950 hover:bg-emerald-400"
            >
              Generate &amp; Register AES-128 Key
            </button>
          </form>

          {provisioned ? (
            <div className="space-y-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-[11px]">
              <p className="font-bold text-emerald-200">Program into NXP TagWriter / NFC Developer (shown once):</p>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950 px-2.5 py-1.5 font-mono text-emerald-300">
                <span className="truncate">{provisioned.aesKeyHex}</span>
                <button type="button" onClick={() => copy('aes', provisioned.aesKeyHex)} className="shrink-0">
                  {copiedKey === 'aes' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-950 px-2.5 py-1.5 font-mono text-amber-200">
                <span className="truncate">{provisioned.sdmUrlTemplate}</span>
                <button type="button" onClick={() => copy('sdm', provisioned.sdmUrlTemplate)} className="shrink-0">
                  {copiedKey === 'sdm' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          ) : null}

          {keys.length > 0 ? (
            <div className="space-y-1.5 border-t border-zinc-800 pt-3">
              {keys.map((k) => (
                <div key={k.id} className="flex items-center justify-between rounded-xl bg-zinc-950 px-3 py-2 text-[11px]">
                  <div>
                    <p className="font-mono font-bold text-white">{k.tag_uid_hex}</p>
                    <p className="text-zinc-500">Counter: {k.last_counter} · {k.key_label}</p>
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => toggleKey(k.id, k.is_active)}
                    className={`rounded-lg border px-2 py-1 font-bold ${
                      k.is_active ? 'border-rose-500/40 text-rose-300' : 'border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {k.is_active ? 'Revoke' : 'Restore'}
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* 2. NTAG213/215/216 Founder Write-Protection Password Generator */}
        <section className="space-y-4 rounded-3xl border border-cyan-500/35 bg-zinc-900/85 p-5 shadow-xl">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
              <ShieldAlert className="h-3.5 w-3.5" /> Anti-Overwrite Physical Lock
            </p>
            <h3 className="mt-1 text-base font-extrabold text-white">NTAG213 / 215 / 216 Write-Lock Password</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Chrome Web NFC cannot set chip password bits, so use <strong>NFC Tools Pro</strong> or <strong>NXP TagWriter</strong> to set this unique founder-only password on every card before selling. Buyers cannot overwrite your card — and only YOU can regenerate this password here to rewrite it later.
            </p>
          </div>
          <form onSubmit={derivePwd} className="space-y-2.5 text-xs">
            <input
              required
              value={ntagUid}
              onChange={(e) => setNtagUid(e.target.value)}
              aria-label="Chip UID"
              placeholder="Paste chip UID (e.g. 04:AA:BB:CC:DD:11:22)"
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-white"
            />
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-cyan-400 py-2.5 font-extrabold text-zinc-950 hover:bg-cyan-300"
            >
              Derive Unique Founder Write Password
            </button>
          </form>

          {derivedPwd ? (
            <div className="space-y-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/10 p-3 text-xs">
              <p className="text-[11px] text-cyan-100">Chip UID: <code className="font-mono">{derivedPwd.uidHex}</code></p>
              <div className="flex items-center justify-between rounded-lg bg-zinc-950 px-3 py-2 font-mono">
                <span className="text-zinc-400">PWD (4 bytes): <strong className="text-cyan-300">{derivedPwd.pwdHex}</strong></span>
                <button type="button" onClick={() => copy('pwd', derivedPwd.pwdHex)}>
                  {copiedKey === 'pwd' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-zinc-300" />}
                </button>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-zinc-950 px-3 py-2 font-mono">
                <span className="text-zinc-400">PACK (2 bytes): <strong className="text-amber-300">{derivedPwd.packHex}</strong></span>
                <button type="button" onClick={() => copy('pack', derivedPwd.packHex)}>
                  {copiedKey === 'pack' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-zinc-300" />}
                </button>
              </div>
              <p className="text-[10px] text-zinc-300">
                Set <strong>AUTH0</strong> to protect write pages (or enable Permanent Read-Only Lock in NFC Tools — note permanent lock cannot be undone even by you!).
              </p>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
