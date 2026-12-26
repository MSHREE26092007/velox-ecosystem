import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Nfc } from 'lucide-react';
import { OWNER } from '@/lib/home3d/screens';
import type { ShopOffer } from '@/lib/platform/shop';
import { LOST_CARD, NEEDS_NO_APP, WORKS_ON_PHONES } from '@/lib/site/questions';
import { formatRupees } from '@/lib/validators/shop';

const STEPS = [
  { title: 'Submit your details', text: 'Send your name, business, links and contact details from the website — or place a card order.' },
  { title: 'We approve & encode', text: 'Our founder reviews your submission, approves your profile and writes & verifies your physical NFC card.' },
  { title: 'Tap & share', text: 'Receive your ready-to-use card and tap it on any phone to share your approved profile.' },
];

function Block({ id, title, className = '', children }: { id: string; title: string; className?: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={`scroll-mt-24 rounded-3xl border border-zinc-800/90 bg-zinc-900/40 p-6 ${className}`}
    >
      <h2 id={`${id}-heading`} className="text-lg font-bold tracking-tight text-white">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A drawing of the Velox card, for when there is no product photo to show. */
function CardFace() {
  return (
    <div
      aria-hidden="true"
      className="relative flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-zinc-800 via-zinc-950 to-emerald-950 p-5 shadow-lg shadow-emerald-950/50"
    >
      <span className="flex items-start justify-between">
        <span>
          <span className="block text-xl font-extrabold tracking-[0.18em] text-zinc-100">VELOX</span>
          <span className="block text-[10px] font-semibold tracking-[0.3em] text-emerald-400">CONNECT</span>
        </span>
        <Nfc className="h-7 w-7 text-emerald-400" />
      </span>
      <span>
        <span className="block text-sm font-bold text-zinc-100">{OWNER.name}</span>
        <span className="block text-[11px] text-zinc-400">
          {OWNER.role} · {OWNER.business}
        </span>
      </span>
    </div>
  );
}

const linkClass = 'mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300 hover:text-emerald-200';

/**
 * What a buyer asks before the last call to action: what the card costs, how it works, and whether it will work for
 * them. The price is the shop's lowest; while the shop shows no cards (`offer` is null) no price is shown.
 */
export default function BuyerBlocks({ offer }: { offer: ShopOffer | null }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:px-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-6 lg:px-8">
      <Block id="the-card" title="The card">
        <div className="mt-4">
          {offer?.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- the shop's own photo, already sized when it was uploaded
            <img src={offer.image_url} alt={offer.name} loading="lazy" className="aspect-[1.586] w-full rounded-2xl border border-zinc-800 object-cover" />
          ) : (
            <CardFace />
          )}
        </div>
        {offer ? (
          <>
            <p className="mt-4 text-sm text-zinc-400">{offer.name}</p>
            <p className="text-2xl font-extrabold text-white">From {formatRupees(offer.price).replace(/\.00$/, '')}</p>
            <Link href="/shop" className={linkClass}>
              See the card shop
              <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        ) : (
          <>
            <p className="mt-4 font-bold text-white">The card shop opens soon</p>
            <p className="mt-1 text-sm text-zinc-400">Need cards now, for yourself or a team? Tell us how many, and we send you the price.</p>
            <Link href="/bulk-orders" className={linkClass}>
              Ask for a quote
              <ArrowRight className="h-4 w-4" />
            </Link>
          </>
        )}
      </Block>

      <Block id="how-it-works" title="How it works">
        <ol className="mt-4 space-y-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xs font-extrabold text-zinc-950">
                {index + 1}
              </span>
              <div>
                <h3 className="font-bold text-white">{step.title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-zinc-400">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/request" className={linkClass}>
          Submit your card request
          <ArrowRight className="h-4 w-4" />
        </Link>
      </Block>

      <Block id="quick-answers" title="Quick answers" className="md:col-span-2 lg:col-span-1">
        <dl className="mt-4 grid gap-5 md:grid-cols-3 lg:grid-cols-1">
          {[WORKS_ON_PHONES, NEEDS_NO_APP, LOST_CARD].map(({ q, a }) => (
            <div key={q}>
              <dt className="text-sm font-bold text-white">{q}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-zinc-400">{a}</dd>
            </div>
          ))}
        </dl>
      </Block>
    </div>
  );
}
