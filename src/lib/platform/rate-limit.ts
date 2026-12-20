import { headers } from 'next/headers';
import { ActionError } from '@/lib/platform/session';

// Best-effort, per-server-instance limit for public forms (card leads and uploads).
// It slows down casual spam; it is not a substitute for an edge rate limiter.

const hits = new Map<string, number[]>();
const MAX_KEYS = 5000;

async function clientIp(): Promise<string> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || requestHeaders.get('x-real-ip') || 'unknown';
}

export async function enforceRateLimit(bucket: string, limit: number, windowMs: number): Promise<void> {
  const key = `${bucket}|${await clientIp()}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) {
    throw new ActionError('Too many requests from this device. Please wait a few minutes and try again.');
  }
  recent.push(now);
  hits.delete(key);
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) {
    const oldest = hits.keys().next().value;
    if (oldest) hits.delete(oldest);
  }
}
