// Every date the app shows is in one fixed time zone. Pages are rendered on the
// server (usually UTC) and again in the visitor's browser; with different zones
// the two renders disagree and React has to throw the server HTML away.
// Velox members are in India, so dates are shown in India Standard Time.
export const APP_TIME_ZONE = 'Asia/Kolkata';

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: APP_TIME_ZONE });
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: APP_TIME_ZONE });
const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: APP_TIME_ZONE });

function format(formatter: Intl.DateTimeFormat, iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : formatter.format(date);
}

/** "20 Dec 2026, 2:35 pm" */
export function formatDateTime(iso: string | null | undefined): string {
  return format(dateTimeFormat, iso);
}

/** "20 Dec 2026" */
export function formatDate(iso: string | null | undefined): string {
  return format(dateFormat, iso);
}

/** "02:35 pm" */
export function formatTime(iso: string | null | undefined): string {
  return format(timeFormat, iso);
}

const isoDayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Today's date in India, as YYYY-MM-DD. */
export function todayInIndia(now = new Date()): string {
  return isoDayFormat.format(now);
}

/** "31 Jan 2027" for a YYYY-MM-DD date. */
export function formatDay(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return day || '—';
  return formatDate(`${day}T12:00:00+05:30`);
}

/** "0 B", "740 KB", "12.4 MB", "1.2 GB" (1 KB = 1024 bytes, as Supabase counts). */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}
