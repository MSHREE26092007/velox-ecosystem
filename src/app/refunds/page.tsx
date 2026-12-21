import Link from 'next/link';
import { policyMetadata, List, PolicyPage, Section } from '@/components/policy/PolicyDraft';

export const metadata = policyMetadata(
  'Refunds & cancellations',
  'Cancelling a Velox card order, and when we refund or replace a card.',
  '/refunds'
);

export default function RefundsPage() {
  return (
    <PolicyPage
      title="Refunds & cancellations"
      intro={<p>Velox card orders cannot be cancelled or refunded once paid, except in the cases below.</p>}
    >
      <Section id="before-payment" title="1. Before you pay">
        <p>
          An order waits for your UPI payment after you place it. Until you pay, you can cancel it yourself on the order page (My
          orders → the order → Cancel this order). Nothing is charged.
        </p>
      </Section>

      <Section id="after-payment" title="2. After you pay">
        <p>Once you have paid, the order cannot be cancelled, and we do not give refunds if you change your mind.</p>
        <p>
          If we cannot find your payment, your order goes back to “Waiting for payment” and you can enter the UPI reference number
          again. Contact us if you are sure you paid.
        </p>
      </Section>

      <Section id="exceptions" title="3. When we refund or replace">
        <List>
          <li>
            If we cancel your order after you have paid, for example because we cannot make or deliver it, we refund the full amount.
          </li>
          <li>
            If your card arrives damaged, does not work or is not what you ordered, or your order does not arrive, contact us with your
            order number (it looks like VC-1001). We may ask for a photo of the card. We will send a replacement free of charge, or
            refund you if we cannot.
          </li>
        </List>
      </Section>

      <Section id="how" title="4. How refunds are paid">
        <p>Refunds go back to the UPI account the payment came from, with no fee. Your bank may take a few days to show the money.</p>
      </Section>

      <Section id="account" title="5. Your Velox Connect account">
        <p>Creating a Velox Connect account and a card page is free.</p>
      </Section>

      <Section id="contact" title="6. Contact">
        <p>
          Send us a message from the{' '}
          <Link href="/contact" className="text-emerald-300 hover:text-emerald-200">
            Contact us
          </Link>{' '}
          page, with your order number. That page also lists our other contact details.
        </p>
      </Section>
    </PolicyPage>
  );
}
