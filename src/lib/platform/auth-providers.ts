import { getControlPlaneEnv } from '@/lib/platform/env';

export interface SignInProviders {
  google: boolean;
}

/**
 * Which extra sign-in providers are switched on in the central Supabase project.
 * Read from Supabase Auth's public settings and cached for 5 minutes, so turning
 * Google on in the Supabase dashboard shows the button without a redeploy.
 */
export async function enabledSignInProviders(): Promise<SignInProviders> {
  const env = getControlPlaneEnv();
  if (!env) return { google: false };
  try {
    const response = await fetch(`${env.url.replace(/\/+$/, '')}/auth/v1/settings`, {
      headers: { apikey: env.anonKey },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      console.warn(`[velox] could not read Supabase sign-in settings: HTTP ${response.status}`);
      return { google: false };
    }
    const settings = (await response.json()) as { external?: Record<string, unknown> };
    return { google: settings.external?.google === true };
  } catch (error) {
    console.warn('[velox] could not read Supabase sign-in settings:', error);
    return { google: false };
  }
}
