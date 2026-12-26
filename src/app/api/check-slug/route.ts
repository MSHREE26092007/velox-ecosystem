import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const API_BASE = (process.env.VELOX_API_BASE_URL || 'https://velox-connect.vercel.app').replace(/\/+$/, '');

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get('slug') ?? '';
  try {
    const res = await fetch(
      `${API_BASE}/api/public/card-request/check-slug?slug=${encodeURIComponent(slug)}`,
      { cache: 'no-store' }
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Unable to check card address availability right now.' },
      { status: 502 }
    );
  }
}
