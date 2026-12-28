import { NextResponse } from 'next/server';
import { buildCardContextPrompt, IntegrationNotConfiguredError, runAiCompletion } from '@/lib/integrations/ai';
import { sendWhatsAppTextMessage } from '@/lib/integrations/messaging';
import { validateMetaWebhookRequest } from '@/lib/integrations/signatures';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  if (!verifyToken) {
    return NextResponse.json({ ok: false, error: 'WHATSAPP_VERIFY_TOKEN not configured.' }, { status: 503 });
  }
  const url = new URL(req.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');
  if (mode === 'subscribe' && token === verifyToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ ok: false, error: 'Verification failed.' }, { status: 403 });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const check = validateMetaWebhookRequest({
    rawBody,
    signatureHeader: req.headers.get('x-hub-signature-256'),
    appSecret: process.env.META_APP_SECRET,
  });
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: check.status });
  }

  const body = JSON.parse(rawBody || '{}') as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          messages?: Array<{ id?: string; from?: string; type?: string; text?: { body?: string } }>;
        };
      }>;
    }>;
  };

  const messages = body.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.messages ?? []) ?? []) ?? [];
  const admin = getControlPlaneAdmin();

  for (const msg of messages) {
    if (msg.type !== 'text' || !msg.from || !msg.text?.body) continue;
    await admin.from('whatsapp_messages').insert({
      wa_message_id: msg.id ?? null,
      direction: 'inbound',
      peer_phone: msg.from,
      body: msg.text.body.slice(0, 4000),
      status: 'received',
    });

    try {
      const system = buildCardContextPrompt({
        full_name: 'Velox Connect Concierge',
        business_name: 'Velox Connect',
        bio: 'AI-powered NFC business card platform in India. Guide visitors to request a card at https://velox-card-request.vercel.app or explore plans at https://velox-connect.vercel.app.',
        website_url: 'https://velox-connect.vercel.app',
      });
      const ai = await runAiCompletion({ system, prompt: msg.text.body, maxTokens: 280 });
      await sendWhatsAppTextMessage({ toPhoneDigits: msg.from, body: ai.text });
    } catch (err) {
      if (!(err instanceof IntegrationNotConfiguredError)) {
        console.error('[velox] WhatsApp auto-reply error:', err);
      }
    }
  }

  return NextResponse.json({ ok: true });
}
