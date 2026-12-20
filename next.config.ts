import type { NextConfig } from 'next';

// Routes that create or upgrade a customer's database read the SQL files in
// supabase/tenant-migrations at runtime, so they must ship with the server build.
const TENANT_MIGRATIONS = ['./supabase/tenant-migrations/*.sql'];

const nextConfig: NextConfig = {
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
