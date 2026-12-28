import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildCardContextPrompt, IntegrationNotConfiguredError, runAiCompletion } from '@/lib/integrations/ai';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  slug: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(1200),
  sessionId: z.string().trim().min(4).max(80).optional(),
  channel: z.enum(['web', 'voice']).optional(),
  language: z.string().trim().max(40).optional(),
});

export async function POST(req: Request) {
  try {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Please send a valid card slug and message.' }, { status: 400 });
    }
    await enforceRateLimit('ai-twin', 20, 60_000);

    const card = await loadPublicCard(parsed.data.slug);
    if (card.status !== 'ok') {
      return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });
    }

    const langNote = parsed.data.language && parsed.data.language !== 'en'
      ? `\nRespond naturally in ${parsed.data.language}.`
      : '';
    const system = buildCardContextPrompt({ ...card.profile, role: card.profile.job_title }) + langNote;

    const result = await runAiCompletion({
      system,
      prompt: parsed.data.message,
      temperature: 0.35,
      maxTokens: 420,
    });

    const sessionId = parsed.data.sessionId || `sess-${Date.now()}`;
    const channel = parsed.data.channel ?? 'web';
    const admin = getControlPlaneAdmin();
    await admin.from('ai_conversations').insert([
      {
        tenant_id: card.tenant.id,
        session_id: sessionId,
        channel,
        role: 'user',
        message: parsed.data.message,
        provider: result.provider,
        model: result.model,
      },
      {
        tenant_id: card.tenant.id,
        session_id: sessionId,
        channel,
        role: 'assistant',
        message: result.text,
        provider: result.provider,
        model: result.model,
      },
    ]);

    return NextResponse.json({
      ok: true,
      reply: result.text,
      provider: result.provider,
      model: result.model,
      sessionId,
    });
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } }
      );
    }
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json(
        { ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv },
        { status: 503 }
      );
    }
    const msg = err instanceof Error ? err.message : 'AI request failed.';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
