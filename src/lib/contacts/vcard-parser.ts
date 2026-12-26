export interface ParsedVCard {
  full_name: string;
  company: string | null;
  role: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  notes: string | null;
}

function unescapeVCardValue(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

/**
 * Unfolds RFC 6350 folded lines and extracts contact fields from one or more vCard blocks.
 * Zero external dependencies — usable in both browser and server routes.
 */
export function parseVCards(vcfText: string): ParsedVCard[] {
  const unfolded = vcfText.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const results: ParsedVCard[] = [];

  for (const block of blocks) {
    const endIdx = block.search(/END:VCARD/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);

    let fn = '';
    let nFallback = '';
    let company: string | null = null;
    let role: string | null = null;
    let phone: string | null = null;
    let email: string | null = null;
    let website: string | null = null;
    let notes: string | null = null;

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx <= 0) continue;
      const rawKey = line.slice(0, colonIdx).toUpperCase();
      const baseKey = rawKey.split(';')[0] ?? '';
      const val = unescapeVCardValue(line.slice(colonIdx + 1));
      if (!val) continue;

      if (baseKey === 'FN' && !fn) fn = val;
      else if (baseKey === 'N' && !nFallback) {
        const parts = val.split(';').map((p) => p.trim()).filter(Boolean);
        nFallback = parts.length >= 2 ? `${parts[1]} ${parts[0]}`.trim() : parts[0] ?? '';
      } else if (baseKey === 'ORG' && !company) company = val.split(';')[0]?.trim() || null;
      else if (baseKey === 'TITLE' && !role) role = val;
      else if (baseKey === 'TEL' && !phone) phone = val.replace(/[^\d+]/g, '') || val;
      else if (baseKey === 'EMAIL' && !email) email = val;
      else if (baseKey === 'URL' && !website) website = val;
      else if (baseKey === 'NOTE' && !notes) notes = val.slice(0, 500);
    }

    const full_name = (fn || nFallback).trim();
    if (!full_name) continue;
    results.push({ full_name, company, role, phone, email, website, notes });
  }

  return results;
}
