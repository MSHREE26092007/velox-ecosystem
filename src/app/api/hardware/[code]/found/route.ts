import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  finderName: z.string().trim().min(1).max(100).default('Anonymous finder'),
  finderPhone: z.string().trim().max(40).optional(),
  message: z.string().trim().max(600).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCardCode(raw);
  if (!code) return NextResponse.json({ error: 'Invalid card code.' }, { status: 400 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Please fill in your details.' }, { status: 400 });

  const admin = getControlPlaneAdmin();
  const { data: card } = await admin
    .from('card_codes')
    .select('code, tenant_id, member_slug')
    .eq('code', code)
    .maybeSingle();

  if (!card) return NextResponse.json({ error: 'Card not found.' }, { status: 404 });

  const hasCoords = typeof parsed.data.latitude === 'number' && typeof parsed.data.longitude === 'number';

  const { error: repErr } = await admin.from('lost_card_reports').insert({
    card_code: code,
    tenant_id: card.tenant_id,
    finder_name: parsed.data.finderName,
    finder_phone: parsed.data.finderPhone || null,
    message: parsed.data.message || null,
    latitude: hasCoords ? parsed.data.latitude : null,
    longitude: hasCoords ? parsed.data.longitude : null,
  });
  if (repErr) return NextResponse.json({ error: repErr.message }, { status: 500 });

  if (card.tenant_id) {
    if (hasCoords) {
      await admin
        .from('card_hardware_profiles')
        .upsert(
          {
            tenant_id: card.tenant_id,
            card_code: code,
            is_lost: true,
            lost_last_lat: parsed.data.latitude,
            lost_last_lng: parsed.data.longitude,
            lost_last_seen_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'tenant_id' },
        );
    }

    const { data: tenant } = await admin.from('tenants').select('owner_user_id').eq('id', card.tenant_id).maybeSingle();
    if (tenant?.owner_user_id) {
      try {
        await admin.from('in_app_notifications').insert({
          user_id: tenant.owner_user_id,
          type: 'lost_card_found',
          title: `Lost card ${code} reported found!`,
          body: `${parsed.data.finderName}${parsed.data.finderPhone ? ` (${parsed.data.finderPhone})` : ''}${hasCoords ? ' shared a GPS location' : ''}.`,
          link_url: '/dashboard?tab=vault',
        });
      } catch {
        // Keep report success even if notification table has differing schema
      }
    }
  }

  return NextResponse.json({ ok: true, sharedGps: hasCoords });
}
