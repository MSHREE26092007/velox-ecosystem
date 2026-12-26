import { NextResponse } from 'next/server';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { buildGoogleWalletSaveUrl } from '@/lib/integrations/wallets';
import { loadPublicCard } from '@/lib/platform/cards';
import { buildVeloxCardUrl } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const card = await loadPublicCard(slug);
    if (card.status !== 'ok') {
      return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });
    }
    const saveUrl = buildGoogleWalletSaveUrl({
      slug: card.tenant.slug,
      fullName: card.profile.full_name,
      businessName: card.profile.business_name,
      role: card.profile.job_title,
      phone: card.profile.phone,
      email: card.profile.email,
      cardUrl: buildVeloxCardUrl(card.tenant.slug),
    });
    const url = new URL(req.url);
    if (url.searchParams.get('redirect') === '1') {
      return NextResponse.redirect(saveUrl);
    }
    return NextResponse.json({ ok: true, saveUrl });
  } catch (err) {
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json(
        { ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Wallet error.' }, { status: 500 });
  }
}
