import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

type Step = { title: string; text: string };

const CHOOSE: Step = { title: 'Choose your cards', text: 'Pick a card and how many you need.' };
const ACTIVATE: Step = {
  title: 'Tap to activate',
  text: 'Tap the new card on your phone and link it to your Velox card page, or type the code printed on the card.',
};

// The steps of a shop order, in the words of the Shipping and Refunds & cancellations pages.
const ORDER_STEPS: Step[] = [
  CHOOSE,
  { title: 'Sign in and add your address', text: 'Sign in, or create a free account, and tell us where to deliver in India.' },
  { title: 'Pay by UPI', text: 'Pay with any UPI app, then enter the UPI reference number on your order page.' },
  {
    title: 'We ship it',
    text: 'We confirm your payment and usually ship within 1–2 days. Your order page shows the courier and tracking number.',
  },
  ACTIVATE,
];

// While the shop cannot take payments.
const ENQUIRY_STEPS: Step[] = [
  CHOOSE,
  { title: 'Send your enquiry', text: 'Leave your email or phone number. You don’t pay anything to ask.' },
  { title: 'We reply', text: 'We tell you by email or phone how to pay and when your cards can arrive.' },
  ACTIVATE,
];

/** The shop's "How ordering works": the steps for buying cards here, and where teams get a quote instead. */
export function HowOrderingWorks({ checkout }: { checkout: boolean }) {
  return (
    <section aria-labelledby="how-ordering-heading" className="rounded-3xl border border-zinc-800/90 bg-zinc-900/60 p-5 sm:p-6">
      <h2 id="how-ordering-heading" className="text-base font-bold text-white">
        How ordering works
      </h2>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2">
        {(checkout ? ORDER_STEPS : ENQUIRY_STEPS).map((stepItem, index) => (
          <li key={stepItem.title} className="flex gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-extrabold text-zinc-950">
              {index + 1}
            </span>
            <div>
              <p className="text-sm font-bold text-white">{stepItem.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{stepItem.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <Link
        href="/bulk-orders"
        className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-300 hover:text-emerald-200"
      >
        Ordering for a team or company? Get a quote
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
