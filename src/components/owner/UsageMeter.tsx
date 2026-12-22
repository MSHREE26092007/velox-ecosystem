import { AlertTriangle } from 'lucide-react';
import { formatBytes } from '@/lib/format';

// One storage meter: how much of a free-plan limit a member uses.
// The bar is a single hue; nearly full and over the limit are also said in words.

export function UsageMeter({ label, used, limit, detail }: { label: string; used: number | null; limit: number; detail?: string }) {
  const known = used !== null && Number.isFinite(used);
  const share = known ? Math.min(1, Math.max(0, (used as number) / limit)) : 0;
  const level = !known ? 'unknown' : (used as number) >= limit ? 'over' : share >= 0.8 ? 'high' : 'ok';
  const fill = level === 'over' ? 'bg-red-400' : level === 'high' ? 'bg-amber-400' : 'bg-emerald-400';
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="text-xs font-semibold text-zinc-300">{label}</p>
        <p className="font-mono text-xs text-zinc-200">
          {known ? formatBytes(used) : 'Not checked yet'}
          {known ? <span className="text-zinc-500"> of {formatBytes(limit)} free</span> : null}
        </p>
      </div>
      <div
        className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={known ? Math.min(used as number, limit) : undefined}
        aria-valuetext={known ? `${formatBytes(used)} of ${formatBytes(limit)}` : 'Not checked yet'}
      >
        {known ? <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.max(share * 100, used ? 1.5 : 0)}%` }} /> : null}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-[11px] text-zinc-500">
        <span>{detail ?? ''}</span>
        {level === 'high' || level === 'over' ? (
          <span className={`inline-flex items-center gap-1 font-semibold ${level === 'over' ? 'text-red-300' : 'text-amber-300'}`}>
            <AlertTriangle className="h-3 w-3" />
            {level === 'over' ? 'Over the free limit' : `Nearly full (${Math.round(share * 100)}%)`}
          </span>
        ) : known ? (
          <span>{Math.round(share * 100)}% used</span>
        ) : null}
      </div>
    </div>
  );
}
