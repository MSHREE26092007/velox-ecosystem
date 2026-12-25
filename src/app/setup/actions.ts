'use server';

import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getProvisioningBase, getProvisioningEnv } from '@/lib/platform/env';
import { saveManagementToken } from '@/lib/platform/platform-settings';
import { enforceRateLimit } from '@/lib/platform/rate-limit';
import { ActionError, actionPlatformAdmin } from '@/lib/platform/session';
import type { ActionResult } from '@/types/platform';

const tokenSchema = z
  .string()
  .trim()
  .min(1, 'Paste your Supabase access token.')
  .regex(
    /^sbp_[A-Za-z0-9_]{16,300}$/,
    'That doesn’t look like a Supabase access token. It starts with sbp_ and has no spaces. Copy it again and paste the whole token.'
  );

/**
 * Proves the token belongs to someone in the Velox Supabase organization: only its members can
 * list the organization's projects. That is also exactly what member setup needs the token for.
 */
async function verifyManagementToken(token: string): Promise<void> {
  const base = getProvisioningBase();
  if (!base) {
    throw new ActionError('SUPABASE_ORG_SLUG is missing from the hosting settings, so the token cannot be checked yet.');
  }
  let response: Response;
  try {
    response = await fetch(
      `${base.managementApiUrl}/v1/organizations/${encodeURIComponent(base.orgSlug)}/projects?limit=1`,
      {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(15_000),
      }
    );
  } catch {
    throw new ActionError('Could not reach Supabase to check the token. Please try again.');
  }
  if (response.ok) return;
  if (response.status === 401) {
    throw new ActionError('Supabase did not accept this token. Copy it again and paste the whole token.');
  }
  if (response.status === 403) {
    throw new ActionError(
      'This token is not allowed to manage your projects. Create a legacy token (full access) and paste that one.'
    );
  }
  if (response.status === 404) {
    throw new ActionError(
      'This token is from a Supabase account outside the Velox organization. Sign in to Supabase with the account that owns the Velox project, create the token there and paste it.'
    );
  }
  if (response.status === 429) {
    throw new ActionError('Supabase is busy right now. Wait a minute and try again.');
  }
  throw new ActionError(`Supabase could not check the token (error ${response.status}). Please try again.`);
}

/** Saves the access token that creates each member's private database. */
export async function connectSupabaseAction(input: { token: string }): Promise<ActionResult> {
  return runAction('connectSupabase', async () => {
    const user = await actionPlatformAdmin();
    await enforceRateLimit('setup-token', 10, 10 * 60_000);
    if (getProvisioningEnv()) {
      throw new ActionError('Supabase is already connected through the hosting settings (SUPABASE_ACCESS_TOKEN). Change it there.');
    }
    const raw = typeof input?.token === 'string' ? input.token.trim() : '';
    if (/^(sb_secret_|sb_publishable_|eyJ)/.test(raw)) {
      throw new ActionError(
        'That is a project API key, not an access token. Open your Supabase access tokens page (step 1), create a token there and paste it.'
      );
    }
    const token = tokenSchema.parse(raw);
    await verifyManagementToken(token);
    await saveManagementToken(token, user.email ? `setup page (${user.email})` : 'setup page');
    return undefined;
  });
}
