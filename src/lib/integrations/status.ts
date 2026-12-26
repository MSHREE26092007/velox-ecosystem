if (typeof window !== 'undefined') {
  throw new Error('src/lib/integrations/status is server-only.');
}

export interface IntegrationItem {
  id: string;
  group: 'AI Suite' | 'Wallets' | 'Payments' | 'Messaging' | 'India APIs' | 'Automation';
  label: string;
  configured: boolean;
  requiredEnv: string[];
  missingEnv: string[];
  note: string;
}

function checkEnv(keys: string[]): { configured: boolean; missing: string[] } {
  const missing = keys.filter((k) => !process.env[k]?.trim());
  return { configured: missing.length === 0, missing };
}

export function getAiProviderStatus() {
  const gemini = checkEnv(['GEMINI_API_KEY']);
  const openai = checkEnv(['OPENAI_API_KEY']);
  const active = gemini.configured ? 'gemini' : openai.configured ? 'openai' : null;
  return { configured: active !== null, active, gemini, openai };
}

export function getIntegrationStatuses(): IntegrationItem[] {
  const ai = getAiProviderStatus();
  const apple = checkEnv(['APPLE_PASS_TYPE_ID', 'APPLE_TEAM_ID', 'APPLE_PASS_CERT_PEM', 'APPLE_PASS_KEY_PEM']);
  const google = checkEnv(['GOOGLE_WALLET_ISSUER_ID', 'GOOGLE_WALLET_CLIENT_EMAIL', 'GOOGLE_WALLET_PRIVATE_KEY']);
  const razorpay = checkEnv(['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']);
  const stripe = checkEnv(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']);
  const whatsapp = checkEnv(['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN']);
  const email = checkEnv(['RESEND_API_KEY', 'EMAIL_FROM']);
  const gst = checkEnv(['GST_API_BASE_URL', 'GST_API_KEY']);
  const indiamart = checkEnv(['INDIAMART_CRM_KEY']);
  const ondc = checkEnv(['ONDC_SUBSCRIBER_ID', 'ONDC_UNIQUE_KEY_ID', 'ONDC_SIGNING_PRIVATE_KEY']);
  const cron = checkEnv(['CRON_SECRET']);

  return [
    {
      id: 'ai',
      group: 'AI Suite',
      label: 'AI Digital Twin, OCR, Proposals, Negotiation & Translation',
      configured: ai.configured,
      requiredEnv: ['GEMINI_API_KEY (or OPENAI_API_KEY)'],
      missingEnv: ai.configured ? [] : ['GEMINI_API_KEY'],
      note: ai.configured ? `Active provider: ${ai.active}` : 'Add GEMINI_API_KEY or OPENAI_API_KEY in Vercel to enable live AI calls.',
    },
    {
      id: 'google_wallet',
      group: 'Wallets',
      label: 'Google Wallet RS256 Pass JWT',
      configured: google.configured,
      requiredEnv: ['GOOGLE_WALLET_ISSUER_ID', 'GOOGLE_WALLET_CLIENT_EMAIL', 'GOOGLE_WALLET_PRIVATE_KEY'],
      missingEnv: google.missing,
      note: 'Signs real RS256 Google Wallet Save URLs with zero SDK bloat.',
    },
    {
      id: 'apple_wallet',
      group: 'Wallets',
      label: 'Apple Wallet (.pkpass) Signing',
      configured: apple.configured,
      requiredEnv: ['APPLE_PASS_TYPE_ID', 'APPLE_TEAM_ID', 'APPLE_PASS_CERT_PEM', 'APPLE_PASS_KEY_PEM'],
      missingEnv: apple.missing,
      note: 'Requires Apple Developer Pass Type certificate + WWDR CA cert.',
    },
    {
      id: 'razorpay',
      group: 'Payments',
      label: 'Razorpay Orders & Subscription Webhooks (INR)',
      configured: razorpay.configured,
      requiredEnv: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
      missingEnv: razorpay.missing,
      note: 'Webhook endpoint: /api/webhooks/razorpay',
    },
    {
      id: 'stripe',
      group: 'Payments',
      label: 'Stripe Checkout & Subscription Webhooks',
      configured: stripe.configured,
      requiredEnv: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
      missingEnv: stripe.missing,
      note: 'Webhook endpoint: /api/webhooks/stripe',
    },
    {
      id: 'whatsapp',
      group: 'Messaging',
      label: 'Meta WhatsApp Business Cloud API & AI Bot',
      configured: whatsapp.configured,
      requiredEnv: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN'],
      missingEnv: whatsapp.missing,
      note: 'Webhook endpoint: /api/webhooks/whatsapp (+ optional META_APP_SECRET)',
    },
    {
      id: 'email',
      group: 'Messaging',
      label: 'Resend Transactional Email & Follow-ups',
      configured: email.configured,
      requiredEnv: ['RESEND_API_KEY', 'EMAIL_FROM'],
      missingEnv: email.missing,
      note: 'Powers automated booking reminders and scheduled follow-ups.',
    },
    {
      id: 'gst',
      group: 'India APIs',
      label: 'Live GSTIN Verification API (GSP / Sandbox / Protean)',
      configured: gst.configured,
      requiredEnv: ['GST_API_BASE_URL', 'GST_API_KEY'],
      missingEnv: gst.missing,
      note: 'Format regex validation already runs live without API keys.',
    },
    {
      id: 'indiamart',
      group: 'India APIs',
      label: 'IndiaMART CRM Pull API Lead Sync',
      configured: indiamart.configured,
      requiredEnv: ['INDIAMART_CRM_KEY'],
      missingEnv: indiamart.missing,
      note: 'Deduplicates pulled leads into connections + CRM timeline.',
    },
    {
      id: 'ondc',
      group: 'India APIs',
      label: 'ONDC Beckn 1.2 Seller Catalog Publishing',
      configured: ondc.configured,
      requiredEnv: ['ONDC_SUBSCRIBER_ID', 'ONDC_UNIQUE_KEY_ID', 'ONDC_SIGNING_PRIVATE_KEY'],
      missingEnv: ondc.missing,
      note: 'Unsigned Beckn preview endpoint is available for registered admins.',
    },
    {
      id: 'cron',
      group: 'Automation',
      label: 'Scheduled Follow-Up Queue Runner',
      configured: cron.configured,
      requiredEnv: ['CRON_SECRET'],
      missingEnv: cron.missing,
      note: 'Call POST /api/cron/follow-ups with Bearer CRON_SECRET.',
    },
  ];
}
