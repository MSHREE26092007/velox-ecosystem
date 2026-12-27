import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify as nodeVerify } from 'node:crypto';

// Zero-dependency WebAuthn (FIDO2 / Passkeys) verification helpers using Node's native crypto.
// Supports ES256 (-7, P-256) and RS256 (-257, RSA) for Face ID, Touch ID, Android Biometrics, and Windows Hello.

export type CborValue = number | string | Buffer | CborValue[] | Map<number | string, CborValue>;

export function toBase64Url(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function generateChallenge(bytes = 32): string {
  return toBase64Url(randomBytes(bytes));
}

export function resolveRpId(originHeader: string | null, fallbackOrigin = 'https://velox-connect.vercel.app'): { rpId: string; expectedOrigin: string } {
  const raw = originHeader && /^https?:\/\//i.test(originHeader) ? originHeader : fallbackOrigin;
  try {
    const parsed = new URL(raw);
    return { rpId: parsed.hostname, expectedOrigin: parsed.origin };
  } catch {
    const parsed = new URL(fallbackOrigin);
    return { rpId: parsed.hostname, expectedOrigin: parsed.origin };
  }
}

/** Minimal deterministic RFC 8949 CBOR decoder covering attestationObject and COSE public keys. */
export function decodeCbor(buffer: Buffer, startOffset = 0): { value: CborValue; offset: number } {
  if (startOffset >= buffer.length) throw new Error('Unexpected end of CBOR input.');
  const initial = buffer[startOffset];
  const major = initial >> 5;
  const info = initial & 0x1f;
  let offset = startOffset + 1;

  const readUint = (ai: number): number => {
    if (ai < 24) return ai;
    if (ai === 24) {
      if (offset + 1 > buffer.length) throw new Error('Truncated CBOR uint8.');
      const v = buffer[offset];
      offset += 1;
      return v;
    }
    if (ai === 25) {
      if (offset + 2 > buffer.length) throw new Error('Truncated CBOR uint16.');
      const v = buffer.readUInt16BE(offset);
      offset += 2;
      return v;
    }
    if (ai === 26) {
      if (offset + 4 > buffer.length) throw new Error('Truncated CBOR uint32.');
      const v = buffer.readUInt32BE(offset);
      offset += 4;
      return v;
    }
    if (ai === 27) {
      if (offset + 8 > buffer.length) throw new Error('Truncated CBOR uint64.');
      const v = Number(buffer.readBigUInt64BE(offset));
      offset += 8;
      return v;
    }
    throw new Error(`Unsupported CBOR length info: ${ai}`);
  };

  if (major === 0) return { value: readUint(info), offset };
  if (major === 1) return { value: -1 - readUint(info), offset };
  if (major === 2) {
    const len = readUint(info);
    if (offset + len > buffer.length) throw new Error('Truncated CBOR byte string.');
    const slice = buffer.subarray(offset, offset + len);
    return { value: Buffer.from(slice), offset: offset + len };
  }
  if (major === 3) {
    const len = readUint(info);
    if (offset + len > buffer.length) throw new Error('Truncated CBOR text string.');
    const text = buffer.subarray(offset, offset + len).toString('utf8');
    return { value: text, offset: offset + len };
  }
  if (major === 4) {
    const len = readUint(info);
    const items: CborValue[] = [];
    for (let i = 0; i < len; i += 1) {
      const next = decodeCbor(buffer, offset);
      items.push(next.value);
      offset = next.offset;
    }
    return { value: items, offset };
  }
  if (major === 5) {
    const len = readUint(info);
    const map = new Map<number | string, CborValue>();
    for (let i = 0; i < len; i += 1) {
      const k = decodeCbor(buffer, offset);
      const v = decodeCbor(buffer, k.offset);
      offset = v.offset;
      if (typeof k.value === 'number' || typeof k.value === 'string') {
        map.set(k.value, v.value);
      }
    }
    return { value: map, offset };
  }
  if (major === 7) {
    if (info === 20) return { value: 0, offset };
    if (info === 21) return { value: 1, offset };
    if (info === 22 || info === 23) return { value: 0, offset };
  }
  throw new Error(`Unsupported CBOR major type: ${major}`);
}

export function coseKeyToSpkiPem(coseMap: Map<number | string, CborValue>): { spkiPem: string; algorithm: number } {
  const kty = coseMap.get(1);
  const alg = Number(coseMap.get(3) ?? -7);
  if (kty === 2 && alg === -7) {
    // EC2 P-256
    const x = coseMap.get(-2);
    const y = coseMap.get(-3);
    if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y)) throw new Error('Invalid EC2 COSE key coordinates.');
    const key = createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x: toBase64Url(x), y: toBase64Url(y) },
      format: 'jwk',
    });
    return { spkiPem: key.export({ type: 'spki', format: 'pem' }).toString(), algorithm: -7 };
  }
  if (kty === 3 && alg === -257) {
    // RSA RS256
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) throw new Error('Invalid RSA COSE key parameters.');
    const key = createPublicKey({
      key: { kty: 'RSA', n: toBase64Url(n), e: toBase64Url(e) },
      format: 'jwk',
    });
    return { spkiPem: key.export({ type: 'spki', format: 'pem' }).toString(), algorithm: -257 };
  }
  throw new Error(`Unsupported passkey algorithm (${String(alg)}). Use ES256 or RS256.`);
}

