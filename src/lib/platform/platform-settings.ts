import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { decryptSecret, encryptSecret } from '@/lib/platform/crypto';
import {
  getControlPlaneEnv,
  getProvisioningBase,
  getProvisioningEnv,
  missingPlatformSettings,
  type ProvisioningEnv,
} from '@/lib/platform/env';

// The Supabase access token can come from the hosting settings (SUPABASE_ACCESS_TOKEN) or be
// pasted once on the site's /setup page. A pasted token is checked against the Velox
// organization, encrypted with TENANT_SECRETS_KEY and kept in public.platform_settings.
// The hosting setting wins when both exist.

const TOKEN_CONTEXT = 'platform:supabase-access-token';
const CACHE_MS = 60_000;

// Only a found token is cached, so a token saved on another server instance is picked up
// on the next request instead of after a delay.
let cachedToken: { value: string; at: number } | null = null;

interface SettingsRow {
  management_token_ciphertext: string | null;
  management_token_set_at: string | null;
  management_token_set_by: string | null;
}

async function readSettingsRow(): Promise<SettingsRow | null> {
  const { data, error } = await getControlPlaneAdmin()
    .from('platform_settings')
    .select('management_token_ciphertext, management_token_set_at, management_token_set_by')
    .eq('id', true)
    .maybeSingle<SettingsRow>();
  if (error) {
    console.warn('[velox] could not read platform settings:', error.message);
    return null;
  }
  return data;
}

function decryptToken(ciphertext: string): string | null {
  try {
    return decryptSecret(ciphertext, TOKEN_CONTEXT);
  } catch (error) {
    console.error(
      '[velox] the saved Supabase access token could not be decrypted (was TENANT_SECRETS_KEY changed?):',
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

/** The access token saved from the /setup page, or null. Never sent to a browser. */
export async function getStoredManagementToken(): Promise<string | null> {
  if (cachedToken && Date.now() - cachedToken.at < CACHE_MS) return cachedToken.value;
  const row = await readSettingsRow();
  const token = row?.management_token_ciphertext ? decryptToken(row.management_token_ciphertext) : null;
  cachedToken = token ? { value: token, at: Date.now() } : null;
  return token;
}

export async function saveManagementToken(token: string, setBy: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await getControlPlaneAdmin()
    .from('platform_settings')
    .upsert(
      {
        id: true,
        management_token_ciphertext: encryptSecret(token, TOKEN_CONTEXT),
        management_token_set_at: now,
        management_token_set_by: setBy,
        updated_at: now,
      },
      { onConflict: 'id' }
    );
  if (error) throw new Error(`Could not save the Supabase access token: ${error.message}`);
  cachedToken = { value: token, at: Date.now() };
}

/** Everything needed to create member databases, with the token from the hosting settings or the site. */
export async function loadProvisioningEnv(): Promise<ProvisioningEnv | null> {
  const fromHosting = getProvisioningEnv();
  if (fromHosting) return fromHosting;
  const base = getProvisioningBase();
  if (!base || !getControlPlaneEnv()) return null;
  const accessToken = await getStoredManagementToken();
  return accessToken ? { ...base, accessToken } : null;
}

export type SupabaseConnection =
  | { source: 'hosting' }
  | { source: 'site'; setAt: string | null; setBy: string | null }
  | { source: 'none'; unreadable: boolean };

/** Where the access token comes from, for the setup page. Never returns the token. */
export async function getSupabaseConnection(): Promise<SupabaseConnection> {
  if (getProvisioningEnv()) return { source: 'hosting' };
  const row = await readSettingsRow();
  if (!row?.management_token_ciphertext) return { source: 'none', unreadable: false };
  if (!(await getStoredManagementToken())) return { source: 'none', unreadable: true };
  return { source: 'site', setAt: row.management_token_set_at, setBy: row.management_token_set_by };
}

/** Like missingPlatformSettings(), but counts an access token saved from the site as present. */
export async function missingPlatformSettingsNow(): Promise<string[]> {
  const missing = missingPlatformSettings();
  if (!missing.includes('SUPABASE_ACCESS_TOKEN') || !getControlPlaneEnv()) return missing;
  return (await getStoredManagementToken()) ? missing.filter((name) => name !== 'SUPABASE_ACCESS_TOKEN') : missing;
}
