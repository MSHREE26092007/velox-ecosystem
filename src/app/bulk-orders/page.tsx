import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Building2, DoorOpen, Rocket, Truck } from 'lucide-react';
import { BulkQuoteForm } from '@/components/bulk/BulkQuoteForm';
import { policyMetadata } from '@/components/policy/PolicyDraft';
import { BackButton } from '@/components/site/BackButton';
import { todayInIndia } from '@/lib/format';

// The quote form's earliest "needed by" date is today in India, so the page is made when it is asked for.
export const dynamic = 'force-dynamic';
export const metadata = policyMetadata(
  'Bulk & corporate orders',
  'Velox NFC cards for startups, companies and teams: how team orders, delivery and activation work, and how to get a quote.',
  '/bulk-orders'
);

// Every line here describes something Velox Connect does today. No prices, minimums or promises
// beyond the Shipping and Refunds & cancellations pages.
const GROUPS: Array<{ icon: LucideIcon; title: string; points: string[] }> = [
  {
    icon: Rocket,
    title: 'Startups and founders',
    points: [
      'A card page for each founder, with your links, products and catalog',
      'A listing in the Velox founder directory',
      'People you meet can send you their details and files straight from your card',
    ],
  },
  {
    icon: Building2,
    title: 'Companies and enterprises',
    points: [
      'A card for every employee, each with their own card page',
      'Cards arrive ready to activate, each with its own code',
      'A lost card can be switched off, so it stops opening the page',
      'Each person sees how often their card is opened: taps, QR scans and shared links',
    ],
  },
  {
    icon: DoorOpen,
    title: 'Offices, gyms and events',
    points: [
      'Entry passes: tap a card on the check-in phone at the door, with an entry log you can download',
      'Velox Pay wallet cards for a canteen, café or event counter',
    ],
  },
];

const STEPS: Array<{ title: string; text: string }> = [
  { title: 'Tell us what you need', text: 'How many cards, which card type, where to deliver and by when. Use the form below.' },
  { title: 'Get your quote', text: 'We reply by email or phone with the price, how to pay and the dispatch date.' },
  { title: 'Confirm and pay', text: 'Pay as your quote sets out. We start once your payment is confirmed.' },
  { title: 'We prepare your cards', text: 'Each card is written and checked, and comes with its own activation code.' },
  { title: 'Shipped with tracking', text: 'To your office or any address in India, with the courier name and tracking number.' },
  { title: 'Your team taps to start', text: 'Each person taps their card on their phone, signs up and links it to their own card page.' },
];

const QUESTIONS: Array<{ q: string; a: string }> = [
  {
    q: 'Does the person I share with need an app?',
    a: 'No. Your card page opens in their phone’s browser, and Save Contact adds you to their contacts.',
  },
  {
    q: 'Does it work with iPhone and Android?',
    a: 'Tapping works on iPhone XS and newer, and on Android phones with NFC switched on. Any phone can open a card page from its QR code or link.',
  },
  {
    q: 'Can we change our details later?',
    a: 'Yes. Each person edits their own card page at any time. The card only holds the link to that page, so it never needs rewriting.',
  },
  {
    q: 'What if someone loses a card or leaves?',
    a: 'The card can be switched off, so it stops opening the page, and a new card can be linked in its place.',
  },
  {
    q: 'Is there a fee for the card page?',
    a: 'No. Making an account and a card page is free. You pay for the cards, as your quote sets out.',
  },
  {
    q: 'Can the cards show our company logo?',
    a: 'Tell us what you have in mind in the form. We confirm in your quote what’s possible.',
  },
  {
    q: 'How long does delivery take?',
    a: 'Ready-made cards usually ship within 1–2 days after we confirm your payment; for a team order, your quote gives the dispatch date. Delivery after that depends on your location and the courier.',
  },
  {
    q: 'Do you deliver outside India?',
    a: 'Not yet. We deliver to addresses in India with a 6-digit PIN code.',
  },
  { q: 'How do we pay?', a: 'Your quote explains how to pay.' },
];

const sectionClass = 'rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-5 sm:p-7';
const h2Class = 'text-xl font-bold tracking-tight text-white';
const linkClass = 'font-semibold text-emerald-300 hover:text-emerald-200';

