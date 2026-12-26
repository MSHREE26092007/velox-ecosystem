import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/integrations/messaging is server-only.');
}

export async function sendWhatsAppTextMessage(params: {
  toPhoneDigits: string;
  body: string;
  tenantId?: string | null;
}): Promise<{ messageId: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const missing: string[] = [];
  if (!token) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!phoneNumberId) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  if (missing.length > 0) {
    throw new IntegrationNotConfiguredError(
      'Meta WhatsApp Business Cloud API credentials are not configured yet.',
      missing
    );
  }

  const to = params.toPhoneDigits.replace(/[^\d]/g, '');
  if (to.length < 10) throw new Error('Invalid recipient WhatsApp phone number.');

  const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId!)}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: params.body.slice(0, 4096) },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`WhatsApp Cloud API failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = (await res.json()) as { messages?: Array<{ id?: string }> };
  const messageId = data.messages?.[0]?.id ?? '';

  await getControlPlaneAdmin().from('whatsapp_messages').insert({
    tenant_id: params.tenantId ?? null,
    wa_message_id: messageId || null,
    direction: 'outbound',
    peer_phone: to,
    body: params.body.slice(0, 4000),
    status: 'sent',
  });

  return { messageId };
}

export async function sendResendEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ id: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const missing: string[] = [];
  if (!apiKey) missing.push('RESEND_API_KEY');
  if (!from) missing.push('EMAIL_FROM');
  if (missing.length > 0) {
    throw new IntegrationNotConfiguredError('Resend email credentials are not configured yet.', missing);
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: from!,
      to: [params.to.trim()],
      subject: params.subject.slice(0, 180),
      text: params.text.slice(0, 10000),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Resend API failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = (await res.json()) as { id?: string };
  return { id: data.id ?? '' };
}

export async function processDueFollowUps(limit = 25): Promise<{ processed: number; sent: number; failed: number; skippedUnconfigured: number }> {
  const admin = getControlPlaneAdmin();
  const { data: items } = await admin
    .from('follow_up_queue')
    .select('*')
    .eq('status', 'pending')
    .lte('scheduled_for', new Date().toISOString())
    .order('scheduled_for', { ascending: true })
    .limit(limit);

  let sent = 0;
  let failed = 0;
  let skippedUnconfigured = 0;

  for (const item of items ?? []) {
    try {
      if (item.channel === 'whatsapp') {
        await sendWhatsAppTextMessage({
          toPhoneDigits: String(item.recipient),
          body: String(item.body),
          tenantId: item.tenant_id as string,
        });
      } else {
        await sendResendEmail({
          to: String(item.recipient),
          subject: String(item.subject || 'Follow-up from Velox Connect'),
          text: String(item.body),
        });
      }
      await admin
        .from('follow_up_queue')
        .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
        .eq('id', item.id);
      sent += 1;
    } catch (err) {
      if (err instanceof IntegrationNotConfiguredError) {
        skippedUnconfigured += 1;
        continue;
      }
      await admin
        .from('follow_up_queue')
        .update({ status: 'failed', last_error: err instanceof Error ? err.message.slice(0, 300) : 'Send failed' })
        .eq('id', item.id);
      failed += 1;
    }
  }

  return { processed: (items ?? []).length, sent, failed, skippedUnconfigured };
}
