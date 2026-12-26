// Pure card themes, field-level privacy redaction, and revocable smart-link evaluation rules.

export type CardTheme = 'emerald' | 'obsidian' | 'gold' | 'ocean' | 'light';

export const CARD_THEMES: Array<{ id: CardTheme; label: string; swatch: string }> = [
  { id: 'emerald', label: 'Midnight Emerald', swatch: 'from-emerald-500 to-cyan-500' },
  { id: 'gold', label: 'Royal Gold', swatch: 'from-amber-400 to-yellow-600' },
  { id: 'ocean', label: 'Ocean Slate', swatch: 'from-sky-400 to-indigo-500' },
  { id: 'obsidian', label: 'Stealth Obsidian', swatch: 'from-zinc-400 to-zinc-700' },
  { id: 'light', label: 'Minimal Daylight', swatch: 'from-white to-zinc-300' },
];

export interface PrivacyFlags {
  show_phone: boolean;
  show_email: boolean;
  show_whatsapp: boolean;
  show_upi: boolean;
  show_location: boolean;
  show_catalog: boolean;
  show_links: boolean;
}

export const DEFAULT_PRIVACY_FLAGS: PrivacyFlags = {
  show_phone: true,
  show_email: true,
  show_whatsapp: true,
  show_upi: true,
  show_location: true,
  show_catalog: true,
  show_links: true,
};

export function normalizePrivacyFlags(raw: unknown): PrivacyFlags {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    show_phone: obj.show_phone !== false,
    show_email: obj.show_email !== false,
    show_whatsapp: obj.show_whatsapp !== false,
    show_upi: obj.show_upi !== false,
    show_location: obj.show_location !== false,
    show_catalog: obj.show_catalog !== false,
    show_links: obj.show_links !== false,
  };
}

export type SmartLinkStatus = 'active' | 'revoked' | 'expired' | 'limit_reached';

export function evaluateSmartLinkAccess(params: {
  revokedAt?: string | null;
  expiresAt?: string | null;
  maxViews?: number | null;
  viewCount: number;
  now?: Date;
}): SmartLinkStatus {
  if (params.revokedAt) return 'revoked';
  const nowMs = (params.now ?? new Date()).getTime();
  if (params.expiresAt) {
    const expMs = new Date(params.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) return 'expired';
  }
  if (params.maxViews !== null && params.maxViews !== undefined && params.viewCount >= params.maxViews) {
    return 'limit_reached';
  }
  return 'active';
}

export function applyPrivacyFlags<
  T extends {
    phone: string | null;
    email: string | null;
    whatsapp_number: string | null;
    upi_id: string | null;
    location: string | null;
    catalog_pdf_url: string | null;
    links: Array<{ label: string; url: string }>;
    products?: unknown[];
  },
>(profile: T, flags: PrivacyFlags): T {
  return {
    ...profile,
    phone: flags.show_phone ? profile.phone : null,
    email: flags.show_email ? profile.email : null,
    whatsapp_number: flags.show_whatsapp ? profile.whatsapp_number : null,
    upi_id: flags.show_upi ? profile.upi_id : null,
    location: flags.show_location ? profile.location : null,
    catalog_pdf_url: flags.show_catalog ? profile.catalog_pdf_url : null,
    products: flags.show_catalog ? profile.products : [],
    links: flags.show_links ? profile.links : [],
  };
}
