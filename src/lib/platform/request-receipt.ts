import { after } from 'next/server';
import { createOptionalClient } from '@/lib/supabase/server';

// The confirmation a customer gets after asking for a card goes out through the site's sign-in sender, like the
// password-reset emails, so it needs no setup of its own.
//
// Supabase only sends its own kinds of email. This site never asks people to re-authenticate, and that email can only
// be requested by the signed-in person and only goes to their own address, so its text is the confirmation:
// supabase/templates/card-request-received.html, put in place as docs/PLATFORM_SETUP.md describes.

const WAIT_MS = 8_000;

async function send(): Promise<boolean> {
  try {
    const supabase = await createOptionalClient();
    if (!supabase) return false;
    const { error } = await supabase.auth.reauthenticate();
    if (error) console.error('[velox] a request confirmation was not sent:', { status: error.status, code: error.code });
    return !error;
  } catch (error) {
    console.error('[velox] a request confirmation was not sent:', error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * Tells the signed-in customer by email that their card request arrived. False when it did not go out, or when it is
 * too slow to know, so the page never promises an email that is not coming. Never fails the request itself.
 */
export async function emailRequestReceipt(): Promise<boolean> {
  const sending = send();
  after(sending);
  let timer: NodeJS.Timeout | undefined;
  const tooSlow = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), WAIT_MS);
  });
  return Promise.race([sending, tooSlow]).finally(() => clearTimeout(timer));
}
