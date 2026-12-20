import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createOptionalClient } from '@/lib/supabase/server';

// Landing point for links in Supabase Auth emails (sign-up confirmation, password reset).
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const rawNext = url.searchParams.get('next') ?? '/dashboard';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/\\') ? rawNext : '/dashboard';
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;

  const supabase = await createOptionalClient();
  if (supabase) {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, url.origin));
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) return NextResponse.redirect(new URL(next, url.origin));
    }
  }

  // The email is confirmed by Supabase before it redirects here, so a failed exchange
  // (for example, the link was opened in another browser) only means "sign in again".
  const notice = next === '/reset-password' ? 'link-expired' : 'confirmed';
  return NextResponse.redirect(new URL(`/login?notice=${notice}&next=${encodeURIComponent(next)}`, url.origin));
}
