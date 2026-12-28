export interface RateLimitResult {
  allowed: boolean;
  currentCount: number;
  retryAfterSeconds: number;
}

export interface RateLimitStore {
  consume(bucketKey: string, limit: number, windowMs: number): Promise<RateLimitResult>;
}

export const MIN_RATE_LIMIT_WINDOW_MS = 1_000;

export function buildRateLimitKey(bucket: string, ip: string): string {
  const cleanBucket = bucket.trim().replace(/\s+/g, '_').slice(0, 140) || 'default';
  const cleanIp = ip.trim().slice(0, 90) || 'unknown';
  return `${cleanBucket}|${cleanIp}`;
}

export function assertValidWindowMs(windowMs: number): number {
  if (!Number.isFinite(windowMs) || windowMs < MIN_RATE_LIMIT_WINDOW_MS) {
    throw new Error(
      `Invalid rate limit window (${windowMs}ms). Windows are in milliseconds and must be at least ${MIN_RATE_LIMIT_WINDOW_MS}ms.`
    );
  }
  return Math.floor(windowMs);
}

/**
 * Shared fixed-window counter store backed by an in-memory Map.
 * Used in unit tests and as an emergency fallback if the control-plane DB is unreachable.
 */
export function createMemoryRateLimitStore(options?: { maxKeys?: number; now?: () => number }): RateLimitStore {
  const maxKeys = options?.maxKeys ?? 5000;
  const now = options?.now ?? (() => Date.now());
  const buckets = new Map<string, { count: number; expiresAt: number }>();

  return {
    async consume(bucketKey: string, limit: number, windowMs: number): Promise<RateLimitResult> {
      const safeWindowMs = assertValidWindowMs(windowMs);
      const currentMs = now();
      if (limit <= 0) {
        return { allowed: false, currentCount: 0, retryAfterSeconds: Math.max(1, Math.ceil(safeWindowMs / 1000)) };
      }

      const existing = buckets.get(bucketKey);
      let entry: { count: number; expiresAt: number };
      if (!existing || existing.expiresAt <= currentMs) {
        entry = { count: 1, expiresAt: currentMs + safeWindowMs };
      } else {
        entry = { count: existing.count + 1, expiresAt: existing.expiresAt };
      }

      buckets.delete(bucketKey);
      buckets.set(bucketKey, entry);
      if (buckets.size > maxKeys) {
        const oldest = buckets.keys().next().value;
        if (oldest) buckets.delete(oldest);
      }

      return {
        allowed: entry.count <= limit,
        currentCount: entry.count,
        retryAfterSeconds: Math.max(1, Math.ceil((entry.expiresAt - currentMs) / 1000)),
      };
    },
  };
}

export async function consumeRateLimit(params: {
  store: RateLimitStore;
  bucket: string;
  ip: string;
  limit: number;
  windowMs: number;
}): Promise<RateLimitResult> {
  const safeWindowMs = assertValidWindowMs(params.windowMs);
  const key = buildRateLimitKey(params.bucket, params.ip);
  return params.store.consume(key, params.limit, safeWindowMs);
}
