'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Fingerprint, Loader2, ShieldCheck, Trash2 } from 'lucide-react';

type PasskeyRow = {
  id: string;
  device_label: string;
  algorithm: number;
  last_used_at: string | null;
  created_at: string;
};

function b64uToBytes(input: string): Uint8Array {
  const norm = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bufToB64u(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function PasskeySecurityPanel({ heading = 'Biometric Passkey Lock (Face ID / Fingerprint)' }: { heading?: string }) {
  const [passkeys, setPasskeys] = useState<PasskeyRow[]>([]);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [busy, setBusy] = useState<'load' | 'register' | 'verify' | string | null>('load');
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [supported, setSupported] = useState(true);

  const load = useCallback(async () => {
    setBusy('load');
    try {
      const res = await fetch('/api/webauthn', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { passkeys?: PasskeyRow[] };
        setPasskeys(data.passkeys ?? []);
      }
    } catch {
      // ignore initial list failure silently
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && Boolean(window.PublicKeyCredential && navigator.credentials));
    void load();
  }, [load]);

  const handleRegister = async () => {
    setMessage(null);
    setBusy('register');
    try {
      const optRes = await fetch('/api/webauthn/register/options', { method: 'POST' });
      const opts = await optRes.json();
      if (!optRes.ok) throw new Error(opts.error || 'Could not start passkey setup.');

      const cred = (await navigator.credentials.create({
        publicKey: {
          ...opts,
          challenge: b64uToBytes(opts.challenge),
          user: { ...opts.user, id: b64uToBytes(opts.user.id) },
          excludeCredentials: (opts.excludeCredentials ?? []).map((c: { id: string; type: 'public-key'; transports?: AuthenticatorTransport[] }) => ({
            ...c,
            id: b64uToBytes(c.id),
          })),
        },
      })) as PublicKeyCredential | null;

      if (!cred) throw new Error('Passkey registration was cancelled.');
      const response = cred.response as AuthenticatorAttestationResponse;
      const verifyRes = await fetch('/api/webauthn/register/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientDataJSON: bufToB64u(response.clientDataJSON),
          attestationObject: bufToB64u(response.attestationObject),
          deviceLabel: deviceLabel.trim() || 'My Device Passkey',
          transports: typeof response.getTransports === 'function' ? response.getTransports() : [],
        }),
      });
      const out = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(out.error || 'Verification failed.');
      setDeviceLabel('');
      setMessage({ kind: 'ok', text: `Registered "${out.passkey?.device_label ?? 'Passkey'}" successfully.` });
      await load();
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Passkey registration failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleVerify = async () => {
    setMessage(null);
    setBusy('verify');
    try {
      const optRes = await fetch('/api/webauthn/verify/options', { method: 'POST' });
      const opts = await optRes.json();
      if (!optRes.ok) throw new Error(opts.error || 'No passkey registered yet.');

      const cred = (await navigator.credentials.get({
        publicKey: {
          ...opts,
          challenge: b64uToBytes(opts.challenge),
          allowCredentials: (opts.allowCredentials ?? []).map((c: { id: string; type: 'public-key'; transports?: AuthenticatorTransport[] }) => ({
            ...c,
            id: b64uToBytes(c.id),
          })),
        },
      })) as PublicKeyCredential | null;

      if (!cred) throw new Error('Biometric prompt was cancelled.');
      const response = cred.response as AuthenticatorAssertionResponse;
      const verifyRes = await fetch('/api/webauthn/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: cred.id,
          clientDataJSON: bufToB64u(response.clientDataJSON),
          authenticatorData: bufToB64u(response.authenticatorData),
          signature: bufToB64u(response.signature),
        }),
      });
      const out = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(out.error || 'Biometric verification failed.');
      setMessage({
        kind: 'ok',
        text: `Verified with ${out.deviceLabel}. Biometric session unlocked for ${out.expiresInMinutes} min.`,
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Biometric verification failed.' });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/webauthn/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not remove passkey.');
      setPasskeys((prev) => prev.filter((p) => p.id !== id));
      setMessage({ kind: 'ok', text: 'Passkey removed.' });
    } catch (err) {
      setMessage({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to remove passkey.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-3xl border border-emerald-500/25 bg-zinc-900/80 p-5 shadow-xl sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <Fingerprint className="h-3.5 w-3.5" />
            WebAuthn / FIDO2 Hardware Biometrics
          </p>
          <h2 className="mt-1 text-lg font-bold text-white">{heading}</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Protect sensitive vault approvals and admin sessions using Face ID, Touch ID, Android Fingerprint, or Windows Hello. Zero external API keys needed.
          </p>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
          {passkeys.length} {passkeys.length === 1 ? 'device' : 'devices'}
        </span>
      </div>

      {!supported ? (
        <p className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          This browser does not expose WebAuthn passkeys. Open on Chrome, Safari, or Edge on HTTPS to enroll Face ID / Fingerprint.
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={deviceLabel}
            onChange={(e) => setDeviceLabel(e.target.value)}
            placeholder="Label (e.g. iPhone 16 Face ID, Office Laptop)"
            maxLength={80}
            className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleRegister}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy === 'register' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />}
            Register Passkey
          </button>
          <button
            type="button"
            disabled={busy !== null || passkeys.length === 0}
            onClick={handleVerify}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
          >
            {busy === 'verify' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Verify Biometric
          </button>
        </div>
      )}

      {message ? (
        <p className={`mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${message.kind === 'ok' ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'border-red-500/40 bg-red-500/10 text-red-200'}`}>
          {message.kind === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : null}
          {message.text}
        </p>
      ) : null}

      {passkeys.length > 0 ? (
        <ul className="mt-4 divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-950/60">
          {passkeys.map((pk) => (
            <li key={pk.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
              <div>
                <p className="font-semibold text-white">{pk.device_label}</p>
                <p className="text-zinc-500">
                  {pk.algorithm === -7 ? 'ES256 (P-256)' : 'RS256'} · Added {new Date(pk.created_at).toLocaleDateString('en-IN')}
                  {pk.last_used_at ? ` · Last used ${new Date(pk.last_used_at).toLocaleDateString('en-IN')}` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => handleDelete(pk.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-zinc-400 hover:border-red-500/40 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
