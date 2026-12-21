import { extractSocialHandle, buildVeloxCardUrl, normalizePhoneForWhatsApp } from '@/lib/validators/velox';
import type { VendorProfile } from '@/types/velox';

// A card's details as a contact file (vCard 3.0), which iPhone and Android contacts apps open
// directly: "Save contact" on the card page downloads it from /c/<slug>/vcard.

/** Escapes text for a vCard value (backslash, newline, comma, semicolon). */
function escapeText(value: string): string {
  return value
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** Web addresses only, with no characters that would break the line. */
function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString().replace(/[\r\n]/g, '') : null;
  } catch {
    return null;
  }
}

function dialable(value: string): string {
  return value.replace(/[^+\d]/g, '');
}

/** Most links kept in the contact besides the website, card page and social profiles. */
const EXTRA_LINKS_IN_CONTACT = 4;

export function buildVCard(profile: VendorProfile): string {
  const name = profile.full_name.trim();
  const parts = name.split(/\s+/);
  const family = parts.length > 1 ? parts[parts.length - 1] : '';
  const given = parts.length > 1 ? parts.slice(0, -1).join(' ') : name;

  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${escapeText(family)};${escapeText(given)};;;`, `FN:${escapeText(name)}`];
  if (profile.business_name?.trim()) lines.push(`ORG:${escapeText(profile.business_name)}`);
  if (profile.job_title?.trim()) lines.push(`TITLE:${escapeText(profile.job_title)}`);

  const phone = profile.phone ? dialable(profile.phone) : '';
  if (phone.replace(/\D/g, '').length >= 6) lines.push(`TEL;TYPE=CELL,VOICE:${phone}`);
  if (profile.whatsapp_number) {
    const whatsapp = normalizePhoneForWhatsApp(profile.whatsapp_number);
    if (whatsapp.length >= 10 && whatsapp !== normalizePhoneForWhatsApp(profile.phone ?? '')) {
      lines.push(`TEL;TYPE=CELL:+${whatsapp}`);
    }
  }
  if (profile.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET,WORK:${escapeText(profile.email)}`);
  if (profile.location?.trim()) lines.push(`ADR;TYPE=WORK:;;${escapeText(profile.location)};;;;`);

  const urls: string[] = [];
  const addUrl = (value: string | null | undefined) => {
    const url = safeUrl(value);
    if (url && !urls.includes(url)) urls.push(url);
  };
  addUrl(profile.website_url);
  addUrl(buildVeloxCardUrl(profile.slug));
  if (profile.linkedin_handle?.trim()) {
    addUrl(`https://www.linkedin.com/in/${encodeURIComponent(extractSocialHandle(profile.linkedin_handle, 'linkedin'))}`);
  }
  if (profile.instagram_handle?.trim()) {
    addUrl(`https://www.instagram.com/${encodeURIComponent(extractSocialHandle(profile.instagram_handle, 'instagram'))}/`);
  }
  for (const link of (profile.links ?? []).slice(0, EXTRA_LINKS_IN_CONTACT)) addUrl(link.url);
  urls.forEach((url, index) => lines.push(index === 0 && profile.website_url ? `URL;TYPE=WORK:${url}` : `URL:${url}`));

  const note = [profile.bio?.trim(), `Velox Connect card: ${buildVeloxCardUrl(profile.slug)}`].filter(Boolean).join('\n\n');
  lines.push(`NOTE:${escapeText(note)}`);
  lines.push('END:VCARD');
  return `${lines.join('\r\n')}\r\n`;
}
