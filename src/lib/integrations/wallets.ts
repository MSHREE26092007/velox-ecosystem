import { createSign } from 'node:crypto';
import { IntegrationNotConfiguredError } from '@/lib/integrations/ai';

if (typeof window !== 'undefined') {
  throw new Error('src/lib/integrations/wallets is server-only.');
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export interface WalletCardData {
  slug: string;
  fullName: string;
  businessName?: string | null;
  role?: string | null;
  phone?: string | null;
  email?: string | null;
  cardUrl: string;
}

/**
 * Generates a real RS256-signed Google Wallet "Save to Google Wallet" URL.
 * Zero external SDK required — uses Node built-in RSA-SHA256 signing.
 */
export function buildGoogleWalletSaveUrl(card: WalletCardData): string {
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim();
  const clientEmail = process.env.GOOGLE_WALLET_CLIENT_EMAIL?.trim();
  const privateKeyRaw = process.env.GOOGLE_WALLET_PRIVATE_KEY?.trim();

  const missing: string[] = [];
  if (!issuerId) missing.push('GOOGLE_WALLET_ISSUER_ID');
  if (!clientEmail) missing.push('GOOGLE_WALLET_CLIENT_EMAIL');
  if (!privateKeyRaw) missing.push('GOOGLE_WALLET_PRIVATE_KEY');

  if (missing.length > 0) {
    throw new IntegrationNotConfiguredError(
      'Google Wallet issuer credentials are not configured yet.',
      missing
    );
  }

  const privateKey = privateKeyRaw!.replace(/\\n/g, '\n');
  const classId = `${issuerId}.velox_nfc_card_v1`;
  const objectId = `${issuerId}.velox_${card.slug.replace(/[^a-z0-9_]/gi, '_')}`;

  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: clientEmail,
    aud: 'google',
    origins: [new URL(card.cardUrl).origin],
    typ: 'savetowallet',
    iat: Math.floor(Date.now() / 1000),
    payload: {
      genericClasses: [
        {
          id: classId,
          multipleDevicesAndHoldersAllowedStatus: 'MULTIPLE_HOLDERS',
        },
      ],
      genericObjects: [
        {
          id: objectId,
          classId,
          state: 'ACTIVE',
          hexBackgroundColor: '#09090b',
          cardTitle: {
            defaultValue: { language: 'en-US', value: 'Velox Connect' },
          },
          header: {
            defaultValue: { language: 'en-US', value: card.fullName },
          },
          subheader: {
            defaultValue: {
              language: 'en-US',
              value: [card.role, card.businessName].filter(Boolean).join(' · ') || 'Digital Business Card',
            },
          },
          barcode: {
            type: 'QR_CODE',
            value: card.cardUrl,
            alternateText: card.cardUrl.replace(/^https?:\/\//, ''),
          },
          linksModuleData: {
            uris: [{ uri: card.cardUrl, description: 'Open Digital Card', id: 'card_url' }],
          },
        },
      ],
    },
  };

  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(privateKey));

  return `https://pay.google.com/gp/v/save/${signingInput}.${signature}`;
}

export function buildApplePassManifestPayload(card: WalletCardData) {
  const passTypeId = process.env.APPLE_PASS_TYPE_ID?.trim();
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  const certPem = process.env.APPLE_PASS_CERT_PEM?.trim();
  const keyPem = process.env.APPLE_PASS_KEY_PEM?.trim();

  const missing: string[] = [];
  if (!passTypeId) missing.push('APPLE_PASS_TYPE_ID');
  if (!teamId) missing.push('APPLE_TEAM_ID');
  if (!certPem) missing.push('APPLE_PASS_CERT_PEM');
  if (!keyPem) missing.push('APPLE_PASS_KEY_PEM');

  if (missing.length > 0) {
    throw new IntegrationNotConfiguredError(
      'Apple Wallet Pass Type certificate and key are required before generating signed .pkpass bundles.',
      missing
    );
  }

  return {
    formatVersion: 1,
    passTypeIdentifier: passTypeId!,
    serialNumber: `velox-${card.slug}`,
    teamIdentifier: teamId!,
    organizationName: 'Velox Connect',
    description: `${card.fullName} — Velox Digital Card`,
    foregroundColor: 'rgb(255, 255, 255)',
    backgroundColor: 'rgb(9, 9, 11)',
    labelColor: 'rgb(52, 211, 153)',
    barcode: {
      message: card.cardUrl,
      format: 'PKBarcodeFormatQR',
      messageEncoding: 'iso-8859-1',
    },
    generic: {
      primaryFields: [{ key: 'name', label: 'MEMBER', value: card.fullName }],
      secondaryFields: [
        ...(card.role ? [{ key: 'role', label: 'ROLE', value: card.role }] : []),
        ...(card.businessName ? [{ key: 'org', label: 'BUSINESS', value: card.businessName }] : []),
      ],
      backFields: [
        ...(card.phone ? [{ key: 'phone', label: 'Phone', value: card.phone }] : []),
        ...(card.email ? [{ key: 'email', label: 'Email', value: card.email }] : []),
        { key: 'url', label: 'Card URL', value: card.cardUrl },
      ],
    },
  };
}
