import { unstable_rethrow } from 'next/navigation';
import { ZodError } from 'zod';
import { PlatformNotConfiguredError } from '@/lib/platform/control-plane';
import { ActionError } from '@/lib/platform/session';
import { TenantNotReadyError } from '@/lib/platform/tenant-db';
import type { ActionResult } from '@/types/platform';

// Runs a server action body and turns failures into a message the form can show.
// Expected problems (validation, permissions, database rule violations) keep their
// own wording; anything unexpected is logged and replaced with a generic message.

export async function runAction<T>(label: string, body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await body() };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ZodError) {
      return { ok: false, error: error.issues[0]?.message ?? 'Please check the form.' };
    }
    if (
      error instanceof ActionError ||
      error instanceof TenantNotReadyError ||
      error instanceof PlatformNotConfiguredError
    ) {
      return { ok: false, error: error.message };
    }
    console.error(`[velox] ${label} failed:`, error);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}

/** Turns a Supabase error into an ActionError, keeping messages raised by our own SQL functions. */
export function dbError(context: string, error: { message: string; code?: string } | null): never {
  const message = error?.message ?? 'unknown error';
  // P0001/P0002/22023 come from RAISE in our SQL functions and are written for people.
  if (error?.code && ['P0001', 'P0002', '22023'].includes(error.code)) {
    throw new ActionError(message);
  }
  if (error?.code === '23505') {
    throw new ActionError(`${context}: that value is already in use.`);
  }
  console.error(`[velox] ${context}:`, error);
  throw new ActionError(`${context}. Please try again.`);
}
