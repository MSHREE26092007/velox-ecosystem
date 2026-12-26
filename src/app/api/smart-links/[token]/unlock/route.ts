import { NextResponse, type NextRequest } from 'next/server';
import { loadPublicCard, toPublicProfile } from '@/lib/platform/cards';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getSmartLinkByToken, recordSmartLinkView, verifyPasscode } from '@/lib/platform/saas';
import { applyPrivacyFlags, evaluateSmartLinkAccess } from '@/lib/security/smart-links';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const link = await getSmartLinkByToken(token);
  if (!link) return NextResponse.json({ ok: false, error: 'Link not found.' }, { status: 404 });

  const state = evaluateSmartLinkAccess({
    revokedAt: link.revoked_at,
    expiresAt: link.expires_at,
    maxViews: link.max_views,
    viewCount: link.view_count,
  });
  if (state !== 'active') {
    return NextResponse.json({ ok: false, error: `This link is ${state.replace('_', ' ')}.` }, { status: 410 });
  }

  let passcode = '';
  try {
    const body = (await request.json()) as { passcode?: unknown };
    passcode = typeof body.passcode === 'string' ? body.passcode : '';
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }
  if (!verifyPasscode(passcode, link.passcode_hash)) {
    return NextResponse.json({ ok: false, error: 'Incorrect passcode.' }, { status: 403 });
  }

  const { data: tenant } = await getControlPlaneAdmin()
    .from('tenants')
    .select('slug')
    .eq('id', link.tenant_id)
    .maybeSingle();
  if (!tenant?.slug) return NextResponse.json({ ok: false, error: 'Card unavailable.' }, { status: 404 });

  const card = await loadPublicCard(tenant.slug as string);
  if (card.status !== 'ok') return NextResponse.json({ ok: false, error: 'Card unavailable.' }, { status: 404 });

  await recordSmartLinkView(link);
  const redacted = applyPrivacyFlags(toPublicProfile(card.profile), link.privacy_flags);
  return NextResponse.json({ ok: true, profile: redacted });
}
