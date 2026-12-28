'use client';

import { useState } from 'react';
import { Lock } from 'lucide-react';

export function DashboardLockButton({ expiresAtUnix }: { expiresAtUnix: number | null }) {
  const [busy, setBusy] = useState(false);

  const lockNow = async () => {
    setBusy(true);
    try {
      await fetch('/api/dashboard/nfc-unlock', { method: 'DELETE' });
    } finally {
      window.location.href = '/dashboard';
    }
  };

  const minsLeft = expiresAtUnix ? Math.max(1, Math.ceil((expiresAtUnix - Date.now() / 1000) / 60)) : null;

  return (
    <button
      type="button"
      disabled={busy}
      onClick={lockNow}
      title="Lock dashboard immediately (requires tapping your NFC card again to re-open)"
      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
    >
      <Lock className="h-3.5 w-3.5 shrink-0" />
      <span>{minsLeft ? `Lock now (${minsLeft}m)` : 'Lock now'}</span>
    </button>
  );
}
