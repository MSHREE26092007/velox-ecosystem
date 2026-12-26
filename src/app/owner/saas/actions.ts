'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import { getTenantById } from '@/lib/platform/control-plane';
import {
  assignTenantPlan,
  createApiKey,
  createWebhook,
  deleteWebhook,
  dispatchWebhookEvent,
  reviewDeletionRequest,
  reviewVerificationRequest,
  revokeApiKey,
  updateProfileTheme,
} from '@/lib/platform/saas';
import { actionCardOwner } from '@/lib/platform/session';
import type { CardTheme } from '@/lib/security/smart-links';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function assignTenantPlanAction(tenantId: string, planId: string): Promise<ActionResult<true>> {
  return runAction('assignTenantPlan', async () => {
    const owner = await actionCardOwner();
    await assignTenantPlan(uuidSchema.parse(tenantId), z.enum(['starter', 'growth', 'pro', 'enterprise']).parse(planId), owner.id);
    revalidatePath('/owner/saas');
    return true as const;
  });
}

export async function reviewVerificationAction(id: string, status: 'verified' | 'rejected', note?: string): Promise<ActionResult<true>> {
  return runAction('reviewVerification', async () => {
    const owner = await actionCardOwner();
    await reviewVerificationRequest({ id: uuidSchema.parse(id), status, note, actorUserId: owner.id });
    revalidatePath('/owner/saas');
    return true as const;
  });
}

export async function reviewDeletionAction(id: string, status: 'approved' | 'dismissed'): Promise<ActionResult<true>> {
  return runAction('reviewDeletion', async () => {
    const owner = await actionCardOwner();
    await reviewDeletionRequest({ id: uuidSchema.parse(id), status, actorUserId: owner.id });
    revalidatePath('/owner/saas');
    revalidatePath('/owner/clients');
    return true as const;
  });
}

export async function createApiKeyAction(name: string): Promise<ActionResult<{ id: string; key: string; prefix: string }>> {
  return runAction('createApiKey', async () => {
    const owner = await actionCardOwner();
    const res = await createApiKey(z.string().trim().min(2).max(80).parse(name), owner.id);
    revalidatePath('/owner/saas');
    return res;
  });
}

export async function revokeApiKeyAction(id: string): Promise<ActionResult<true>> {
  return runAction('revokeApiKey', async () => {
    const owner = await actionCardOwner();
    await revokeApiKey(uuidSchema.parse(id), owner.id);
    revalidatePath('/owner/saas');
    return true as const;
  });
}

export async function createWebhookAction(input: { name: string; url: string; events: string[] }): Promise<ActionResult<{ id: string; secret: string }>> {
  return runAction('createWebhook', async () => {
    const owner = await actionCardOwner();
    const res = await createWebhook({
      name: z.string().trim().min(2).max(80).parse(input.name),
      url: z.string().trim().url().parse(input.url),
      events: input.events,
      actorUserId: owner.id,
    });
    revalidatePath('/owner/saas');
    return res;
  });
}

export async function deleteWebhookAction(id: string): Promise<ActionResult<true>> {
  return runAction('deleteWebhook', async () => {
    const owner = await actionCardOwner();
    await deleteWebhook(uuidSchema.parse(id), owner.id);
    revalidatePath('/owner/saas');
    return true as const;
  });
}

export async function testWebhookAction(id: string): Promise<ActionResult<true>> {
  return runAction('testWebhook', async () => {
    await actionCardOwner();
    await dispatchWebhookEvent('webhook.test', { message: 'Velox Connect signed test ping' }, uuidSchema.parse(id));
    revalidatePath('/owner/saas');
    return true as const;
  });
}

export async function updateClientThemeAction(tenantId: string, theme: CardTheme): Promise<ActionResult<true>> {
  return runAction('updateClientTheme', async () => {
    await actionCardOwner();
    const parsedTheme = z.enum(['emerald', 'obsidian', 'gold', 'ocean', 'light']).parse(theme);
    const tenant = await getTenantById(uuidSchema.parse(tenantId));
    if (!tenant) throw new Error('Client not found.');
    await updateProfileTheme(tenant.id, tenant.owner_user_id, parsedTheme);
    revalidatePath(`/c/${tenant.slug}`);
    revalidatePath(`/owner/clients/${tenant.id}`);
    return true as const;
  });
}
