import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadPublicCard } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { notifyTenant } from '@/lib/platform/experience';

export const dynamic = 'force-dynamic';

const schema = z.object({
  slug: z.string().trim().min(1).max(80),
  productName: z.string().trim().min(2).max(120),
  visitorName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional(),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.email && !parsed.data.phone)) {
    return NextResponse.json({ ok: false, error: 'Provide your name and email or phone.' }, { status: 400 });
  }
  const card = await loadPublicCard(parsed.data.slug);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });

  await getControlPlaneAdmin().from('product_waitlist').insert({
    tenant_id: card.tenant.id,
    product_name: parsed.data.productName,
    visitor_name: parsed.data.visitorName,
    email: parsed.data.email || null,
    phone: parsed.data.phone || null,
  });
  await notifyTenant({
    tenantId: card.tenant.id,
    kind: 'waitlist',
    title: `Waitlist signup: ${parsed.data.productName}`,
    body: parsed.data.visitorName,
    href: '/dashboard?tab=ops',
  });
  return NextResponse.json({ ok: true });
}
