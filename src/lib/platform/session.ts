import { cache } from 'react';
import { notFound, redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createOptionalClient } from '@/lib/supabase/server';
import { getControlPlaneAdmin, getTenantForOwner, isPlatformAdmin, type TenantWithSecret } from '@/lib/platform/control-plane';
import { getControlPlaneEnv } from '@/lib/platform/env';

// Who is signed in, which workspace they own, and whether they are a platform admin.
// Accounts live in the central project; the user is always verified with Supabase Auth
// (getUser), never trusted from the cookie alone.

export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionError';
  }
}

export const getSessionUser = cache(async (): Promise<User | null> => {
  const supabase = await createOptionalClient();
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ?? null;
});

export const getMyTenant = cache(async (): Promise<TenantWithSecret | null> => {
  const user = await getSessionUser();
  if (!user || !getControlPlaneEnv()) return null;
  return getTenantForOwner(user.id);
});

export const getIsPlatformAdmin = cache(async (): Promise<boolean> => {
  const user = await getSessionUser();
  if (!user || !getControlPlaneEnv()) return false;
  return isPlatformAdmin(user.id);
});

// A missing admin badge must never grant access or take a member's own card offline.
// Owner routes and privileged actions still require the full check above.
export async function showAdminTools(): Promise<boolean> {
  return getIsPlatformAdmin().catch((error) => {
    console.error('[velox] admin tools unavailable:', error);
    return false;
  });
}

function loginPath(nextPath: string): string {
  return `/login?next=${encodeURIComponent(nextPath)}`;
}

/** Pages: send signed-out visitors to the login page. */
export async function requireUser(nextPath: string): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect(loginPath(nextPath));
  return user;
}

/** Pages: require a finished workspace, otherwise continue onboarding. */
export async function requireActiveTenant(nextPath: string): Promise<{ user: User; tenant: TenantWithSecret }> {
  const user = await requireUser(nextPath);
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') redirect('/onboarding');
  return { user, tenant };
}

/** Pages: platform admins only; everyone else gets a 404. */
export async function requirePlatformAdmin(nextPath: string): Promise<User> {
  const user = await requireUser(nextPath);
  if (!(await getIsPlatformAdmin())) notFound();
  return user;
}

/** Server actions: the signed-in user, or an error the form can show. */
export async function actionUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) throw new ActionError('Your session has ended. Please sign in again.');
  return user;
}

/** Server actions: the signed-in user's active workspace. */
export async function actionTenant(): Promise<{ user: User; tenant: TenantWithSecret }> {
  const user = await actionUser();
  const tenant = await getMyTenant();
  if (!tenant || tenant.provisioning_state !== 'active') {
    throw new ActionError('Your workspace is not ready yet.');
  }
  return { user, tenant };
}

export async function actionPlatformAdmin(): Promise<User> {
  const user = await actionUser();
  if (!(await getIsPlatformAdmin())) throw new ActionError('Only Velox platform admins can do this.');
  return user;
}

// A second support admin must not silently gain access to card production.
// Pin one admin by ID on multi-admin installations. With no pin, require exactly one admin.
export const getIsCardOwner = cache(async (): Promise<boolean> => {
  const user = await getSessionUser();
  if (!user || !(await getIsPlatformAdmin())) return false;
  const pinned = process.env.NFC_OWNER_USER_ID?.trim().toLowerCase();
  if (pinned) return user.id === pinned;
  const { data, error } = await getControlPlaneAdmin().from('platform_admins').select('user_id').limit(2);
  if (error) throw new Error('Could not verify card owner access.');
  return data?.length === 1 && data[0].user_id === user.id;
});

export async function showCardTools(): Promise<boolean> {
  return getIsCardOwner().catch((error) => {
    console.error('[velox] card tools unavailable:', error);
    return false;
  });
}

export async function requireCardOwner(nextPath: string): Promise<User> {
  const user = await requirePlatformAdmin(nextPath);
  if (!(await getIsCardOwner())) notFound();
  return user;
}

export async function actionCardOwner(): Promise<User> {
  const user = await actionPlatformAdmin();
  if (!(await getIsCardOwner())) throw new ActionError('Only the designated card administrator can do this.');
  return user;
}
