import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { awardXp, notifyTenant } from '@/lib/platform/experience';
import { logAudit } from '@/lib/platform/saas';

export const dynamic = 'force-dynamic';

const schema = z.object({ acceptedByName: z.string().trim().min(2).max(120) });

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: 'Enter your name to accept.' }, { status: 400 });

  const admin = getControlPlaneAdmin();
  const { data: doc } = await admin
    .from('sales_documents')
    .select('id, tenant_id, doc_number, status')
    .eq('public_token', token)
    .maybeSingle();
  if (!doc) return NextResponse.json({ ok: false, error: 'Quotation not found.' }, { status: 404 });
  if (doc.status === 'accepted' || doc.status === 'paid') {
    return NextResponse.json({ ok: true, alreadyAccepted: true });
  }

  await admin
    .from('sales_documents')
    .update({ status: 'accepted', accepted_at: new Date().toISOString(), accepted_by_name: parsed.data.acceptedByName })
    .eq('id', doc.id);

  await awardXp(doc.tenant_id as string, 50, `Quote ${doc.doc_number} accepted online`);
  await notifyTenant({
    tenantId: doc.tenant_id as string,
    kind: 'quote_accepted',
    title: `${doc.doc_number} accepted by ${parsed.data.acceptedByName}`,
    href: '/dashboard?tab=quotes',
  });
  await logAudit({ actorLabel: parsed.data.acceptedByName, action: 'quote.accepted_online', targetType: 'sales_document', targetId: doc.id as string });
  return NextResponse.json({ ok: true, docNumber: doc.doc_number });
}
