import Link from 'next/link';
import { ExternalLink, Mail, MessageCircle, Phone } from 'lucide-react';
import { MessageStatusButton, SiteContactForm } from '@/components/owner/SupportInbox';
import { PlatformSetupNotice } from '@/components/ui/AuthShell';
import { formatDateTime, formatDay } from '@/lib/format';
import { getControlPlaneEnv, missingPlatformSettings } from '@/lib/platform/env';
import { requirePlatformAdmin } from '@/lib/platform/session';
import { getSiteContact, listSupportMessages, missingSellerDetails } from '@/lib/platform/support-inbox';
import { BULK_CARD_TYPE_LABEL, SUPPORT_MESSAGE_STATUSES, SUPPORT_TOPIC_LABEL, type SupportMessageStatus } from '@/lib/validators/support';
import type { SupportMessage } from '@/lib/platform/support-inbox';
import { normalizePhoneForWhatsApp } from '@/lib/validators/velox';
import { BackButton } from '@/components/site/BackButton';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Support | Velox owner console' };

const FILTERS: Array<{ label: string; show: string }> = [
  { label: 'New', show: 'new' },
  { label: 'Done', show: 'done' },
  { label: 'All', show: 'all' },
];

/** "Nimbus Robotics · 25 cards · Ready-made Velox card · Deliver to Chennai 600042 · Needed by 31 Jan 2027" */
function quoteDetails(message: SupportMessage): string {
  return [
    message.company,
    `${message.card_count} cards`,
    message.card_type ? BULK_CARD_TYPE_LABEL[message.card_type] : null,
    `Deliver to ${message.delivery_city} ${message.delivery_pin}`,
    message.needed_by ? `Needed by ${formatDay(message.needed_by)}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

const chipClass =
  'inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800';

export default async function OwnerSupportPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!getControlPlaneEnv()) return <PlatformSetupNotice missing={missingPlatformSettings()} />;
  await requirePlatformAdmin('/owner/support');
  const { show: rawShow } = await searchParams;
  const show = rawShow === 'all' ? 'all' : (SUPPORT_MESSAGE_STATUSES.find((value) => value === rawShow) ?? 'new');
  const status: SupportMessageStatus | undefined = show === 'all' ? undefined : show;
  const [messages, contact] = await Promise.all([listSupportMessages(status), getSiteContact()]);
  const missing = missingSellerDetails(contact);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <BackButton href="/owner" />
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">Velox owner console</p>
            <h1 className="mt-1 text-2xl font-bold text-white">Support</h1>
            <p className="mt-1 text-sm text-zinc-400">
              Messages from the Contact us page, and the contact details shown there.
            </p>
          </div>
          <Link href="/contact" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200">
            View the Contact us page
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </header>

        {missing.length ? (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-100">
            <p className="font-bold text-amber-300">Add these before you open the card shop</p>
            <p className="mt-1">
              Indian online-selling rules ask sellers to show them on the Contact us page: {missing.join(', ')}. Fill them in below.
            </p>
          </div>
        ) : null}

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Messages</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Reply by email, phone or WhatsApp, then mark the message as done. Complaints must be acknowledged within 48 hours and
            resolved within one month.
          </p>
          <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Filter messages">
            {FILTERS.map((filter) => (
              <Link
                key={filter.show}
                href={`/owner/support?show=${filter.show}`}
                className={`inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold ${
                  show === filter.show ? 'bg-emerald-500 text-zinc-950' : 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {filter.label}
              </Link>
            ))}
          </nav>
          {messages.length ? (
            <ul className="mt-4 space-y-3">
              {messages.map((message) => (
                <li key={message.id} className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 text-xs text-zinc-400">
                      <p className="text-sm font-bold text-white">
                        {message.name} · {SUPPORT_TOPIC_LABEL[message.topic]}
                      </p>
                      <p>
                        {formatDateTime(message.created_at)} IST
                        {message.order_number ? ` · Order ${message.order_number}` : ''}
                        {message.user_id ? ' · Sent from a signed-in account' : ''}
                        {message.status === 'done' && message.done_at ? ` · Done ${formatDateTime(message.done_at)} IST` : ''}
                      </p>
                      {message.topic === 'bulk' ? (
                        <p className="mt-2 break-words text-sm font-semibold text-emerald-200">{quoteDetails(message)}</p>
                      ) : null}
                      {message.message ? (
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-zinc-200">{message.message}</p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {message.email ? (
                          <a
                            href={`mailto:${message.email}?subject=${encodeURIComponent(
                              message.topic === 'bulk' ? 'Your Velox Connect quote' : 'Your message to Velox Connect'
                            )}`}
                            className={chipClass}
                          >
                            <Mail className="h-3.5 w-3.5 text-emerald-400" />
                            {message.email}
                          </a>
                        ) : null}
                        {message.phone ? (
                          <>
                            <a href={`tel:${message.phone.replace(/[^+\d]/g, '')}`} className={chipClass}>
                              <Phone className="h-3.5 w-3.5 text-emerald-400" />
                              {message.phone}
                            </a>
                            <a
                              href={`https://wa.me/${normalizePhoneForWhatsApp(message.phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={chipClass}
                            >
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                              WhatsApp
                            </a>
                          </>
                        ) : null}
                      </div>
                    </div>
                    <div className="w-full sm:w-44">
                      <MessageStatusButton messageId={message.id} status={message.status} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-xs text-zinc-500">
              {show === 'new' ? 'No new messages.' : show === 'done' ? 'No finished messages yet.' : 'No messages yet.'}
            </p>
          )}
        </section>

        <section className="rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-6">
          <h2 className="text-base font-bold text-white">Your contact details</h2>
          <p className="mb-4 mt-1 text-xs text-zinc-400">
            Shown on the Contact us page. People can always send you a message there, even before you fill these in.
          </p>
          <SiteContactForm contact={contact} />
        </section>
      </div>
    </div>
  );
}
