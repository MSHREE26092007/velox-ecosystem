import { headers } from 'next/headers';
import { getControlPlaneAdmin } from '@/lib/platform/control-plane';
import { getControlPlaneEnv } from '@/lib/platform/env';
import { ActionError } from '@/lib/platform/session';
import {
  assertValidWindowMs,
  consumeRateLimit,
  createMemoryRateLimitStore,
  type RateLimitResult,
  type RateLimitStore,
} from '@/lib/security/rate-limit-core';

export class RateLimitError extends ActionError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message?: string) {
    super(message ?? 'Too many requests from this device. Please wait a minute and try again.');
    this.name = 'RateLimitError';
    this.retryAfterSeconds = Math.max(1, Math.floor(retryAfterSeconds));
  }
}

// Emergency per-instance fallback only if the shared Postgres store is unconfigured or unreachable.
const fallbackMemoryStore = createMemoryRateLimitStore({ maxKeys: 5000 });

const sharedSupabaseStore: RateLimitStore = {
  async consume(bucketKey: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const safeWindowMs = assertValidWindowMs(windowMs);
    if (!getControlPlaneEnv()) {
      return fallbackMemoryStore.consume(bucketKey, limit, safeWindowMs);
    }
    const { data, error } = await getControlPlaneAdmin().rpc('consume_rate_limit', {
      p_bucket_key: bucketKey,
      p_limit: limit,
      p_window_ms: safeWindowMs,
    });
    if (error) {
      console.error('[velox] shared rate-limit RPC failed, using memory fallback:', error.message);
      return fallbackMemoryStore.consume(bucketKey, limit, safeWindowMs);
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.allowed !== 'boolean') {
      return fallbackMemoryStore.consume(bucketKey, limit, safeWindowMs);
    }
    return {
      allowed: row.allowed,
      currentCount: Number(row.current_count ?? 1),
      retryAfterSeconds: Math.max(1, Number(row.retry_after_seconds ?? Math.ceil(safeWindowMs / 1000))),
    };
  },
};

async function clientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || requestHeaders.get('x-real-ip') || 'unknown';
}

/**
 * Shared rate limiter backed by Supabase Postgres (`consume_rate_limit` atomic RPC),
 * consistent across all Vercel serverless instances. Windows are strictly in milliseconds.
 */
export async function enforceRateLimit(bucket: string, limit: number, windowMs: number): Promise<void> {
  const safeWindowMs = assertValidWindowMs(windowMs);
  const ip = await clientIp();
  const result = await consumeRateLimit({
    store: sharedSupabaseStore,
    bucket,
    ip,
    limit,
    windowMs: safeWindowMs,
  });
  if (!result.allowed) {
    throw new RateLimitError(result.retryAfterSeconds);
  }
}

/** The same shared counter for something the whole site does, whoever asked for it. */
export async function withinSiteLimit(bucket: string, limit: number, windowMs: number): Promise<boolean> {
  return (await consumeRateLimit({ store: sharedSupabaseStore, bucket, ip: 'site', limit, windowMs: assertValidWindowMs(windowMs) })).allowed;
}
