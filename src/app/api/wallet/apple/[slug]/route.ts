import { NextResponse } from 'next/server';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';
import { buildApplePassManifestPayload } from '@/lib/integrations/wallets';
import { loadPublicCard } from '@/lib/platform/cards';
import { buildVeloxCardUrl } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const card = await loadPublicCard(slug);
    if (card.status !== 'ok') {
      return NextResponse.json({ ok: false, error: 'Card not found.' }, { status: 404 });
    }
    const passJson = buildApplePassManifestPayload({
      slug: card.tenant.slug,
      fullName: card.profile.full_name,
      businessName: card.profile.business_name,
      role: card.profile.job_title,
      phone: card.profile.phone,
      email: card.profile.email,
      cardUrl: buildVeloxCardUrl(card.tenant.slug),
    });
    // Full PKCS#7 detached .pkpass signing requires Apple WWDR intermediate cert + CMS signer.
    return NextResponse.json(
      {
        ok: true,
        status: 'manifest_ready',
        note: 'Pass manifest validated. Provide APPLE_WWDR_CERT_PEM and run pkpass signing worker to stream application/vnd.apple.pkpass binary.',
        passJson,
      },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof IntegrationNotConfiguredError) {
      return NextResponse.json(
        { ok: false, notConfigured: true, error: err.message, missingEnv: err.missingEnv },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : 'Apple Wallet error.' }, { status: 500 });
  }
}
