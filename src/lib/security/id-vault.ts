/**
 * Pure helpers for Encrypted Government ID Vault (zero `@/` imports for Node unit tests).
 */

export const ID_DOC_TYPES = [
  'aadhaar',
  'pan',
  'driving_license',
  'passport',
  'voter_id',
  'gst_cert',
  'msme_udyam',
  'business_reg',
  'health_card',
  'other',
] as const;

export type IdDocType = (typeof ID_DOC_TYPES)[number];

export const ID_DOC_META: Record<IdDocType, { defaultLabel: string; placeholder: string; hint: string }> = {
  aadhaar: {
    defaultLabel: 'Aadhaar Card',
    placeholder: 'XXXX XXXX 1234 (Masked/VID recommended)',
    hint: 'Tip: Using Masked Aadhaar or Virtual ID (VID) is safer per UIDAI guidelines.',
  },
  pan: {
    defaultLabel: 'PAN Card',
    placeholder: 'ABCDE1234F',
    hint: '10-character alphanumeric PAN number.',
  },
  driving_license: {
    defaultLabel: 'Driving License',
    placeholder: 'TN01 20200012345',
    hint: 'State RTO Driving License number.',
  },
  passport: {
    defaultLabel: 'Passport',
    placeholder: 'A1234567',
    hint: 'Indian / international passport number.',
  },
  voter_id: {
    defaultLabel: 'Voter ID (EPIC)',
    placeholder: 'ABC1234567',
    hint: 'Electors Photo Identity Card number.',
  },
  gst_cert: {
    defaultLabel: 'GST Certificate',
    placeholder: '33ABCDE1234F1Z5',
    hint: '15-character GSTIN registration number.',
  },
  msme_udyam: {
    defaultLabel: 'MSME / Udyam',
    placeholder: 'UDYAM-TN-00-0000000',
    hint: 'Udyam Registration Number.',
  },
  business_reg: {
    defaultLabel: 'Company Incorporation / CIN',
    placeholder: 'U12345TN2026PTC000001',
    hint: 'CIN, LLPIN, or Shop & Establishment registration.',
  },
  health_card: {
    defaultLabel: 'Health / ABHA Card',
    placeholder: '14-digit ABHA number',
    hint: 'Optional health or insurance ID reference.',
  },
  other: {
    defaultLabel: 'Protected ID / Card',
    placeholder: 'ID / Reference number',
    hint: 'Any sensitive card or certificate you want locked behind approval.',
  },
};

/** Produces a privacy-safe masked representation revealing at most the last 4 chars (or last 2 for short IDs). */
export function maskIdNumber(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, '');
  if (clean.length <= 2) return '*'.repeat(Math.max(clean.length, 4));
  if (clean.length <= 5) {
    return `${'*'.repeat(clean.length - 2)}${clean.slice(-2)}`;
  }
  const visible = clean.slice(-4);
  const maskedLen = clean.length - 4;
  if (clean.length === 12 && /^\d+$/.test(clean)) {
    return `XXXX XXXX ${visible}`;
  }
  return `${'•'.repeat(Math.min(maskedLen, 10))}${visible}`;
}

export function isAccessRequestViewable(
  req: {
    status: string;
    expires_at: string | null;
    view_count: number;
    max_views: number;
  },
  nowMs = Date.now(),
): { viewable: boolean; reason: 'ok' | 'pending' | 'denied' | 'revoked' | 'expired' | 'limit' } {
  if (req.status === 'pending') return { viewable: false, reason: 'pending' };
  if (req.status === 'denied') return { viewable: false, reason: 'denied' };
  if (req.status === 'revoked') return { viewable: false, reason: 'revoked' };
  if (req.status !== 'approved') return { viewable: false, reason: 'pending' };
  if (req.expires_at) {
    const exp = Date.parse(req.expires_at);
    if (!Number.isFinite(exp) || exp <= nowMs) return { viewable: false, reason: 'expired' };
  }
  if (req.view_count >= req.max_views) return { viewable: false, reason: 'limit' };
  return { viewable: true, reason: 'ok' };
}

export const VOICE_LANGUAGES = [
  { code: 'en-IN', label: 'English (IN)' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ml-IN', label: 'മലയാളം (Malayalam)' },
] as const;
