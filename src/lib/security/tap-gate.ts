import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Pure cryptographic helpers for NFC-Tap-Only sessions and chip write-protection password derivation.
 * Zero `@/` imports so Node unit tests import directly.
 */

export type TapAuthMethod = 'ntag424_cmac' | 'card_code' | 'owner_preview';

export interface TapPassPayload {
  slug: string;
  method: TapAuthMethod;
  exp: number; // unix seconds
}

function b64urlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function b64urlDecode(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

function hmacSign(data: string, secret: Buffer | string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('base64url');
}

/** Creates an HMAC-SHA256 signed tap-pass token bound to a single card slug and expiry. */
export function signTapPass(params: {
  slug: string;
  method: TapAuthMethod;
  ttlMinutes: number;
  secret: Buffer | string;
  nowUnix?: number;
}): string {
  const now = params.nowUnix ?? Math.floor(Date.now() / 1000);
  const ttlSec = Math.max(60, Math.min(params.ttlMinutes, 120) * 60);
  const payload: TapPassPayload = {
    slug: params.slug.trim().toLowerCase(),
    method: params.method,
    exp: now + ttlSec,
  };
  const encoded = b64urlEncode(JSON.stringify(payload));
  const sig = hmacSign(`velox-tap:${encoded}`, params.secret);
  return `${encoded}.${sig}`;
}

/** Verifies an HMAC-SHA256 tap-pass token with timing-safe comparison, slug binding, and expiry. */
export function verifyTapPass(params: {
  token: string | undefined | null;
  expectedSlug: string;
  secret: Buffer | string;
  nowUnix?: number;
}): TapPassPayload | null {
  if (!params.token) return null;
  const parts = params.token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = hmacSign(`velox-tap:${encoded}`, params.secret);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(b64urlDecode(encoded).toString('utf8')) as Partial<TapPassPayload>;
    if (!parsed || typeof parsed.slug !== 'string' || typeof parsed.exp !== 'number' || typeof parsed.method !== 'string') {
      return null;
    }
    const now = params.nowUnix ?? Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) return null;
    if (parsed.slug !== params.expectedSlug.trim().toLowerCase()) return null;
    return parsed as TapPassPayload;
  } catch {
    return null;
  }
}

/**
 * Derives a deterministic founder-only NTAG213/215/216 write-protection password (4-byte PWD + 2-byte PACK)
 * from the master server secret and the chip's factory UID, so buyers cannot overwrite the card while
 * the founder can always recover the password to re-encode later.
 */
export function deriveNtagWritePassword(params: {
  masterSecret: Buffer | string;
  uidHex: string;
}): { pwdHex: string; packHex: string; uidHex: string } {
  const cleanUid = params.uidHex.trim().replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
  if (cleanUid.length < 8 || cleanUid.length > 20 || cleanUid.length % 2 !== 0) {
    throw new Error('Enter a valid NFC chip UID in hex (e.g. 04AABBCCDD1122).');
  }
  const digest = createHmac('sha256', params.masterSecret)
    .update(`velox-ntag-pwd-v1:${cleanUid}`, 'utf8')
    .digest();
  return {
    uidHex: cleanUid,
    pwdHex: digest.subarray(0, 4).toString('hex').toUpperCase(),
    packHex: digest.subarray(4, 6).toString('hex').toUpperCase(),
  };
}

/** Generates a CSPRNG 128-bit AES key (32 uppercase hex chars) for NXP NTAG 424 DNA SDM/SUN tags. */
export function generateNtag424AesKeyHex(): string {
  return randomBytes(16).toString('hex').toUpperCase();
}

/** Timing-safe hex/string equality check for rotating per-card tap secrets. */
export function constantTimeMatch(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

// ---------------------------------------------------------------- Dashboard NFC Tap-to-Unlock

export type DashboardUnlockMethod = 'web_nfc_uid' | 'card_code_tap' | 'ntag424_cmac';

export interface DashboardUnlockPayload {
  tenantId: string;
  userId: string;
  method: DashboardUnlockMethod;
  exp: number; // unix seconds
}

/** Strips colons/spaces/dashes and uppercases an NFC chip UID for consistent matching. */
export function normalizeUidHex(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
}

/** Extracts an assigned /t/<CODE> card code from an NDEF URL record string, if present. */
export function extractCardCodeFromUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const match = rawUrl.match(/\/t\/([A-Za-z0-9-]{4,24})(?:[/?#]|$)/i);
  if (!match) return null;
  const code = match[1].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return code && code !== 'TAP' ? code : null;
}

/** Signs an HttpOnly HMAC-SHA256 cookie token granting temporary access to a member's dashboard. */
export function signDashboardUnlock(params: {
  tenantId: string;
  userId: string;
  method: DashboardUnlockMethod;
  ttlMinutes: number;
  secret: Buffer | string;
  nowUnix?: number;
}): string {
  const now = params.nowUnix ?? Math.floor(Date.now() / 1000);
  const ttlSec = Math.max(60, Math.min(params.ttlMinutes, 240) * 60);
  const payload: DashboardUnlockPayload = {
    tenantId: params.tenantId,
    userId: params.userId,
    method: params.method,
    exp: now + ttlSec,
  };
  const encoded = b64urlEncode(JSON.stringify(payload));
  const sig = hmacSign(`velox-dash-unlock:${encoded}`, params.secret);
  return `${encoded}.${sig}`;
}

/** Verifies a dashboard unlock token strictly bound to tenantId, userId, and expiry. */
export function verifyDashboardUnlock(params: {
  token: string | undefined | null;
  expectedTenantId: string;
  expectedUserId: string;
  secret: Buffer | string;
  nowUnix?: number;
}): DashboardUnlockPayload | null {
  if (!params.token) return null;
  const parts = params.token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = hmacSign(`velox-dash-unlock:${encoded}`, params.secret);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(b64urlDecode(encoded).toString('utf8')) as Partial<DashboardUnlockPayload>;
    if (
      !parsed ||
      typeof parsed.tenantId !== 'string' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.method !== 'string'
    ) {
      return null;
    }
    const now = params.nowUnix ?? Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) return null;
    if (parsed.tenantId !== params.expectedTenantId) return null;
    if (parsed.userId !== params.expectedUserId) return null;
    return parsed as DashboardUnlockPayload;
  } catch {
    return null;
  }
}
