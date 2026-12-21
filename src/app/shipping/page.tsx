import Link from 'next/link';
import { policyMetadata, List, PolicyPage, Section } from '@/components/policy/PolicyDraft';

export const metadata = policyMetadata('Shipping', 'How and when Velox cards are delivered.', '/shipping');

export default function ShippingPage() {
  return (
    <PolicyPage title="Shipping" intro={<p>This page explains how we deliver cards ordered from the Velox card shop.</p>}>
      <Section id="where" title="1. Where we deliver">
        <p>We deliver to addresses in India with a valid 6-digit PIN code.</p>
      </Section>

      <Section id="when" title="2. When your order ships">
        <List>
          <li>We prepare your order after we confirm your UPI payment (the order then shows “Paid, being prepared”).</li>
          <li>Orders usually ship within 1–2 days after we confirm your payment.</li>
          <li>How long delivery takes after that depends on your location and the courier.</li>
        </List>
      </Section>

      <Section id="cost" title="3. Delivery charges">
        <p>The delivery fee, if any, is shown in the shop and at checkout before you place the order, and is part of the total you pay.</p>
      </Section>

      <Section id="tracking" title="4. Tracking">
        <p>
          When we ship, your order page shows “Shipped” and the delivery details we add, such as the courier name and tracking number.
          You can see all your orders under My orders in the shop.
        </p>
      </Section>

      <Section id="problems" title="5. Problems with delivery">
        <List>
          <li>Check that your address, PIN code and phone number are correct: the courier may call before delivering.</li>
          <li>If a parcel comes back to us because the address was wrong or nobody was available, we will contact you.</li>
          <li>
            If the parcel arrives damaged, or does not arrive, contact us as soon as you can. See{' '}
            <Link href="/refunds" className="text-emerald-300 hover:text-emerald-200">
              Refunds &amp; cancellations
            </Link>
            .
          </li>
        </List>
      </Section>

      <Section id="after" title="6. When your card arrives">
        <p>
          Tap the new card on your phone. It opens the activation page, where you link the card to your Velox Connect card page. You
          can also type the code printed on the card at the activation page.
        </p>
      </Section>
    </PolicyPage>
  );
}
