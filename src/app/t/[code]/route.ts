import { NextResponse, type NextRequest } from 'next/server';
import { getCardCode, PENDING_CARD_COOKIE } from '@/lib/platform/card-codes';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { normalizeCardCode } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

// A tap on a pre-written card. A linked card opens its member's card page; a new
// card goes to /activate, remembering the code so it can be linked after sign-in.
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

  const response = go(`/activate?code=${code}`);
  if (card && !card.tenant_id && !card.disabled_at) {
    response.cookies.set(PENDING_CARD_COOKIE, code, {
      httpOnly: true,
      sameSite: 'lax',
      secure: new URL(request.url).protocol === 'https:',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
  }
  return response;
}
