import { NextResponse, type NextRequest } from 'next/server';
import { isRequestedSlugTaken } from '@/lib/platform/card-requests';
import { ntag213SlugSchema } from '@/lib/validators/velox';

export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const rawSlug = request.nextUrl.searchParams.get('slug') ?? '';
  const parsed = ntag213SlugSchema.safeParse(rawSlug);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid card address.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }
  try {
    const taken = await isRequestedSlugTaken(parsed.data);
    return NextResponse.json(
      { ok: true, slug: parsed.data, available: !taken },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (error) {
    console.error('[velox] public check-slug failed:', error);
    return NextResponse.json(
      { ok: false, error: 'Could not check card address availability.' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
