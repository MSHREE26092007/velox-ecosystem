import { NextResponse } from 'next/server';
import { z } from 'zod';
import { IntegrationNotConfiguredError, runAiCompletion } from '@/lib/integrations/ai';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyVisitorContact } from '@/lib/platform/experience';
import { enforceRateLimit, RateLimitError } from '@/lib/platform/rate-limit';
import { recordConsent } from '@/lib/platform/saas';
import { getTenantDb } from '@/lib/platform/tenant-db';

export const dynamic = 'force-dynamic';

const schema = z.object({
  slug: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  email: z.string().trim().email().optional().or(z.literal('')),
  company: z.string().trim().max(120).optional(),
  goal: z.string().trim().min(2).max(120),
  budget: z.string().trim().max(80).optional(),
  timeline: z.string().trim().max(80).optional(),
  details: z.string().trim().min(5).max(1200),
});

export async function POST(req: Request) {
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Please complete all required requirement fields.' }, { status: 400 });
    }
    await enforceRateLimit('req-collect', 10, 60_000);

    const card = await loadPublicCard(parsed.data.slug);
    if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

    let aiSummary: string | null = null;
    try {
      const ai = await runAiCompletion({
        system: 'Summarize this buyer requirement in 2 crisp sentences: goal, budget/timeline, and recommended next step.',
        prompt: JSON.stringify(parsed.data),
        maxTokens: 160,
      });
      aiSummary = ai.text;
    } catch (err) {
      if (!(err instanceof IntegrationNotConfiguredError)) {
        console.error('[velox] requirement AI summary skipped:', err);
      }
    }

    const notes = [
      `[Requirement Intake] Goal: ${parsed.data.goal}`,
      parsed.data.budget ? `Budget: ${parsed.data.budget}` : '',
      parsed.data.timeline ? `Timeline: ${parsed.data.timeline}` : '',
      `Details: ${parsed.data.details}`,
      aiSummary ? `AI Summary: ${aiSummary}` : '',
    ]
      .filter(Boolean)
      .join(' | ')
      .slice(0, 1000);

    const { data: conn, error } = await getTenantDb(card.tenant)
      .from('connections')
      .insert({
        vendor_id: card.tenant.owner_user_id,
        customer_name: parsed.data.name,
        customer_phone: parsed.data.phone,
        customer_email: parsed.data.email || null,
        company_name: parsed.data.company || null,
        notes,
      })
      .select('id')
      .single();
    if (error) return NextResponse.json({ ok: false, error: 'Could not save your requirement.' }, { status: 500 });

    const admin = getControlPlaneAdmin();
    if (conn?.id) {
      await admin.from('relationship_memories').insert({
        tenant_id: card.tenant.id,
        connection_id: conn.id,
        category: 'fact',
        memory_text: `${parsed.data.goal}${parsed.data.budget ? ` (Budget: ${parsed.data.budget})` : ''}`.slice(0, 500),
        source: aiSummary ? 'ai' : 'manual',
      });
    }
    await notifyVisitorContact(card.tenant, {
      kind: 'requirement',
      name: parsed.data.name,
      detail: [parsed.data.goal, parsed.data.budget].filter(Boolean).join(' · '),
    });
    await recordConsent({
      tenantId: card.tenant.id,
      subjectEmail: parsed.data.email || null,
      subjectPhone: parsed.data.phone,
      purpose: 'requirement_intake',
      granted: true,
    }).catch(() => undefined);

    return NextResponse.json({ ok: true, aiEnhanced: Boolean(aiSummary), summary: aiSummary });
  } catch (err) {
    if (err instanceof RateLimitError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 429, headers: { 'Retry-After': String(err.retryAfterSeconds) } }
      );
    }
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Submission error.' }, { status: 500 });
  }
}
