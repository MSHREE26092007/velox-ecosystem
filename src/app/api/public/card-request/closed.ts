import { NextResponse } from 'next/server';
import { getRequestFormUrl } from '@/lib/ecosystem';

// A card can only be requested from an account, on /request. The separate form site used to send requests here
// without one, so it gets an answer that says where to go instead.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Velox-Portal',
};

export function accountNeeded(): NextResponse {
  return NextResponse.json(
    { ok: false, error: `Please create a free Velox Connect account or sign in to request a card: ${getRequestFormUrl()}` },
    { status: 401, headers: CORS_HEADERS }
  );
}

export function preflight(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
