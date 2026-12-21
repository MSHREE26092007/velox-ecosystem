import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';

// Public pages may be indexed; members' private areas are kept out of search engines.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/dashboard', '/owner', '/onboarding', '/pos', '/checkin', '/admin', '/auth', '/reset-password', '/setup'],
      },
    ],
    sitemap: new URL('/sitemap.xml', siteUrl()).toString(),
  };
}
