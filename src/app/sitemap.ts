import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: new URL('/', base).toString(), changeFrequency: 'weekly', priority: 1 },
    { url: new URL('/directory', base).toString(), changeFrequency: 'daily', priority: 0.8 },
    { url: new URL('/signup', base).toString(), changeFrequency: 'monthly', priority: 0.5 },
  ];
}
