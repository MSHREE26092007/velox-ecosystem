import { NextResponse, type NextRequest } from 'next/server';
import { createPublicCardRequest } from '@/lib/platform/card-requests';

export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    const rawText = await request.text();
    if (rawText.length > 32_768) {
      return NextResponse.json(
        { ok: false, error: 'Submission is too large. Keep links under 20 buttons.' },
        { status: 413, headers: CORS_HEADERS }
      );
    }
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body.' },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || request.headers.get('x-real-ip') || 'unknown';
  const sourceHeader = request.headers.get('x-velox-portal')?.trim() || 'request-portal';

  const result = await createPublicCardRequest(body, { ip, source: sourceHeader });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status, headers: CORS_HEADERS });
  }
  return NextResponse.json(result, { status: 201, headers: CORS_HEADERS });
}
