import { generateKeyPairSync, sign, verify } from 'node:crypto';

export function generateCredentialKeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

/** Deterministic sorted-key JSON serialization so signatures verify reliably across runtimes. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function signCredentialPayload(payload: Record<string, unknown>, privateKeyPem: string): string {
  const data = Buffer.from(canonicalJson(payload), 'utf8');
  return sign(null, data, privateKeyPem).toString('base64');
}

export function verifyCredentialSignature(
  payload: Record<string, unknown>,
  signatureB64: string,
  publicKeyPem: string
): boolean {
  try {
    const data = Buffer.from(canonicalJson(payload), 'utf8');
    const sig = Buffer.from(signatureB64, 'base64');
    return verify(null, data, publicKeyPem, sig);
  } catch {
    return false;
  }
}
