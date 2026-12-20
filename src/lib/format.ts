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
