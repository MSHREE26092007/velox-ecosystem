import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import type { BulkCardType, BulkQuote, SupportMessageStatus, SupportTopic } from '@/lib/validators/support';

// The Contact us page: the owner's public contact details, and the messages
// people send with its form; plus team quote requests from the Bulk & corporate
// orders page. Server-only: browsers cannot read these tables.

export type SiteContact = {
  business_address: string | null;
  support_email: string | null;
  support_phone: string | null;
  support_hours: string | null;
  grievance_officer: string | null;
};

export const EMPTY_SITE_CONTACT: SiteContact = {
  business_address: null,
  support_email: null,
  support_phone: null,
  support_hours: null,
  grievance_officer: null,
};

const CONTACT_COLUMNS = 'business_address, support_email, support_phone, support_hours, grievance_officer';

export async function getSiteContact(): Promise<SiteContact> {
  const { data, error } = await getControlPlaneAdmin().from('site_settings').select(CONTACT_COLUMNS).eq('id', true).maybeSingle();
  if (error) throw new Error(`Could not load the contact details: ${error.message}`);
  return data ? { ...EMPTY_SITE_CONTACT, ...(data as Partial<SiteContact>) } : EMPTY_SITE_CONTACT;
}

export async function saveSiteContact(values: SiteContact): Promise<SiteContact> {
  const { error } = await getControlPlaneAdmin().from('site_settings').upsert({ id: true, ...values }, { onConflict: 'id' });
  if (error) throw new Error(`Could not save the contact details: ${error.message}`);
  return getSiteContact();
}

/** Contact details Indian online-selling rules ask a seller to show, which are still missing. */
export function missingSellerDetails(contact: SiteContact): string[] {
  const missing: string[] = [];
  if (!contact.business_address) missing.push('business address');
  if (!contact.grievance_officer) missing.push('name of the person who handles complaints');
  if (!contact.support_email && !contact.support_phone) missing.push('support email or phone number');
  return missing;
}

export type SupportMessage = {
  id: string;
  topic: SupportTopic;
  name: string;
  email: string | null;
  phone: string | null;
  order_number: string | null;
  /** Always set on Contact us messages; a quote request may come without one. */
  message: string | null;
  // The details of a team quote request (topic 'bulk'); null on Contact us messages.
  company: string | null;
  card_count: number | null;
  card_type: BulkCardType | null;
  delivery_city: string | null;
  delivery_pin: string | null;
  needed_by: string | null;
  user_id: string | null;
  status: SupportMessageStatus;
  created_at: string;
  done_at: string | null;
};

const MESSAGE_COLUMNS =
  'id, topic, name, email, phone, order_number, message, company, card_count, card_type, delivery_city, delivery_pin, needed_by, user_id, status, created_at, done_at';

export async function createSupportMessage(
  values: Pick<SupportMessage, 'topic' | 'name' | 'email' | 'phone' | 'order_number' | 'message'>,
  userId: string | null
): Promise<void> {
  const { error } = await getControlPlaneAdmin().from('support_messages').insert({ ...values, user_id: userId });
  if (error) throw new Error(`Could not save the message: ${error.message}`);
}

/** A team quote request from the Bulk & corporate orders page. */
export async function createBulkQuote(values: BulkQuote, userId: string | null): Promise<void> {
  const { error } = await getControlPlaneAdmin()
    .from('support_messages')
    .insert({ ...values, topic: 'bulk', order_number: null, user_id: userId });
  if (error) throw new Error(`Could not save the quote request: ${error.message}`);
}

export async function listSupportMessages(status?: SupportMessageStatus): Promise<SupportMessage[]> {
  let query = getControlPlaneAdmin().from('support_messages').select(MESSAGE_COLUMNS);
  if (status) query = query.eq('status', status);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(`Could not load the messages: ${error.message}`);
  return (data ?? []) as SupportMessage[];
}

export async function countNewSupportMessages(): Promise<number> {
  const { count, error } = await getControlPlaneAdmin()
    .from('support_messages')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'new');
  if (error) throw new Error(`Could not count the messages: ${error.message}`);
  return count ?? 0;
}

export async function setSupportMessageStatus(id: string, status: SupportMessageStatus): Promise<void> {
  const { data, error } = await getControlPlaneAdmin()
    .from('support_messages')
    .update({ status, done_at: status === 'done' ? new Date().toISOString() : null })
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error) throw new Error(`Could not update the message: ${error.message}`);
  if (!data) throw new ActionError('That message no longer exists. Refresh the page.');
}
