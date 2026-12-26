import { NextResponse } from 'next/server';
import { z } from 'zod';
import { IntegrationNotConfiguredError, runAiCompletion } from '@/lib/integrations/ai';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getMyTenant, getSessionUser } from '@/lib/platform/session';
import { getTenantDb } from '@/lib/platform/tenant-db';
import { loadProducts, loadProfile } from '@/lib/platform/workspace';

export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  mode: z.enum(['proposal', 'negotiation', 'translate', 'opportunity', 'ocr']),
  input: z.string().trim().min(1).max(4000).optional(),
  targetLanguage: z.string().trim().max(40).optional(),
  imageBase64: z.string().max(4_000_000).optional(),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
    const tenant = await getMyTenant();
    if (!tenant || tenant.provisioning_state !== 'active') {
      return NextResponse.json({ ok: false, error: 'Active workspace required.' }, { status: 403 });
    }

    const parsed = requestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: 'Invalid AI assistant payload.' }, { status: 400 });
    }

    const db = getTenantDb(tenant);
    const [profile, products] = await Promise.all([
      loadProfile(db, tenant.owner_user_id).catch(() => null),
      loadProducts(db, tenant.owner_user_id).catch(() => []),
    ]);

    const { mode, input = '', targetLanguage = 'Hindi', imageBase64, imageMimeType } = parsed.data;
    const biz = profile?.business_name || tenant.business_name || tenant.full_name;
    const catalogSummary = products
      .slice(0, 15)
      .map((p) => `${p.name} (INR ${p.price}${p.unit ? `/${p.unit}` : ''})`)
      .join('; ');

    let system = `You are Velox Connect's business AI assistant for ${biz}.`;
    let prompt = input;
    let jsonMode = false;
    let inlineImage: { mimeType: string; base64Data: string } | undefined;

    if (mode === 'proposal') {
      system += ' Draft a crisp Indian B2B sales proposal with executive summary, recommended scope/line items from the real catalog if applicable, estimated pricing in INR, timeline, and next step.';
      prompt = `Business catalog: ${catalogSummary || 'Custom services'}\nClient requirement:\n${input}`;
    } else if (mode === 'negotiation') {
      system += ' You are a pragmatic B2B negotiation coach. Provide: (1) likely buyer objection, (2) value-first counter-offer without eroding margin, (3) walk-away / discount guardrail, and (4) a short WhatsApp reply ready to send.';
      prompt = `Business catalog: ${catalogSummary || 'Custom services'}\nNegotiation context:\n${input}`;
    } else if (mode === 'translate') {
      system += ` Translate faithfully into natural, professional ${targetLanguage} suitable for Indian business communication. Output only the translation.`;
      prompt = input;
    } else if (mode === 'opportunity') {
      system += ' Analyze the lead/conversation note and identify: urgency (low/medium/high), likely budget signals, recommended next action within 24 hours, and suggested upsell/cross-sell items.';
      prompt = `Business catalog: ${catalogSummary || 'Custom services'}\nLead note:\n${input}`;
    } else if (mode === 'ocr') {
      if (!imageBase64 || !imageMimeType) {
        return NextResponse.json({ ok: false, error: 'Upload a business card image (JPG/PNG/WebP).' }, { status: 400 });
      }
      jsonMode = true;
      system = 'Extract structured business card contact fields as strict JSON with keys: full_name, company, role, phone, email, website, address. Use null for missing fields.';
      prompt = 'Read this business card image and return only the JSON object.';
      inlineImage = { mimeType: imageMimeType, base64Data: imageBase64.replace(/^data:[^;]+;base64,/, '') };
    }

    const res = await runAiCompletion({ system, prompt, jsonMode, inlineImage, maxTokens: 900 });
    await getControlPlaneAdmin().from('ai_conversations').insert({
      tenant_id: tenant.id,
      session_id: `wb-${mode}`,
      channel: 'assistant',
      role: 'assistant',
      message: res.text.slice(0, 4000),
      provider: res.provider,
      model: res.model,
    });

    return NextResponse.json({ ok: true, mode, output: res.text, provider: res.provider, model: res.model });
  } catch (err) {
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json(
        { ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'AI assistant error.' },
      { status: 500 }
    );
  }
}
