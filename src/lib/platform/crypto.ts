import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { getTenantSecretsKey } from '@/lib/platform/env';

// AES-256-GCM. The tenant id is bound in as associated data, so a ciphertext
// copied onto another tenant's row fails to decrypt instead of granting access.
const FORMAT_VERSION = 'v1';

function associatedData(context: string): Buffer {
  return Buffer.from(`velox-tenant:${context}`, 'utf8');
}

export function encryptSecret(plaintext: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getTenantSecretsKey(), iv);
  cipher.setAAD(associatedData(context));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [FORMAT_VERSION, iv.toString('base64'), tag.toString('base64'), ciphertext.toString('base64')].join(':');
}

export function decryptSecret(payload: string, context: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(':');
  if (version !== FORMAT_VERSION || !ivB64 || !tagB64 || !dataB64) {
    throw new Error('Stored customer key has an unknown format.');
  }
  const decipher = createDecipheriv('aes-256-gcm', getTenantSecretsKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAAD(associatedData(context));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  try {
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('Could not decrypt the customer key. Was TENANT_SECRETS_KEY changed?');
  }
}

/** Strong random password for a new customer database (letters and digits only). */
export function generateDatabasePassword(): string {
  return randomBytes(24).toString('base64url').replace(/[-_]/g, 'x');
}
