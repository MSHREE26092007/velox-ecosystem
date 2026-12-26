import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const API_BASE = (process.env.VELOX_API_BASE_URL || 'https://velox-connect.vercel.app').replace(/\/+$/, '');

export async function POST(request: NextRequest) {
  let rawText: string;
  try {
    rawText = await request.text();
    if (rawText.length > 32_768) {
      return NextResponse.json({ ok: false, error: 'Submission is too large.' }, { status: 413 });
    }
  } catch {
    return NextResponse.json({ ok: false, error: 'Could not read request body.' }, { status: 400 });
  }

  const forwardedFor = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || '';

  try {
    const res = await fetch(`${API_BASE}/api/public/card-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-velox-portal': 'customer-portal',
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
      body: rawText,
      cache: 'no-store',
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Could not reach the Velox Connect server. Please try again in a moment.' },
      { status: 502 }
    );
  }
}
