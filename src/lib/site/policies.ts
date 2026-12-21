// A policy page's link appears in footers, the shop, sign-up/sign-in and the
// sitemap only while it is marked published here.

export type PolicyPage = 'privacy' | 'terms' | 'refunds' | 'shipping' | 'contact';

const PUBLISHED: Record<PolicyPage, boolean> = {
  privacy: true,
  terms: true,
  refunds: true,
  shipping: true,
  contact: true,
};

export const POLICY_LINKS: Array<{ page: PolicyPage; href: string; label: string }> = [
  { page: 'privacy', href: '/privacy', label: 'Privacy Policy' },
  { page: 'terms', href: '/terms', label: 'Terms' },
  { page: 'refunds', href: '/refunds', label: 'Refunds & cancellations' },
  { page: 'shipping', href: '/shipping', label: 'Shipping' },
  { page: 'contact', href: '/contact', label: 'Contact us' },
];

/** Local previews of the drafts set VELOX_PREVIEW_DRAFT_POLICIES=1 (never in production). */
function previewingDrafts(): boolean {
  return process.env.VELOX_PREVIEW_DRAFT_POLICIES === '1' && process.env.VERCEL !== '1';
}

export function isPolicyPublished(page: PolicyPage): boolean {
  return PUBLISHED[page] || previewingDrafts();
}

export function publishedPolicyLinks() {
  return POLICY_LINKS.filter((link) => isPolicyPublished(link.page));
}
