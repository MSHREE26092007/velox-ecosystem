'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { runAction } from '@/lib/platform/action-result';
import {
  approveCardRequest,
  rejectCardRequest,
  updateCardRequest,
} from '@/lib/platform/card-requests';
import { actionCardOwner } from '@/lib/platform/session';
import { cardRequestSchema } from '@/lib/validators/card-request';
import type { ActionResult } from '@/types/platform';

const uuidSchema = z.string().uuid();

export async function updateCardRequestAction(
  id: string,
  input: unknown
): Promise<ActionResult<{ id: string }>> {
  return runAction('updateCardRequest', async () => {
    await actionCardOwner();
    const requestId = uuidSchema.parse(id);
    const parsed = cardRequestSchema.parse(input);
    await updateCardRequest(requestId, parsed);
    revalidatePath('/owner/requests');
    revalidatePath(`/owner/requests/${requestId}`);
    return { id: requestId };
  });
}

export async function approveCardRequestAction(
  id: string,
  reviewNote?: string
): Promise<ActionResult<{ tenantId: string; slug: string }>> {
  return runAction('approveCardRequest', async () => {
    const owner = await actionCardOwner();
    const requestId = uuidSchema.parse(id);
    const result = await approveCardRequest(requestId, owner.id, reviewNote);
    revalidatePath('/owner');
    revalidatePath('/owner/clients');
    revalidatePath('/owner/requests');
    revalidatePath(`/owner/requests/${requestId}`);
    revalidatePath('/admin/encode');
    revalidatePath(`/c/${result.slug}`);
    return result;
  });
}

export async function rejectCardRequestAction(
  id: string,
  reviewNote?: string
): Promise<ActionResult<{ id: string }>> {
  return runAction('rejectCardRequest', async () => {
    const owner = await actionCardOwner();
    const requestId = uuidSchema.parse(id);
    await rejectCardRequest(requestId, owner.id, reviewNote);
    revalidatePath('/owner');
    revalidatePath('/owner/requests');
    revalidatePath(`/owner/requests/${requestId}`);
    return { id: requestId };
  });
}
