import { AlertTriangle, BellRing, CheckCircle2, ExternalLink } from 'lucide-react';
import { EmailAlertsForm, EmailAlertsSwitch } from '@/components/owner/EmailAlertsForm';
import { BackButton } from '@/components/site/BackButton';
import { formatDateTime } from '@/lib/format';
import { getAlertStatus } from '@/lib/platform/email-alerts';
import { requirePlatformAdmin } from '@/lib/platform/session';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Email alerts | Velox Connect', robots: { index: false, follow: false } };

const APP_PASSWORDS = 'https://myaccount.google.com/apppasswords';

const COVERED = [
  'Someone leaves their details, a requirement, a meeting request or any other message on your own card',
  'A shop order is placed, and when the buyer enters their UPI reference',
  'Someone requests a card and waits for your approval',
  'Someone writes on the Contact us page or asks for a bulk quote',
];

export default async function EmailAlertsPage() {
  const user = await requirePlatformAdmin('/owner/alerts');
  const status = await getAlertStatus();
  const connected = status.state !== 'not-set-up';
  const steps = [
    <>
      Open{' '}
      <a href={APP_PASSWORDS} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-emerald-400 hover:text-emerald-300">
        Google app passwords
        <ExternalLink className="h-3.5 w-3.5" />
      </a>{' '}
      and sign in with the Gmail account that will send the alerts.
    </>,
    <>
      Type <strong className="text-white">Velox alerts</strong> as the name and press <strong className="text-white">Create</strong>.
    </>,
    <>Copy the 16 letters Google shows, paste them below and press the green button.</>,
  ];

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner" />
        <header>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Velox owner console</p>
          <h1 className="mt-1 text-3xl font-bold text-white">Email alerts</h1>
          <p className="mt-2 text-sm text-zinc-400">Get an email when something new needs you, without opening the site.</p>
        </header>

        {status.problem ? (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <p>
              <strong className="text-amber-200">The last alert was not sent.</strong> {status.problem}
            </p>
          </div>
        ) : null}

        {connected ? (
          <section aria-labelledby="alert-status" className="space-y-4 rounded-3xl border border-emerald-500/30 bg-zinc-900/70 p-5 sm:p-6">
            <h2 id="alert-status" className="flex items-center gap-2 text-base font-bold text-white">
              {status.state === 'on' ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : <BellRing className="h-5 w-5 text-amber-300" />}
              {status.state === 'on' ? 'Alerts are on' : 'Alerts are paused'}
            </h2>
            <dl className="space-y-1.5 text-sm">
              {([['Going to', status.to], ['Sent from', status.from], ['Last email', status.lastSentAt ? `${formatDateTime(status.lastSentAt)} IST` : 'None yet']] as const).map(([label, value]) => (
                <div key={label} className="flex flex-wrap gap-x-2">
                  <dt className="text-zinc-400">{label}:</dt>
                  <dd className="min-w-0 break-all text-zinc-100">{value}</dd>
                </div>
              ))}
            </dl>
            <EmailAlertsSwitch on={status.state === 'on'} />
          </section>
        ) : null}

        <section aria-labelledby="alert-setup" className="space-y-5 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 id="alert-setup" className="text-base font-bold text-white">{connected ? 'Change the Gmail account or password' : 'Set it up once'}</h2>
          <ol className="space-y-2.5 text-sm leading-relaxed text-zinc-300">
            {steps.map((step, index) => (
              <li key={index} className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-bold text-white">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <EmailAlertsForm defaultFrom={status.from ?? user.email ?? ''} defaultTo={status.to ?? user.email ?? ''} connected={connected} />
        </section>

        <section aria-labelledby="alert-covers" className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 id="alert-covers" className="text-base font-bold text-white">You get an email when</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
            {COVERED.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-zinc-400">
            Messages on your customers’ cards are not included: those go to each customer’s own dashboard.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            Customers get their own confirmation email when they request a card. That works without anything on this page.
          </p>
        </section>
      </div>
    </main>
  );
}
