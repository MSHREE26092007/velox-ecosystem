import Link from 'next/link';
import { policyMetadata, List, PolicyPage, Section } from '@/components/policy/PolicyDraft';

export const metadata = policyMetadata('Terms of use', 'The rules for using Velox Connect and the Velox card shop.', '/terms');

export default function TermsPage() {
  return (
    <PolicyPage
      title="Terms of use"
      intro={
        <p>
          These terms are the agreement between you and Velox Connect for using our website, card pages, NFC cards and card shop. By
          creating an account or ordering cards, you accept them.
        </p>
      }
    >
      <Section id="who" title="1. Who we are">
        <p>
          “We” and “us” mean Velox Connect; “you” means the person using Velox Connect; a “member” is someone with an account. Our
          business details are on the{' '}
          <Link href="/contact" className="text-emerald-300 hover:text-emerald-200">
            Contact us
          </Link>{' '}
          page.
        </p>
      </Section>

      <Section id="account" title="2. Your account">
        <List>
          <li>Give true details when you sign up.</li>
          <li>Keep your password safe. You are responsible for what happens in your account.</li>
          <li>Business accounts must be opened by someone allowed to act for that business.</li>
        </List>
      </Section>

      <Section id="card-page" title="3. Your card page and content">
        <List>
          <li>
            Your card page is public: anyone with the link, the card or the QR code can see the details, photos, catalog and products you
            add to it. Only add what you want to share.
          </li>
          <li>You keep ownership of what you upload. You allow us to store and show it so the service works.</li>
          <li>
            Do not upload anything unlawful, misleading, hateful, or that infringes someone else’s rights, and do not use Velox Connect to
            spam or trick people.
          </li>
          <li>We may remove content or pause a card page that breaks these terms or the law, and tell you why when we can.</li>
        </List>
      </Section>

      <Section id="leads" title="4. Details visitors send you">
        <p>
          Visitors to your card page can send you their name, phone, email and files. You may use these details only to reply to that
          person and follow up on why they contacted you, and you must handle them lawfully. Delete them when you no longer need them.
        </p>
      </Section>

      <Section id="wallets" title="5. Wallet cards, entry check-in and payments between you and your customers">
        <List>
          <li>
            The Velox Pay wallet tools let a member keep prepaid balances for their own customers, for example at an event or a stall.
            The member who issues a wallet card is responsible for the money, for honouring the balance and for any refunds.
          </li>
          <li>Velox Connect provides the software only. We do not hold, move or guarantee members’ or customers’ money.</li>
          <li>
            Payments shown on card pages (such as UPI and payment-page links) go straight from the payer to the member. Disputes about
            them are between the payer and the member.
          </li>
          <li>
            The entry check-in tools help a member see who to let in at their door and keep a record of entries. The member decides who
            gets a pass and stays responsible for their premises. Card numbers can be copied, so do not rely on the check-in desk alone
            to protect high-security areas.
          </li>
        </List>
      </Section>

      <Section id="shop" title="6. Buying cards from the Velox card shop">
        <List>
          <li>Prices are in Indian rupees. The total shown at checkout, including any delivery fee, is the full amount you pay.</li>
          <li>
            You pay by UPI to our UPI ID and enter the payment’s reference number. Your order is confirmed when we have checked the
            payment.
          </li>
          <li>
            Delivery, cancellations and refunds follow our <Link href="/shipping" className="text-emerald-300 hover:text-emerald-200">Shipping</Link>{' '}
            and <Link href="/refunds" className="text-emerald-300 hover:text-emerald-200">Refunds &amp; cancellations</Link> pages. In
            short, paid orders are not refundable, unless we cancel the order or the card arrives damaged, faulty or wrong, or does not
            arrive.
          </li>
          <li>
            A new card is linked to the first account that activates it. Keep new cards safe until you link them. If you lose a linked
            card, switch it off in your dashboard.
          </li>
        </List>
      </Section>

      <Section id="service" title="7. The service">
        <List>
          <li>Creating an account and a card page is free.</li>
          <li>
            We work to keep Velox Connect available, but it may sometimes be unavailable, for example during maintenance. We may change or
            stop features; if we stop the service, we will give you time to download your data.
          </li>
          <li>Do not try to break, overload, copy or misuse the service, or read data that is not yours.</li>
          <li>
            Your workspace may be kept in a Supabase project in your own Supabase account, which we set up with you. That project is
            yours: Supabase’s terms apply to it, and any plan or charges there are between you and Supabase. You let us keep an
            encrypted access key to it and use it to run your card, dashboard and support. If the project is paused, over its free
            limits or deleted, your card may not work until it is restored.
          </li>
        </List>
      </Section>

      <Section id="ending" title="8. Ending your account">
        <p>
          You can stop using Velox Connect at any time. To delete your account and its data, contact us. If your workspace is in your
          own Supabase account, we delete the access key we keep; the project and its data stay in your account until you delete
          them there. We may suspend or close accounts that break these terms or the law, or that put others at risk.
        </p>
      </Section>

      <Section id="liability" title="9. Our responsibility">
        <p>
          We provide Velox Connect with reasonable care and skill. To the extent the law allows, we are not responsible for losses that
          were not foreseeable, for business losses, or for what members and visitors do with information shared through card pages.
          Nothing in these terms limits rights you have under consumer protection law.
        </p>
      </Section>

      <Section id="law" title="10. Law and disputes">
        <p>
          These terms are governed by the laws of India. If you have a problem with Velox Connect, please contact us first so we can try
          to solve it.
        </p>
      </Section>

      <Section id="changes" title="11. Changes to these terms">
        <p>
          We may update these terms. If a change matters, we will tell members by email or on the site before it takes effect. Using Velox
          Connect after that means you accept the new terms.
        </p>
      </Section>

      <Section id="contact" title="12. Contact">
        <p>
          Questions about these terms: see <Link href="/contact" className="text-emerald-300 hover:text-emerald-200">Contact us</Link>.
        </p>
      </Section>
    </PolicyPage>
  );
}
