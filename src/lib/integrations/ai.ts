import { getAiProviderStatus } from '@/lib/integrations/status';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/integrations/ai is server-only.');
}

export class IntegrationNotConfiguredError extends Error {
  readonly statusCode = 503;
  readonly missingEnv: string[];
  constructor(message: string, missingEnv: string[]) {
    super(message);
    this.name = 'IntegrationNotConfiguredError';
    this.missingEnv = missingEnv;
  }
}

export interface AiCompletionResult {
  text: string;
  provider: 'gemini' | 'openai';
  model: string;
}

export async function runAiCompletion(params: {
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  inlineImage?: { mimeType: string; base64Data: string };
}): Promise<AiCompletionResult> {
  const status = getAiProviderStatus();
  if (!status.configured) {
    throw new IntegrationNotConfiguredError(
      'AI integration is not configured yet. Add GEMINI_API_KEY (or OPENAI_API_KEY) in Vercel environment variables.',
      ['GEMINI_API_KEY']
    );
  }

  if (status.active === 'gemini') {
    const key = process.env.GEMINI_API_KEY!.trim();
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
    const parts: Array<Record<string, unknown>> = [{ text: params.prompt }];
    if (params.inlineImage) {
      parts.push({
        inline_data: {
          mime_type: params.inlineImage.mimeType,
          data: params.inlineImage.base64Data,
        },
      });
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.system }] },
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: params.temperature ?? 0.4,
            maxOutputTokens: params.maxTokens ?? 900,
            ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API failed (${res.status}): ${errText.slice(0, 240)}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
    if (!text) throw new Error('Gemini API returned an empty response.');
    return { text, provider: 'gemini', model };
  }

  // OpenAI fallback (supports vision data URLs too)
  const key = process.env.OPENAI_API_KEY!.trim();
  const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
  const userContent: unknown = params.inlineImage
    ? [
        { type: 'text', text: params.prompt },
        {
          type: 'image_url',
          image_url: { url: `data:${params.inlineImage.mimeType};base64,${params.inlineImage.base64Data}` },
        },
      ]
    : params.prompt;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: params.temperature ?? 0.4,
      max_tokens: params.maxTokens ?? 900,
      ...(params.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: params.system },
        { role: 'user', content: userContent },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI API failed (${res.status}): ${errText.slice(0, 240)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content?.trim() ?? '';
  if (!text) throw new Error('OpenAI API returned an empty response.');
  return { text, provider: 'openai', model };
}

export function buildCardContextPrompt(profile: {
  full_name: string;
  business_name?: string | null;
  role?: string | null;
  bio?: string | null;
  location?: string | null;
  phone?: string | null;
  email?: string | null;
  website_url?: string | null;
  upi_id?: string | null;
  products?: Array<{ name: string; price: number; unit?: string | null; description?: string | null }>;
}): string {
  const catalog = (profile.products ?? [])
    .slice(0, 20)
    .map((p) => `- ${p.name}: INR ${p.price}${p.unit ? ` / ${p.unit}` : ''}${p.description ? ` — ${p.description}` : ''}`)
    .join('\n');

  return [
    `You are the official AI Digital Twin for ${profile.full_name}${profile.business_name ? ` (${profile.business_name})` : ''}.`,
    'Answer strictly using the facts below. Never invent prices, phone numbers, discounts, or promises not listed here.',
    'Keep answers concise, helpful, mobile-friendly, and invite the visitor to book a slot or drop their contact details when appropriate.',
    `Name: ${profile.full_name}`,
    profile.role ? `Role: ${profile.role}` : '',
    profile.business_name ? `Business: ${profile.business_name}` : '',
    profile.location ? `Location: ${profile.location}` : '',
    profile.bio ? `About: ${profile.bio}` : '',
    profile.phone ? `Phone: ${profile.phone}` : '',
    profile.email ? `Email: ${profile.email}` : '',
    profile.website_url ? `Website: ${profile.website_url}` : '',
    profile.upi_id ? `UPI ID: ${profile.upi_id}` : '',
    catalog ? `Catalog:\n${catalog}` : 'Catalog: No listed products yet.',
  ]
    .filter(Boolean)
    .join('\n');
}
