/** Shared ecosystem URLs for linking the Founder Admin Console with the separate Customer Request Portal. */
export const DEFAULT_CUSTOMER_PORTAL_URL = 'https://velox-card-request.vercel.app';

export function getCustomerPortalUrl(): string {
  const raw = process.env.NEXT_PUBLIC_CUSTOMER_PORTAL_URL?.trim();
  return (raw || DEFAULT_CUSTOMER_PORTAL_URL).replace(/\/+$/, '');
}
