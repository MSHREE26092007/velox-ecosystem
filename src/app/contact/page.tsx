import { ContactForm } from '@/components/policy/ContactForm';
import { BUSINESS } from '@/components/policy/business';
import { policyMetadata, List, PolicyPage, Section } from '@/components/policy/PolicyDraft';
import { EMPTY_SITE_CONTACT, getSiteContact, type SiteContact } from '@/lib/platform/support-inbox';
import { normalizePhoneForWhatsApp } from '@/lib/validators/velox';

// The owner's contact details can change at any time on the owner console.
export const dynamic = 'force-dynamic';
export const metadata = policyMetadata('Contact us', 'How to reach Velox Connect for help with your card, orders or data.', '/contact');

const linkClass = 'font-semibold text-emerald-300 hover:text-emerald-200';

async function loadContact(): Promise<SiteContact> {
  try {
    return await getSiteContact();
  } catch (error) {
    console.error('[velox] loading the contact details failed:', error);
    return EMPTY_SITE_CONTACT;
  }
}

export default async function ContactPage() {
  const contact = await loadContact();

  return (
    <PolicyPage title="Contact us" intro={<p>Here is how to reach {BUSINESS.name}.</p>}>
      <Section id="business" title="1. Business details">
        <List>
          <li>Business name: {BUSINESS.name}</li>
          {contact.business_address ? <li>Address: {contact.business_address}</li> : null}
          <li>Website: {BUSINESS.website}</li>
          {contact.support_email ? (
            <li>
              Email:{' '}
              <a href={`mailto:${contact.support_email}`} className={linkClass}>
                {contact.support_email}
              </a>
            </li>
          ) : null}
          {contact.support_phone ? (
            <li>
              Phone:{' '}
              <a href={`tel:${contact.support_phone.replace(/[^+\d]/g, '')}`} className={linkClass}>
                {contact.support_phone}
              </a>{' '}
              (
              <a
                href={`https://wa.me/${normalizePhoneForWhatsApp(contact.support_phone)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                WhatsApp
              </a>
              )
            </li>
          ) : null}
          {contact.support_hours ? <li>Hours: {contact.support_hours}</li> : null}
        </List>
      </Section>

      <Section id="message" title="2. Send us a message">
        <p>For help with your card, your account or an order, send us a message here. For orders, please add your order number.</p>
        <ContactForm />
      </Section>

      <Section id="grievance" title="3. Complaints">
        <p>
          If we have not solved your problem, or you have a question or complaint about your personal data, send us a message above
          and choose “A complaint” or “My personal data”
          {contact.support_email ? (
            <>
              , or email{' '}
              <a href={`mailto:${contact.support_email}`} className={linkClass}>
                {contact.support_email}
              </a>
            </>
          ) : null}
          . It goes to our Grievance Officer{contact.grievance_officer ? `, ${contact.grievance_officer}` : ''}. We acknowledge
          complaints within 48 hours and resolve them within one month.
        </p>
      </Section>
    </PolicyPage>
  );
}
