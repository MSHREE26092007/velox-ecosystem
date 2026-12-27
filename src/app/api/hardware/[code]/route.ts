import { NextResponse, type NextRequest } from 'next/server';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

// Public non-sensitive firmware config for compatible BLE/LED/E-ink NFC cards.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCardCode(raw);
  if (!code) return NextResponse.json({ error: 'Invalid card code.' }, { status: 400 });

  const admin = getControlPlaneAdmin();
  const { data: card } = await admin
    .from('card_codes')
    .select('code, tenant_id, disabled_at')
    .eq('code', code)
    .maybeSingle();

  if (!card || !card.tenant_id) {
    return NextResponse.json({ error: 'Card not assigned.' }, { status: 404 });
  }

  const [{ data: hw }, { data: tenant }] = await Promise.all([
    admin
      .from('card_hardware_profiles')
      .select('single_tap_url, double_tap_url, long_press_url, led_pattern, led_color, eink_model, is_lost, updated_at')
      .eq('tenant_id', card.tenant_id)
      .maybeSingle(),
    admin.from('tenants').select('slug').eq('id', card.tenant_id).maybeSingle(),
  ]);

  const memberSlug = tenant?.slug ? String(tenant.slug) : null;
  const origin = process.env.NEXT_PUBLIC_SITE_URL || 'https://velox-connect.vercel.app';
  const defaultTap = `${origin}/t/${code}`;

  return NextResponse.json(
    {
      cardCode: code,
      isActive: !card.disabled_at,
      isLost: Boolean(hw?.is_lost),
      ledPattern: hw?.led_pattern ?? 'emerald_pulse',
      ledColor: hw?.led_color ?? '#10b981',
      einkModel: hw?.eink_model ?? '296x128_bwr',
      buttons: {
        singleTapUrl: hw?.is_lost ? `${origin}/lost/${code}` : hw?.single_tap_url || defaultTap,
        doubleTapUrl: hw?.is_lost ? `${origin}/lost/${code}` : hw?.double_tap_url || (memberSlug ? `${origin}/c/${memberSlug}?pay=1` : defaultTap),
        longPressUrl: hw?.is_lost ? `${origin}/lost/${code}` : hw?.long_press_url || (memberSlug ? `${origin}/passport/${memberSlug}` : defaultTap),
      },
      updatedAt: hw?.updated_at ?? null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
