'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  autoGenerateAndSaveCardLockAction,
  listNtag216LocksAction,
  markNtag216HardwareAppliedAction,
  toggleNtag216WriteLockAction,
  verifyNtag216WritePasswordAction,
  type Ntag216LockRecord,
} from '@/app/admin/encode/lock-actions';
import { formatDate } from '@/lib/format';

export function Ntag216PasswordLockPanel({
  tenantId,
  tenantName,
  activeUid,
  refreshToken = 0,
}: {
  tenantId: string | null;
  tenantName: string | null;
  activeUid: string | null;
  refreshToken?: number;
}) {
  const [locks, setLocks] = useState<Ntag216LockRecord[]>([]);
  const [uidInput, setUidInput] = useState(activeUid ?? '');
  const [currentLock, setCurrentLock] = useState<Ntag216LockRecord | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [revealVault, setRevealVault] = useState<Record<string, boolean>>({});
  const [testPwd, setTestPwd] = useState('');
  const [testResult, setTestResult] = useState<'idle' | 'ok' | 'bad'>('idle');
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  const loadVault = useCallback(async () => {
    const res = await listNtag216LocksAction();
    if (res.ok) {
      setLocks(res.data);
      if (activeUid) {
        const clean = activeUid.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const found = res.data.find((l) => l.card_uid === clean);
        if (found) setCurrentLock(found);
      }
    }
  }, [activeUid]);

  useEffect(() => {
    void loadVault();
  }, [loadVault, refreshToken]);

  useEffect(() => {
    if (activeUid) {
      setUidInput(activeUid);
      const clean = activeUid.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
      const found = locks.find((l) => l.card_uid === clean);
      setCurrentLock(found ?? null);
      setTestResult('idle');
    }
  }, [activeUid, locks]);

  const copyText = async (id: string, val: string) => {
    await navigator.clipboard?.writeText(val).catch(() => undefined);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  const generateOrFetchLock = (uidOverride?: string) => {
    const target = (uidOverride ?? uidInput).trim();
    if (!target) {
      setNotice({ text: 'Read an NFC card or paste the NTAG 216 UID first.', isError: true });
      return;
    }
    setNotice(null);
    setTestResult('idle');
    startTransition(async () => {
      const res = await autoGenerateAndSaveCardLockAction({
        tenantId,
        cardUid: target,
        chipModel: 'NTAG216',
      });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setCurrentLock(res.data);
      setNotice({
        text: `Password lock saved in Supabase for UID ${res.data.card_uid}. Only your admin dashboard can view this password.`,
      });
      await loadVault();
    });
  };

  const toggleHardwareApplied = () => {
    if (!currentLock) return;
    const next = !currentLock.hardware_applied_at;
    startTransition(async () => {
      const res = await markNtag216HardwareAppliedAction({
        lockId: currentLock.id,
        applied: next,
      });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      const updatedAt = next ? new Date().toISOString() : null;
      setCurrentLock((prev) => (prev ? { ...prev, hardware_applied_at: updatedAt } : null));
      setLocks((prev) =>
        prev.map((l) => (l.id === currentLock.id ? { ...l, hardware_applied_at: updatedAt } : l)),
      );
      setNotice({
        text: next
          ? 'Marked as physically password-locked on the NTAG 216 chip.'
          : 'Cleared physical lock confirmation.',
      });
    });
  };

  const toggleWriteLock = (lock: Ntag216LockRecord) => {
    const next = !lock.is_write_locked;
    startTransition(async () => {
      const res = await toggleNtag216WriteLockAction({
        lockId: lock.id,
        isWriteLocked: next,
      });
      if (!res.ok) {
        setNotice({ text: res.error, isError: true });
        return;
      }
      setLocks((prev) => prev.map((l) => (l.id === lock.id ? { ...l, is_write_locked: next } : l)));
      if (currentLock?.id === lock.id) {
        setCurrentLock({ ...currentLock, is_write_locked: next });
      }
    });
  };

  const runVerifyTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentLock || !testPwd.trim()) return;
    startTransition(async () => {
      const res = await verifyNtag216WritePasswordAction({
        cardUid: currentLock.card_uid,
        password: testPwd,
      });
      setTestResult(res.ok && res.data.valid ? 'ok' : 'bad');
    });
  };

  return (
    <section className="space-y-4 rounded-3xl border border-amber-400/35 bg-zinc-900/85 p-5 shadow-xl">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <KeyRound className="h-3.5 w-3.5" />
            NTAG 216 Write-Password Lock (Admin Vault)
          </p>
          <h3 className="mt-1 text-base font-extrabold text-white">
            Auto-Generated Per-Card Password Lock
          </h3>
          <p className="mt-0.5 text-xs text-zinc-400">
            Every NTAG 216 card gets its own unique password stored encrypted in your Supabase vault — visible only to you. Anyone trying to overwrite a locked card here (or on the physical chip after you apply PWD/PACK) is blocked and asked for your password.
          </p>
        </div>
        {currentLock ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold ${
              currentLock.is_write_locked
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-zinc-700 bg-zinc-950 text-zinc-400'
            }`}
          >
            {currentLock.is_write_locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            {currentLock.is_write_locked ? 'Write-Locked' : 'Unlocked'}
          </span>
        ) : null}
      </div>

      {/* Generate / Fetch Password */}
      <div className="flex flex-wrap gap-2 text-xs">
        <input
          value={uidInput}
          onChange={(e) => setUidInput(e.target.value)}
          aria-label="Chip UID"
          placeholder="NTAG 216 Chip UID (e.g. 04:AA:BB:CC:DD:11:22)"
          className="min-w-[200px] flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 font-mono text-white outline-none focus:border-amber-400"
        />
        <button
          type="button"
          disabled={pending}
          onClick={() => generateOrFetchLock()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 font-extrabold text-zinc-950 hover:bg-amber-300 disabled:opacity-50"
        >
          <Lock className="h-3.5 w-3.5" />
          {currentLock ? 'Load / Sync Lock Password' : 'Auto-Generate & Lock Card'}
        </button>
      </div>

      {notice ? (
        <p
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            notice.isError
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          {notice.text}
        </p>
      ) : null}

      {/* Active Card Password & NTAG 216 Hardware Instructions */}
      {currentLock ? (
        <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-zinc-950/90 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-bold text-amber-200">
                UID: {currentLock.card_uid}
                {tenantName ? ` · ${tenantName}` : ''}
              </p>
              <p className="text-[11px] text-zinc-400">
                Chip: {currentLock.chip_model}
                {currentLock.hardware_applied_at
                  ? ` · Physical lock applied ${formatDate(currentLock.hardware_applied_at)}`
                  : ' · Apply PWD/PACK below in NFC Tools / TagWriter to lock physical chip'}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={pending}
                onClick={toggleHardwareApplied}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                  currentLock.hardware_applied_at
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {currentLock.hardware_applied_at ? 'Chip Locked' : 'Mark Chip Locked'}
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => toggleWriteLock(currentLock)}
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-amber-400"
              >
                {currentLock.is_write_locked ? 'Disable Lock' : 'Re-Enable Lock'}
              </button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2.5 font-mono">
              <div>
                <p className="text-[10px] font-sans font-bold uppercase text-cyan-200">
                  PWD (Page 0xE5 · 4 bytes)
                </p>
                <p className="text-base font-extrabold tracking-widest text-white">{currentLock.pwd_hex}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText('pwd', currentLock.pwd_hex)}
                className="rounded-lg border border-cyan-400/40 bg-zinc-950 p-2 text-cyan-200 hover:bg-zinc-900"
                aria-label="Copy PWD"
              >
                {copied === 'pwd' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 font-mono">
              <div>
                <p className="text-[10px] font-sans font-bold uppercase text-amber-200">
                  PACK (Page 0xE6 · 2 bytes)
                </p>
                <p className="text-base font-extrabold tracking-widest text-white">{currentLock.pack_hex}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText('pack', currentLock.pack_hex)}
                className="rounded-lg border border-amber-400/40 bg-zinc-950 p-2 text-amber-200 hover:bg-zinc-900"
                aria-label="Copy PACK"
              >
                {copied === 'pack' ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-black/70 p-3 text-[11px] leading-relaxed text-zinc-300 space-y-1">
            <p className="font-bold text-white">Exact NTAG 216 Physical Lock Settings (NFC Tools Pro / NXP TagWriter):</p>
            <p>1. Set <strong>PWD</strong> (page <code>0xE5</code>) to <code className="text-cyan-300">{currentLock.pwd_hex}</code> and <strong>PACK</strong> (page <code>0xE6</code>) to <code className="text-amber-300">{currentLock.pack_hex}</code>.</p>
            <p>2. Set <strong>AUTH0</strong> (page <code>0xE3</code>, byte 3) to <code className="text-emerald-300">0x04</code> (locks all user data pages <code>04h–E1h</code>).</p>
            <p>3. Keep <strong>PROT</strong> (page <code>0xE4</code>, bit 7) = <code className="text-emerald-300">0</code> (<strong>Write-Only Protection</strong> — phones tap &amp; read freely; overwriting asks for your password!).</p>
            <p className="text-amber-200/90">
              Note: Android Chrome&apos;s Web NFC cannot write NTAG 216 hardware config pages <code>0xE3–0xE6</code>, so apply PWD/PACK once in NFC Tools / TagWriter. Inside this site, rewriting this card already asks for this password.
            </p>
          </div>

          <form onSubmit={runVerifyTest} className="flex flex-wrap items-center gap-2 pt-1">
            <input
              value={testPwd}
              onChange={(e) => {
                setTestPwd(e.target.value);
                setTestResult('idle');
              }}
              placeholder="Test password prompt (enter 8 hex chars)"
              className="min-w-[180px] flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-xs text-white"
            />
            <button
              type="submit"
              disabled={pending}
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-200"
            >
              Verify Password
            </button>
            {testResult === 'ok' ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Matches!
              </span>
            ) : testResult === 'bad' ? (
              <span className="text-[11px] font-bold text-rose-300">Wrong password</span>
            ) : null}
          </form>
        </div>
      ) : null}

      {/* Founder Vault Table */}
      {locks.length > 0 ? (
        <div className="space-y-2 border-t border-zinc-800 pt-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Saved Password Vault ({locks.length} {locks.length === 1 ? 'card' : 'cards'})
          </p>
          <div className="max-h-60 overflow-y-auto space-y-1.5">
            {locks.map((l) => {
              const shown = Boolean(revealVault[l.id]);
              return (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <p className="truncate font-mono font-bold text-white">
                      {l.card_uid}{' '}
                      <span className="font-sans font-normal text-zinc-400">
                        {l.member_name ? `· ${l.member_name}` : ''}
                      </span>
                    </p>
                    <p className="font-mono text-zinc-400">
                      PWD: <strong className="text-cyan-300">{shown ? l.pwd_hex : '••••••••'}</strong> · PACK:{' '}
                      <strong className="text-amber-300">{shown ? l.pack_hex : '••••'}</strong>
                      {l.hardware_applied_at ? ' · Chip Locked' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRevealVault((r) => ({ ...r, [l.id]: !r[l.id] }))}
                      className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300 hover:text-white"
                      aria-label={shown ? 'Hide password' : 'Show password'}
                    >
                      {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(`vault-${l.id}`, l.pwd_hex)}
                      className="rounded-lg border border-zinc-700 px-2 py-1 font-semibold text-zinc-200 hover:border-amber-400"
                    >
                      {copied === `vault-${l.id}` ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentLock(l);
                        setUidInput(l.card_uid);
                      }}
                      className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 font-semibold text-amber-200"
                    >
                      Open
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
