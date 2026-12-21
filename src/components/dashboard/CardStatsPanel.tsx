import { BarChart3 } from 'lucide-react';
import type { CardStats } from '@/lib/platform/card-stats';

const NUMBER = new Intl.NumberFormat('en-IN');
const COMPACT = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

function formatCount(value: number): string {
  return value >= 10000 ? COMPACT.format(value) : NUMBER.format(value);
}

function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3.5">
      <p className="text-[11px] font-medium text-zinc-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-white">{formatCount(value)}</p>
    </div>
  );
}

/** Card views for the member: a KPI row and the last 14 days as small bars. */
export function CardStatsPanel({ stats }: { stats: CardStats }) {
  const max = Math.max(1, ...stats.daily.map((point) => point.views));
  const other = Math.max(0, stats.last30 - stats.nfc30 - stats.qr30);
  const lastIndex = stats.daily.length - 1;

  return (
    <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 shadow-xl sm:p-6" aria-labelledby="card-activity">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-4 w-4 shrink-0 text-emerald-400" />
        <h2 id="card-activity" className="text-base font-bold text-white">
          Card activity
        </h2>
      </div>
      <p className="mt-1 text-xs text-zinc-400">
        How often your card page was opened. Your own visits, link previews and bots are not counted.
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        <StatTile label="Views today" value={stats.today} />
        <StatTile label="Last 7 days" value={stats.last7} />
        <StatTile label="Last 30 days" value={stats.last30} />
      </div>
      <p className="mt-3 text-xs text-zinc-400">
        Last 30 days: {formatCount(stats.nfc30)} NFC {stats.nfc30 === 1 ? 'tap' : 'taps'} · {formatCount(stats.qr30)} QR{' '}
        {stats.qr30 === 1 ? 'scan' : 'scans'} · {formatCount(other)} from shared links
      </p>

      <figure className="mt-5">
        <figcaption className="text-[11px] font-medium text-zinc-400">Views per day, last 14 days (India time)</figcaption>
        <div className="mt-2 grid h-24 grid-cols-[repeat(14,minmax(0,1fr))] items-end gap-[2px] border-b border-zinc-700" aria-hidden="true">
          {stats.daily.map((point, index) => (
            <div key={point.day} className="group relative flex h-full items-end justify-center">
              {point.views > 0 ? (
                <div
                  className={`w-full max-w-[24px] rounded-t ${index === lastIndex ? 'bg-emerald-500' : 'bg-zinc-600 group-hover:bg-zinc-500'}`}
                  style={{ height: `${Math.max(4, Math.round((point.views / max) * 100))}%` }}
                />
              ) : null}
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-200 shadow-lg group-hover:block">
                {dayLabel(point.day)}: {NUMBER.format(point.views)} {point.views === 1 ? 'view' : 'views'}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-zinc-500" aria-hidden="true">
          <span>{dayLabel(stats.daily[0].day)}</span>
          <span>Today</span>
        </div>
        <table className="sr-only">
          <caption>Card views per day, last 14 days</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Views</th>
            </tr>
          </thead>
          <tbody>
            {stats.daily.map((point) => (
              <tr key={point.day}>
                <td>{dayLabel(point.day)}</td>
                <td>{point.views}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figure>
    </section>
  );
}
