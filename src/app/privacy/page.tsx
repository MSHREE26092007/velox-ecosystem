import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Nfc } from 'lucide-react';
import { BUSINESS } from '@/components/policy/business';
import { POLICY_DRAFT } from '@/components/policy/PolicyDraft';
import { BackButton } from '@/components/site/BackButton';

export const metadata: Metadata = {
  title: 'Privacy Policy | Velox Connect',
  description: 'How Velox Connect collects, uses and protects personal data.',
  alternates: { canonical: '/privacy' },
  robots: POLICY_DRAFT ? { index: false, follow: false } : undefined,
};

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-zinc-800/80 pt-7">
      <h2 className="text-lg font-extrabold tracking-tight text-white">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function SubHeading({ children }: { children: ReactNode }) {
  return <h3 className="pt-2 text-sm font-bold text-emerald-300">{children}</h3>;
}

function List({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5 marker:text-zinc-600">{children}</ul>;
}

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-10 text-[15px] leading-relaxed text-zinc-300">
      <div className="mx-auto w-full max-w-2xl">
        <BackButton href="/" className="mb-6" />
        <Link href="/" className="mx-auto flex w-fit items-center gap-2 text-sm font-bold text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Nfc className="h-5 w-5" />
          </span>
          Velox Connect
        </Link>

        <article className="mt-6 space-y-7 rounded-3xl border border-zinc-800/90 bg-zinc-900/70 p-6 shadow-2xl shadow-black/40 sm:p-10">
          {POLICY_DRAFT ? (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
              <p className="font-bold text-amber-300">Draft for review: not published</p>
              <p className="mt-1 text-amber-100/90">
                This draft describes how the site works today. Amber notes mark details the owner still has to
                confirm. It is not legal advice; a lawyer should review it before it is published.
              </p>
            </div>
          ) : null}

          <header>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Privacy Policy</h1>
            <p className="mt-2 text-zinc-400">
              This policy explains what personal data Velox Connect collects, why we collect it, where it is stored
              and the choices you have.
            </p>
          </header>

          <Section id="who-we-are" title="1. Who we are">
            <p>
              Velox Connect is a digital business card service. Members get a card page and an NFC card that shares
              it with one tap. In this policy, “we” and “us” mean Velox Connect, and a “member” is someone with a
              Velox Connect account. Our business details are on the{' '}
              <Link href="/contact" className="text-emerald-300 hover:text-emerald-200">
                Contact us
              </Link>{' '}
              page.
            </p>
            <p>
              This policy covers the website at {BUSINESS.website}.
            </p>
          </Section>

          <Section id="summary" title="2. The short version">
            <List>
              <li>Your card is public. Anyone with its link can see everything you put on it.</li>
              <li>
                Each member’s card, leads, contacts and wallet records are kept in a database in the member’s own
                Supabase account, which we set up with them. Members without one use our database in Mumbai, India,
                where their records are kept apart from every other member’s.
              </li>
              <li>We don’t use advertising, analytics or tracking tools, and we don’t sell personal data.</li>
              <li>Our support staff can search inside members’ workspaces to help, and every search is recorded.</li>
            </List>
          </Section>

          <Section id="what-we-collect" title="3. What we collect">
            <SubHeading>Your account</SubHeading>
            <List>
              <li>
                Your email address and password, if you sign up with email. Your password is stored by our sign-in
                provider, Supabase, only in scrambled (hashed) form. We never see it.
              </li>
              <li>
                If you choose “Continue with Google”, Google shares your name, email address, whether that email is
                verified, a link to your Google profile picture and your Google account ID. We use your name to fill in
                your card. We don’t show your Google profile picture.
              </li>
              <li>
                When you set up your workspace: your full name, business name, job title, phone number and your card
                address (for example, /c/your-name).
              </li>
            </List>

            <SubHeading>Your card</SubHeading>
            <List>
              <li>
                Whatever you choose to add: a photo, bio, phone and WhatsApp numbers, email address, website, LinkedIn
                and Instagram usernames, location, industry, UPI ID, a catalog PDF, links (for example to social media,
                an online store, a payment page or a map) with the names you give them, files you share on your card
                (PDFs and pictures), and products with names, descriptions, prices and photos.
              </li>
              <li>
                Your card is public. Anyone who opens its link, taps your NFC card or scans your QR code can see
                everything on it and save it as a contact. The chip ID of your NFC card is not shown.
              </li>
            </List>

            <SubHeading>Founder directory (optional)</SubHeading>
            <p>
              This is off unless you switch it on. If you list yourself, your name, business name, job title,
              industry, city, bio, photo and tags appear in the public founder directory, where anyone can search
              them. You can switch it off at any time.
            </p>

            <SubHeading>Details visitors send to a member</SubHeading>
            <List>
              <li>
                A visitor to a card can send that member their name and phone number, and if they wish an email
                address, company name, a link, a note and a brochure file (PDF or image, up to 15 MB). These go only
                to that member’s private workspace.
              </li>
              <li>
                If the visitor is signed in to their own Velox Connect workspace, their card address is attached so
                the member can see who connected.
              </li>
            </List>

            <SubHeading>Saved contacts</SubHeading>
            <p>
              A signed-in member can save another member’s card to their contacts. This copies the card’s public
              details (name, business name, job title, phone, email, website and location) into the saving
              member’s private workspace, together with any notes they add.
            </p>

            <SubHeading>Wallet and POS records</SubHeading>
            <List>
              <li>
                Members who use Velox Pay POS can register a prepaid wallet for a customer’s NFC card. This stores
                the holder’s name, phone number, the card’s chip ID and its balance, and a record of each payment and
                top-up (amount, note and time), in that member’s private workspace.
              </li>
              <li>
                Velox Connect does not process payments between members and their customers and does not hold their
                money. The UPI button on a card opens the visitor’s own UPI app with the member’s UPI ID filled in, and
                the payment happens in that app. (Card shop orders are paid to us directly by UPI: see Card orders.)
              </li>
            </List>

            <SubHeading>Entry check-in records</SubHeading>
            <p>
              Members who run an entry check-in desk (for example at a gym, office or event) can give passes to
              people’s NFC cards. A pass stores the holder’s name, the card’s chip ID, and if the member adds them a
              phone number, a plan or role and a last day. Each card tapped at the desk is recorded with the time, the
              chip ID, the name on its pass and whether the person was let in. These records are kept in that member’s
              private workspace: a pass until the member deletes it, and the entry record until the member’s account
              is closed.
            </p>

            <SubHeading>Card orders</SubHeading>
            <List>
              <li>
                If you buy cards from the Velox card shop, we keep your order: the cards and amounts, your name, phone
                number, email address (if you give it) and delivery address, any note you add, and the 12-digit UPI
                reference number you enter after paying. We use them to check your payment, deliver your order and
                for our accounts.
              </li>
              <li>
                You pay in your own UPI app. We don’t see or store your bank details or UPI PIN.
              </li>
            </List>

            <SubHeading>Messages you send us</SubHeading>
            <p>
              If you use the form on the Contact us page, we keep your name, the email address and phone number you
              give, your order number if you add one, your message, and the account you were signed in with, if any.
              We use them only to reply to you and help you.
            </p>

            <SubHeading>Velox cards</SubHeading>
            <p>
              We record which Velox card is linked to which member’s card page, when it was linked, and the chip ID of
              cards we write. The card administrator assigns each physical card and manages its profile and tap destination.
            </p>

            <SubHeading>Card view counts</SubHeading>
            <p>
              When someone opens a member’s card page, we add one to that member’s count for the day, and note
              whether it came from a tap on a Velox card or from the QR code. Only these daily totals are stored:
              nothing about the visitor. Visits by the member themselves, link previews and bots are not counted.
            </p>

            <SubHeading>Technical data</SubHeading>
            <List>
              <li>
                We use cookies to keep you signed in. We
                don’t use advertising or analytics cookies.
              </li>
              <li>
                IP address: to slow down spam on public forms, we count how often each IP address sends them. These
                counts are held only in the server’s working memory, are never saved to a database, and are lost when
                the server restarts.
              </li>
              <li>
                Server logs: our hosting and database providers keep technical logs of requests (such as IP address,
                browser type and time) to run and protect the service. When something goes wrong, error details are
                written to these logs and can occasionally include part of the data involved. These logs are kept
                for a limited time set by those providers.
              </li>
            </List>
          </Section>

          <Section id="how-we-use-it" title="4. How we use it">
            <List>
              <li>To create your account and show your card to the people you share it with.</li>
              <li>To deliver visitors’ details and brochures to the member they chose.</li>
              <li>To show your listing in the founder directory, if you switch it on.</li>
              <li>To set up and run each member’s private workspace.</li>
              <li>To take, check and deliver card orders, and to keep our accounts.</li>
              <li>To link Velox cards to card pages and show members how often their card was viewed.</li>
              <li>To send password-reset emails when you ask for one.</li>
              <li>To email you a confirmation when you ask for a card.</li>
              <li>
                To email our own team when you order cards, ask for a card or contact us, and
                when a visitor leaves a message on one of our own cards. The email has the name and a short summary.
              </li>
              <li>To help you when you contact support.</li>
              <li>To keep the service secure and to stop spam and abuse.</li>
            </List>
            <p>We don’t sell personal data, and we don’t use it for advertising.</p>
          </Section>

          <Section id="where-it-is-stored" title="5. Where it is stored">
            <List>
              <li>
                Accounts: in Supabase’s sign-in service and our database, in Mumbai, India. The database holds the
                list of members (name, email, business name, job title, phone and card address), directory listings,
                card orders, Velox card links, card view counts, messages sent to us from the Contact us page, and
                the record of support staff access. For each member it also holds our own record of their card (the
                card model, the date they got it and a private note), how much storage their workspace uses, and, if
                their workspace is in their own Supabase account, that project’s address and an access key to it.
              </li>
              <li>
                Each member’s workspace: in a Supabase project in the member’s own Supabase account, which we set up
                with them, normally in Mumbai, India. It holds their card, products, leads, brochures, saved contacts,
                wallet records and entry check-in records. We keep the project’s access key encrypted so that the card
                and dashboard can work. Supabase’s own terms and privacy policy apply to that account.
              </li>
              <li>
                Members without a database of their own: their workspace is in our database in Mumbai, India, with
                every record marked with the member it belongs to.
              </li>
              <li>
                Website: hosted by Vercel, with servers in Mumbai. Pages and public files may be delivered through
                Vercel’s worldwide network.
              </li>
              <li>
                Files: kept with the member’s workspace. Photos, product images, catalog PDFs and other files that
                members share on their card are public files.
                Brochures that visitors send are private, and the member opens them with links that expire after one
                hour.
              </li>
            </List>
            <p>
              Supabase, Vercel and Google are companies based outside India. Our data is stored in Mumbai, but these
              companies may process or access it from other countries to run their services.
            </p>
          </Section>

          <Section id="who-can-see-it" title="6. Who can see your data">
            <List>
              <li>Anyone: your card and its products, and your directory listing if you switch it on.</li>
              <li>
                You: everything in your own workspace. If it is in your own Supabase account, you can also open and
                manage it there.
              </li>
              <li>
                Our support staff: they read the messages you send us, can see the list of members, and can search
                inside members’ workspaces
                (leads, contacts, products and wallet records) to help with support. Every such search is recorded
                with the staff account, the member (when one member’s workspace is searched), the search words (up to
                200 characters) and the time. Suspending, reactivating or repairing a member’s workspace is recorded
                too, and so are switching off or unlinking their Velox cards, connecting their own database, checking
                its storage use, assigning cards and opening or editing card profiles. If a member invites us to their Supabase
                organization, we can also open their project there to install updates. Today, only the owner of
                Velox Connect has this access.
              </li>
              <li>
                Our order staff: if you buy cards from our shop, they see your order, contact details, delivery
                address and the UPI reference number you enter, so they can check your payment and send the cards.
                They can also see which cards are linked to which member.
              </li>
              <li>
                Courier companies: your name, phone number and delivery address, so they can deliver your order.
              </li>
              <li>
                Service providers that run the service for us: Supabase (databases, sign-in, file storage and
                emails), Vercel (website hosting) and Google (Gmail, which sends our emails, and Google sign-in if you
                choose it).
              </li>
              <li>
                Search engines: card pages are not hidden from search engines. Cards listed in the directory are
                linked from a public page and may appear in search results. Account pages, such as the dashboard, are
                hidden from search engines.
              </li>
              <li>
                Government authorities, courts or police, when the law requires us to share it.
              </li>
            </List>
          </Section>

          <Section id="other-apps" title="7. Links to other apps">
            <p>
              Buttons on cards open other services, such as WhatsApp, LinkedIn, Instagram, email, phone and UPI apps,
              or a member’s website. A card can also direct a tap straight to one of these services.
              Those services have their own privacy policies.
            </p>
          </Section>

          <Section id="how-long" title="8. How long we keep data">
            <p>
              Nothing is deleted automatically today. Your data stays until you delete it, or until you ask us to
              close your account, when we delete your account, card and workspace. If your workspace is in your own
              Supabase account, we delete the access key we keep and stop using the project; the project and its data
              stay in your account until you delete them there. We keep card orders for as long as tax and accounting
              laws require.
            </p>
          </Section>

          <Section id="your-choices" title="9. Your choices and rights">
            <List>
              <li>Ask us to change or remove details from your issued card at any time.</li>
              <li>Delete leads, saved contacts and products from your dashboard.</li>
              <li>Switch your directory listing off.</li>
              <li>
                Download a copy of your data from your dashboard: a JSON file with your profile, products, leads,
                saved contacts, wallets, transactions, entry passes and entry log.
              </li>
              <li>
                To close your account and delete your data, contact us.
              </li>
              <li>
                If you sent your details to a member, you can ask that member to delete them, or contact us.
              </li>
            </List>
            <p>
              Depending on the law that applies to you, including India’s Digital Personal Data Protection Act, 2023,
              you may have the right to access, correct and erase your data, to withdraw your consent, to nominate
              someone to act for you, and to complain.
            </p>
          </Section>

          <Section id="security" title="10. Security">
            <List>
              <li>Connections to the site are encrypted (HTTPS).</li>
              <li>
                Each member’s data is kept apart from every other member’s: browsers cannot read the member tables at
                all, and our server only ever reads or changes the signed-in member’s own records.
              </li>
              <li>Access keys we store for connected services are encrypted (AES-256-GCM).</li>
              <li>Passwords are stored only in hashed form, by Supabase.</li>
              <li>Public forms have spam limits, and support staff access to member workspaces is recorded.</li>
            </List>
            <p>
              No system is completely secure. If a security breach puts your personal data at risk, we will tell
              you and the authorities as the law requires.
            </p>
          </Section>

          <Section id="children" title="11. Children">
            <p>
              Velox Connect is meant for business owners and professionals. If you think a child has given us
              personal data, contact us and we will delete it.
            </p>
          </Section>

          <Section id="changes" title="12. Changes to this policy">
            <p>
              If we change this policy, we will update this page, and tell members about important changes by
              email or on the site.
            </p>
          </Section>

          <Section id="contact" title="13. Contact and complaints">
            <p>
              For questions, requests or complaints about your data, send us a message from the{' '}
              <Link href="/contact" className="text-emerald-300 hover:text-emerald-200">
                Contact us
              </Link>{' '}
              page and choose “My personal data” or “A complaint”. It goes to our Grievance Officer. We acknowledge
              complaints within 48 hours and resolve them within one month. Our other contact details are on that
              page too.
            </p>
          </Section>
        </article>

        <p className="mt-6 text-center text-xs text-zinc-500">
          <Link href="/" className="font-semibold text-zinc-400 hover:text-white">
            Back to Velox Connect
          </Link>
        </p>
      </div>
    </main>
  );
}
