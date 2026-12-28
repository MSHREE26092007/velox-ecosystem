import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export type ErasureTargetKind = 'email' | 'phone';

export const ERASURE_CHALLENGE_TTL_MS = 15 * 60_000;
export const ERASURE_MAX_ATTEMPTS = 5;

export interface ErasureChallengeSecrets {
  otp: string;
  otpHash: string;
  token: string;
  tokenHash: string;
  expiresAtIso: string;
}

export function hashErasureValue(value: string, salt = ''): string {
  return createHash('sha256').update(`${salt}:${value}`).digest('hex');
}

export function safeHexDigestEqual(actualHex: string, expectedHex: string): boolean {
  try {
    const a = Buffer.from(actualHex.trim().toLowerCase(), 'hex');
    const b = Buffer.from(expectedHex.trim().toLowerCase(), 'hex');
    return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function normalizePhoneLast10(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

export function generateErasureChallengeSecrets(nowMs = Date.now()): ErasureChallengeSecrets {
  const otp = String(randomInt(100000, 1000000));
  const token = randomBytes(24).toString('base64url');
  return {
    otp,
    otpHash: hashErasureValue(otp, 'velox-erasure-otp'),
    token,
    tokenHash: hashErasureValue(token, 'velox-erasure-link'),
    expiresAtIso: new Date(nowMs + ERASURE_CHALLENGE_TTL_MS).toISOString(),
  };
}

export function verifyErasureOtp(inputOtp: string, storedOtpHash: string): boolean {
  const clean = inputOtp.trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const candidate = hashErasureValue(clean, 'velox-erasure-otp');
  return safeHexDigestEqual(candidate, storedOtpHash);
}

export function hashErasureToken(rawToken: string): string {
  return hashErasureValue(rawToken.trim(), 'velox-erasure-link');
}

export interface ChallengeRecord {
  expiresAt: string;
  verifiedAt: string | null;
  attempts: number;
  maxAttempts: number;
}

export type ChallengeStatusCheck =
  | { ok: true }
  | { ok: false; status: 400 | 410 | 429; error: string };

export function checkErasureChallengeUsable(
  challenge: ChallengeRecord | null,
  nowMs = Date.now()
): ChallengeStatusCheck {
  if (!challenge) {
    return { ok: false, status: 400, error: 'Verification challenge not found or invalid.' };
  }
  if (challenge.verifiedAt) {
    return { ok: false, status: 410, error: 'This verification code or link has already been used.' };
  }
  if (new Date(challenge.expiresAt).getTime() <= nowMs) {
    return { ok: false, status: 410, error: 'This verification code or link has expired. Please request a new one.' };
  }
  if (challenge.attempts >= challenge.maxAttempts) {
    return { ok: false, status: 429, error: 'Too many invalid attempts. Please request a new verification code.' };
  }
  return { ok: true };
}

export interface ErasureStoreAdapter {
  eraseByEmail(email: string): Promise<{ removedConsents: number; anonymizedLeads: number }>;
  eraseByPhoneLast10(last10: string): Promise<{ removedConsents: number; anonymizedLeads: number }>;
}

export interface DedicatedErasureTarget {
  tenantId: string;
  eraseByEmail(email: string): Promise<number>;
  eraseByPhoneLast10(last10: string): Promise<number>;
}

export interface VisitorErasureResult {
  removedConsents: number;
  anonymizedLeads: number;
  dedicatedDatabasesChecked: number;
  dedicatedDatabasesFailed: number;
  failedTenantIds: string[];
}

/**
 * Runs visitor erasure strictly for the verified identifier across both the shared
 * control-plane database and every dedicated tenant database. A single unreachable
 * dedicated database does not abort erasure for remaining databases.
 */
export async function executeVisitorErasureAcrossStores(params: {
  targetKind: ErasureTargetKind;
  targetValue: string;
  sharedStore: ErasureStoreAdapter;
  dedicatedTargets: DedicatedErasureTarget[];
}): Promise<VisitorErasureResult> {
  const sharedRes =
    params.targetKind === 'email'
      ? await params.sharedStore.eraseByEmail(params.targetValue)
      : await params.sharedStore.eraseByPhoneLast10(params.targetValue);

  let anonymizedLeads = sharedRes.anonymizedLeads;
  let dedicatedDatabasesFailed = 0;
  const failedTenantIds: string[] = [];

  for (const target of params.dedicatedTargets) {
    try {
      const count =
        params.targetKind === 'email'
          ? await target.eraseByEmail(params.targetValue)
          : await target.eraseByPhoneLast10(params.targetValue);
      anonymizedLeads += count;
    } catch {
      dedicatedDatabasesFailed += 1;
      failedTenantIds.push(target.tenantId);
    }
  }

  return {
    removedConsents: sharedRes.removedConsents,
    anonymizedLeads,
    dedicatedDatabasesChecked: params.dedicatedTargets.length,
    dedicatedDatabasesFailed,
    failedTenantIds,
  };
}