export type ClientData = { type: string; challenge: string; origin: string };

export function parseAndCheckClientData(
  clientDataB64: string,
  expectedType: 'webauthn.create' | 'webauthn.get',
  expectedChallenge: string,
  expectedOrigin: string,
): Buffer {
  const raw = fromBase64Url(clientDataB64);
  const parsed = JSON.parse(raw.toString('utf8')) as ClientData;
  if (parsed.type !== expectedType) throw new Error(`Invalid WebAuthn ceremony type: ${parsed.type}`);
  if (parsed.challenge !== expectedChallenge) throw new Error('WebAuthn challenge mismatch.');
  if (parsed.origin !== expectedOrigin) throw new Error(`WebAuthn origin mismatch (${parsed.origin}).`);
  return raw;
}

export function verifyRpIdHash(authData: Buffer, rpId: string): void {
  if (authData.length < 37) throw new Error('Authenticator data is too short.');
  const expected = createHash('sha256').update(rpId).digest();
  const actual = authData.subarray(0, 32);
  if (!timingSafeEqual(expected, actual)) throw new Error('RP ID hash mismatch.');
}

export function parseAttestationObject(attestationB64: string, rpId: string): {
  credentialId: string;
  publicKeySpki: string;
  algorithm: number;
  counter: number;
  userPresent: boolean;
  userVerified: boolean;
} {
  const decoded = decodeCbor(fromBase64Url(attestationB64)).value;
  if (!(decoded instanceof Map)) throw new Error('Attestation object must be a CBOR map.');
  const authData = decoded.get('authData');
  if (!Buffer.isBuffer(authData)) throw new Error('Missing authData in attestation object.');
  verifyRpIdHash(authData, rpId);

  const flags = authData[32];
  const userPresent = Boolean(flags & 0x01);
  const userVerified = Boolean(flags & 0x04);
  const hasAttestedCred = Boolean(flags & 0x40);
  if (!userPresent) throw new Error('User presence flag was not set.');
  if (!hasAttestedCred) throw new Error('No attested credential data returned.');

  const counter = authData.readUInt32BE(33);
  // Skip 16-byte AAGUID at 37..52
  if (authData.length < 55) throw new Error('Attested credential data truncated.');
  const credIdLen = authData.readUInt16BE(53);
  const credIdStart = 55;
  const credIdEnd = credIdStart + credIdLen;
  if (authData.length <= credIdEnd) throw new Error('Credential ID length out of bounds.');
  const credentialId = toBase64Url(authData.subarray(credIdStart, credIdEnd));

  const coseResult = decodeCbor(authData, credIdEnd).value;
  if (!(coseResult instanceof Map)) throw new Error('COSE public key must be a CBOR map.');
  const { spkiPem, algorithm } = coseKeyToSpkiPem(coseResult);

  return { credentialId, publicKeySpki: spkiPem, algorithm, counter, userPresent, userVerified };
}

export function verifyAssertion(params: {
  authenticatorDataB64: string;
  clientDataRaw: Buffer;
  signatureB64: string;
  publicKeySpki: string;
  algorithm: number;
  rpId: string;
  previousCounter: number;
}): { newCounter: number; userVerified: boolean } {
  const authData = fromBase64Url(params.authenticatorDataB64);
  verifyRpIdHash(authData, params.rpId);
  const flags = authData[32];
  if (!(flags & 0x01)) throw new Error('User presence check failed.');
  const userVerified = Boolean(flags & 0x04);
  const newCounter = authData.readUInt32BE(33);
  if (params.previousCounter > 0 && newCounter > 0 && newCounter <= params.previousCounter) {
    throw new Error('Passkey signature counter replay detected.');
  }
  const clientDataHash = createHash('sha256').update(params.clientDataRaw).digest();
  const signedPayload = Buffer.concat([authData, clientDataHash]);
  const signature = fromBase64Url(params.signatureB64);
  const ok = nodeVerify('sha256', signedPayload, params.publicKeySpki, signature);
  if (!ok) throw new Error('Biometric passkey signature verification failed.');
  return { newCounter, userVerified };
}

/** Signs a short-lived HttpOnly biometric-verified cookie token. */
export function signBioPassToken(userId: string, secret: string, ttlSeconds = 900): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${userId}.${exp}`;
  const sig = createHmac('sha256', secret).update(`bio-pass:${payload}`).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyBioPassToken(token: string | undefined, userId: string, secret: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== userId) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = createHmac('sha256', secret).update(`bio-pass:${uid}.${expStr}`).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
