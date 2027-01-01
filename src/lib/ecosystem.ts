import { siteUrl } from '@/lib/site-url';

/** The page to share with customers who want a card. They sign in or create an account there first. */
export function getRequestFormUrl(): string {
  return new URL('/request', siteUrl()).href;
}
