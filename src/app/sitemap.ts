import type { MetadataRoute } from 'next';
import { publishedPolicyLinks } from '@/lib/site/policies';
import { siteUrl } from '@/lib/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: new URL('/', base).toString(), changeFrequency: 'weekly', priority: 1 },
    { url: new URL('/directory', base).toString(), changeFrequency: 'daily', priority: 0.8 },
    { url: new URL('/shop', base).toString(), changeFrequency: 'weekly', priority: 0.7 },
    { url: new URL('/bulk-orders', base).toString(), changeFrequency: 'monthly', priority: 0.6 },
    { url: new URL('/signup', base).toString(), changeFrequency: 'monthly', priority: 0.5 },
    ...publishedPolicyLinks().map((link) => ({
      url: new URL(link.href, base).toString(),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ];
}
