import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError } from '@/lib/platform/session';
import { VELOX_SITE_ORIGIN } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

const reqSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  documentId: z.string().uuid(),
  requesterName: z.string().trim().min(2, 'Enter your name.').max(120),
  requesterPhone: z.string().trim().max(30).optional().or(z.literal('')),
  requesterEmail: z.string().trim().email('Enter a valid email.').optional().or(z.literal('')),
  purpose: z.string().trim().min(2, 'Enter why you need to view this ID.').max(300),
});

export async function POST(req: Request) {
  try {
    await enforceRateLimit('id-vault-req', 10, 60_000);
  } catch (err) {
    if (err instanceof ActionError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 429 });
    }
    throw err;
  }

  const parsed = reqSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request.' },
      { status: 400 },
    );
  }

  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') {
    return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });
  }

  const admin = getControlPlaneAdmin();
  const { data: doc } = await admin
    .from('id_vault_documents')
    .select('id, tenant_id, doc_label, is_shareable')
    .eq('id', parsed.data.documentId)
    .eq('tenant_id', card.tenant.id)
    .maybeSingle();

  if (!doc || !doc.is_shareable) {
    return NextResponse.json({ ok: false, error: 'This document is not open for requests.' }, { status: 404 });
  }

  const token = randomBytes(16).toString('base64url');
  const { error } = await admin.from('id_access_requests').insert({
    token,
    tenant_id: card.tenant.id,
    document_id: doc.id,
    requester_name: parsed.data.requesterName,
    requester_phone: parsed.data.requesterPhone || null,
    requester_email: parsed.data.requesterEmail || null,
    purpose: parsed.data.purpose,
    status: 'pending',
    max_views: 3,
  });

  if (error) {
    console.error('[velox] id_access_requests insert failed:', error);
    return NextResponse.json({ ok: false, error: 'Could not submit access request.' }, { status: 500 });
  }

  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'id_request',
    title: `ID View Request: ${parsed.data.requesterName}`,
    body: `Wants to view ${String(doc.doc_label)} — "${parsed.data.purpose}"`,
    href: '/dashboard?tab=vault',
  });

  const origin = (process.env.NEXT_PUBLIC_APP_URL || VELOX_SITE_ORIGIN).replace(/\/$/, '');
  return NextResponse.json({
    ok: true,
    token,
    statusUrl: `${origin}/id-view/${token}`,
    docLabel: String(doc.doc_label),
  });
}
