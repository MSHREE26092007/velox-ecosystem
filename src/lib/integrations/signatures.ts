import { createHmac, timingSafeEqual } from 'node:crypto';

function safeHexEqual(actualHex: string, expectedHex: string): boolean {
  try {
    const a = Buffer.from(actualHex.trim().toLowerCase(), 'hex');
    const b = Buffer.from(expectedHex.trim().toLowerCase(), 'hex');
    return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyRazorpaySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeHexEqual(signature, expected);
}

export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !appSecret || !header.startsWith('sha256=')) return false;
  const received = header.slice('sha256='.length);
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return safeHexEqual(received, expected);
}

export function validateMetaWebhookRequest(params: {
  rawBody: string;
  signatureHeader: string | null;
  appSecret: string | undefined;
}): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const secret = params.appSecret?.trim();
  if (!secret) {
    return { ok: false, status: 503, error: 'META_APP_SECRET not configured.' };
  }
  if (!verifyMetaSignature(params.rawBody, params.signatureHeader, secret)) {
    return { ok: false, status: 401, error: 'Invalid Meta signature.' };
  }
  return { ok: true };
}

export function verifyStripeSignature(
  rawBody: string,
  header: string | null,
  webhookSecret: string,
  toleranceSeconds = 300,
  nowMs = Date.now()
): boolean {
  if (!header || !webhookSecret) return false;
  const parts = header.split(',').map((p) => p.trim());
  const timestampStr = parts.find((p) => p.startsWith('t='))?.slice(2);
  const v1Sigs = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!timestampStr || v1Sigs.length === 0) return false;
  const ts = Number(timestampStr);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(nowMs / 1000 - ts) > toleranceSeconds) return false;

  const expected = createHmac('sha256', webhookSecret).update(`${timestampStr}.${rawBody}`).digest('hex');
  return v1Sigs.some((sig) => safeHexEqual(sig, expected));
}
