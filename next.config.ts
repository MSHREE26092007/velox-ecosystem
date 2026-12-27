import type { NextConfig } from 'next';

// Routes that create or upgrade a customer's database read the SQL files in
// supabase/tenant-migrations at runtime, so they must ship with the server build.
const TENANT_MIGRATIONS = ['./supabase/tenant-migrations/*.sql'];

// Basic protections for every page. The card encoder uses Web NFC, which these do not restrict.
const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(self)' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  outputFileTracingIncludes: {
    '/onboarding': TENANT_MIGRATIONS,
    '/owner': TENANT_MIGRATIONS,
    '/owner/**': TENANT_MIGRATIONS,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
};

export default nextConfig;