export default function BulkOrdersPage() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-8 text-[15px] leading-relaxed text-zinc-300 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <BackButton href="/" />

        <header className="space-y-3 pt-2">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">For startups, companies and teams</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Bulk &amp; corporate orders</h1>
          <p className="max-w-2xl text-zinc-400">
            Velox NFC cards for your whole team. Each person gets their own card page: one tap on a phone shares their details,
            links and catalog. Tell us what you need and we send you a quote.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href="#quote"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
            >
              Get a team quote
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#how"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-5 py-3 text-sm font-semibold text-zinc-200 hover:border-emerald-500/50 hover:text-white"
            >
              How a team order works
            </a>
          </div>
        </header>

        <section aria-labelledby="who-heading" className={sectionClass}>
          <h2 id="who-heading" className={h2Class}>
            Who it’s for
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {GROUPS.map(({ icon: Icon, title, points }) => (
              <div key={title} className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-base font-bold text-white">{title}</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-zinc-300 marker:text-emerald-500">
                  {points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="how" aria-labelledby="how-heading" className={`${sectionClass} scroll-mt-6`}>
          <h2 id="how-heading" className={h2Class}>
            How a team order works
          </h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2">
            {STEPS.map((stepItem, index) => (
              <li key={stepItem.title} className="flex gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xs font-extrabold text-zinc-950">
                  {index + 1}
                </span>
                <div>
                  <p className="font-bold text-white">{stepItem.title}</p>
                  <p className="mt-0.5 text-sm text-zinc-400">{stepItem.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="delivery-heading" className={sectionClass}>
          <h2 id="delivery-heading" className={`${h2Class} flex items-center gap-2`}>
            <Truck className="h-5 w-5 text-emerald-400" />
            Delivery
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-emerald-500">
            <li>We deliver to addresses in India with a valid 6-digit PIN code.</li>
            <li>
              Ready-made cards usually ship within 1–2 days after we confirm your payment. For team orders, the dispatch date is
              in your quote.
            </li>
            <li>When we ship, you get the courier name and tracking number.</li>
            <li>How long delivery takes after that depends on your location and the courier.</li>
          </ul>
          <p className="mt-3 text-sm text-zinc-400">
            Our{' '}
            <Link href="/shipping" className={linkClass}>
              Shipping
            </Link>{' '}
            and{' '}
            <Link href="/refunds" className={linkClass}>
              Refunds &amp; cancellations
            </Link>{' '}
            pages explain delivery, replacements and refunds in full.
          </p>
        </section>

        <section aria-labelledby="questions-heading" className={sectionClass}>
          <h2 id="questions-heading" className={h2Class}>
            Common questions
          </h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {QUESTIONS.map(({ q, a }) => (
              <div key={q}>
                <dt className="font-bold text-white">{q}</dt>
                <dd className="mt-1 text-sm text-zinc-400">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="quote" aria-labelledby="quote-heading" className={`${sectionClass} scroll-mt-6`}>
          <h2 id="quote-heading" className={h2Class}>
            Get a team quote
          </h2>
          <p className="mb-5 mt-1 text-sm text-zinc-400">
            Tell us what you need. We reply by email or phone with your quote, and there’s nothing to pay until you confirm it.
          </p>
          <BulkQuoteForm today={todayInIndia()} />
          <p className="mt-5 text-xs text-zinc-500">
            Need just one card?{' '}
            <Link href="/shop" className={linkClass}>
              The card shop is quicker.
            </Link>
          </p>
        </section>

        <nav className="flex flex-wrap justify-center gap-x-4 gap-y-2 pt-2 text-xs text-zinc-500" aria-label="More from Velox Connect">
          <Link href="/shop" className="hover:text-white">Card shop</Link>
          <Link href="/terms" className="hover:text-white">Terms</Link>
          <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
          <Link href="/refunds" className="hover:text-white">Refunds &amp; cancellations</Link>
          <Link href="/shipping" className="hover:text-white">Shipping</Link>
          <Link href="/contact" className="hover:text-white">Contact us</Link>
        </nav>
      </div>
    </main>
  );
}
