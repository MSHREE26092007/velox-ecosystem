/**
 * The site's public origin, for metadata, robots and sitemap links:
 * NEXT_PUBLIC_SITE_URL, else Vercel's production domain, else localhost.
 */
export function siteUrl(): URL {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const candidates = [process.env.NEXT_PUBLIC_SITE_URL?.trim(), vercelDomain ? `https://${vercelDomain}` : undefined];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return new URL(candidate);
    } catch {
      // Not a valid URL: try the next source.
    }
  }
  return new URL('http://localhost:3000');
}
