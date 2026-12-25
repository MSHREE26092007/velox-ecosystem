import { NextResponse, type NextRequest } from 'next/server';
import { getCardCode } from '@/lib/platform/card-codes';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

// Tapping a card only reads its current assignment.
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = normalizeCardCode(raw);
  const go = (path: string) => {
    const response = NextResponse.redirect(new URL(path, request.url), 307);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  };

  if (!code || !getControlPlaneEnv()) return go('/activate');

  let card;
  try {
    card = await getCardCode(code);
  } catch (error) {
    console.error('[velox] card tap lookup failed:', error instanceof Error ? error.message : error);
    return go(`/activate?code=${code}`);
  }

  if (card?.member_slug && !card.disabled_at) return go(`/c/${card.member_slug}?src=nfc`);

  return go(`/activate?code=${code}`);
}
