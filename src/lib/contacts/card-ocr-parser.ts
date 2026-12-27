// Pure offline business card text / QR vCard parser so Card Scanning works with zero external AI keys.

export type ParsedCardFields = {
  fullName: string;
  role: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  gstin: string;
  notes: string;
};

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/g;
const URL_RE = /(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,;]*)?/gi;
const GSTIN_RE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/i;
const ROLE_HINT_RE = /\b(founder|co-founder|ceo|cto|cfo|coo|director|manager|engineer|developer|designer|lead|head|partner|owner|architect|consultant|vp|president|proprietor|executive|sales|marketing|doctor|advocate|ca)\b/i;

function parseVCardText(raw: string): ParsedCardFields {
  const unfold = raw.replace(/\r?\n[ \t]/g, '');
  const get = (prefix: string) => {
    const line = unfold.split(/\r?\n/).find((l) => l.toUpperCase().startsWith(prefix));
    if (!line) return '';
    const idx = line.indexOf(':');
    return idx >= 0 ? line.slice(idx + 1).trim() : '';
  };
  return {
    fullName: get('FN'),
    role: get('TITLE'),
    company: get('ORG').split(';')[0] ?? '',
    phone: get('TEL'),
    email: get('EMAIL'),
    website: get('URL'),
    gstin: (unfold.match(GSTIN_RE)?.[0] ?? '').toUpperCase(),
    notes: get('NOTE'),
  };
}

export function parseBusinessCardText(rawInput: string): ParsedCardFields {
  const text = rawInput.trim();
  if (!text) {
    return { fullName: '', role: '', company: '', phone: '', email: '', website: '', gstin: '', notes: '' };
  }
  if (/BEGIN:VCARD/i.test(text)) {
    return parseVCardText(text);
  }

  const email = text.match(EMAIL_RE)?.[0] ?? '';
  const gstin = (text.match(GSTIN_RE)?.[0] ?? '').toUpperCase();

  // Pick strongest phone match (>= 10 digits)
  const phoneMatches = text.match(PHONE_RE) ?? [];
  const phone = phoneMatches.find((m) => m.replace(/\D/g, '').length >= 10)?.trim() ?? '';

  // Strip matched email before picking website so domains matching the email domain are still found
  const textWithoutEmail = email ? text.replace(email, ' ') : text;
  const urlMatches = textWithoutEmail.match(URL_RE) ?? [];
  const websiteRaw = urlMatches.find((u) => /\.[a-z]{2,}/i.test(u) && !/^\d/.test(u)) ?? '';
  const website = websiteRaw ? (/^https?:\/\//i.test(websiteRaw) ? websiteRaw : `https://${websiteRaw}`) : '';

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2)
    .filter((l) => {
      if (email && l.toLowerCase() === email.toLowerCase()) return false;
      if (websiteRaw && l.toLowerCase().includes(websiteRaw.toLowerCase()) && l.length <= websiteRaw.length + 10) return false;
      if (gstin && l.toUpperCase().includes(gstin) && l.length <= gstin.length + 8) return false;
      if (phone && l.replace(/\D/g, '') === phone.replace(/\D/g, '')) return false;
      return true;
    });

  const roleLineIdx = lines.findIndex((l) => ROLE_HINT_RE.test(l));
  const role = roleLineIdx >= 0 ? lines[roleLineIdx] : '';

  const fullName = lines.find((l, i) => i !== roleLineIdx && /^[A-Za-z][A-Za-z.\s'-]{1,48}$/.test(l) && l.split(/\s+/).length <= 4) ?? lines[0] ?? '';
  const company = lines.find((l, i) => l !== fullName && i !== roleLineIdx && !l.includes('@')) ?? '';

  return {
    fullName,
    role,
    company,
    phone,
    email,
    website,
    gstin,
    notes: text.slice(0, 500),
  };
}
