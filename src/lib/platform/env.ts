// Server-side configuration for the Velox platform.
// Everything under src/lib/platform runs on the server only: it reads secrets.
if (typeof window !== 'undefined') {
  throw new Error('src/lib/platform is server-only and must not be imported by client components.');
}

export interface ControlPlaneEnv {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export interface ProvisioningEnv {
  accessToken: string;
  orgSlug: string;
  region: string;
  managementApiUrl: string;
  projectUrlTemplate: string;
}

export const DEFAULT_TENANT_REGION = 'ap-south-1';
const DEFAULT_MANAGEMENT_API_URL = 'https://api.supabase.com';
const DEFAULT_PROJECT_URL_TEMPLATE = 'https://{ref}.supabase.co';

function read(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getControlPlaneEnv(): ControlPlaneEnv | null {
  const url = read('NEXT_PUBLIC_SUPABASE_URL');
  const anonKey = read('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  const serviceRoleKey = read('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRoleKey) return null;
  return { url, anonKey, serviceRoleKey };
}

/** Everything needed to create member databases except the access token (null without an organization). */
export function getProvisioningBase(): Omit<ProvisioningEnv, 'accessToken'> | null {
  const orgSlug = read('SUPABASE_ORG_SLUG');
  if (!orgSlug) return null;
  return {
    orgSlug,
    region: read('TENANT_DEFAULT_REGION') ?? DEFAULT_TENANT_REGION,
    managementApiUrl: (read('SUPABASE_MANAGEMENT_API_URL') ?? DEFAULT_MANAGEMENT_API_URL).replace(/\/+$/, ''),
    projectUrlTemplate: read('SUPABASE_PROJECT_URL_TEMPLATE') ?? DEFAULT_PROJECT_URL_TEMPLATE,
  };
}

/**
 * Provisioning settings from the hosting settings alone. The token can also be saved from the
 * site's /setup page: use loadProvisioningEnv() in src/lib/platform/platform-settings.ts, which checks both.
 */
export function getProvisioningEnv(): ProvisioningEnv | null {
  const accessToken = read('SUPABASE_ACCESS_TOKEN');
  const base = getProvisioningBase();
  if (!accessToken || !base) return null;
  return { ...base, accessToken };
}

/**
 * Where new members' data goes: 'shared' (default) keeps it in the central project, kept apart by
 * tenant_id; 'dedicated' creates a Supabase project per member (needs the Management API settings);
 * 'customer' waits for the owner to connect a Supabase project in the member's own account.
 */
export function getTenantDatabaseMode(): 'shared' | 'dedicated' | 'customer' {
  const mode = read('TENANT_DATABASE_MODE')?.toLowerCase();
  return mode === 'dedicated' || mode === 'customer' ? mode : 'shared';
}

/** Names of the settings that are still missing, for setup screens. Never returns values. */
export function missingPlatformSettings(): string[] {
  const required = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  // Only a project per member needs the Management API and the key that encrypts each project's key.
  if (getTenantDatabaseMode() === 'dedicated') {
    required.push('SUPABASE_ACCESS_TOKEN', 'SUPABASE_ORG_SLUG', 'TENANT_SECRETS_KEY');
  }
  // Members' own databases are connected by hand; only their keys need encrypting.
  if (getTenantDatabaseMode() === 'customer') required.push('TENANT_SECRETS_KEY');
  return required.filter((name) => !read(name));
}

export function isControlPlaneConfigured(): boolean {
  return getControlPlaneEnv() !== null;
}

/** The 32-byte key that encrypts each customer's database secret key at rest. */
export function getTenantSecretsKey(): Buffer {
  const raw = read('TENANT_SECRETS_KEY');
  if (!raw) {
    throw new Error('TENANT_SECRETS_KEY is not set. Generate one with: openssl rand -base64 32');
  }
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) {
    throw new Error('TENANT_SECRETS_KEY must be 32 bytes, base64-encoded (openssl rand -base64 32).');
  }
  return key;
}

export function tenantProjectUrl(projectRef: string): string {
  const template = read('SUPABASE_PROJECT_URL_TEMPLATE') ?? DEFAULT_PROJECT_URL_TEMPLATE;
  return template.replace('{ref}', projectRef).replace(/\/+$/, '');
}
