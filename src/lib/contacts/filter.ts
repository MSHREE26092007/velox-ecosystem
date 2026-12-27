// Pure A->Z contact filtering, category helpers, and prefix-first ranking.
// Zero @/ imports so Node unit tests import it directly.

export type ContactCategory = 'friend' | 'client' | 'customer' | 'founder' | 'other';

export const CONTACT_CATEGORIES: Array<{ id: ContactCategory; label: string; plural: string }> = [
  { id: 'friend', label: 'Friend', plural: 'Friends' },
  { id: 'client', label: 'Client', plural: 'Clients' },
  { id: 'customer', label: 'Customer', plural: 'Customers' },
  { id: 'founder', label: 'Founder', plural: 'Founders' },
  { id: 'other', label: 'Other', plural: 'Other' },
];

export function normalizeCategory(raw: unknown): ContactCategory {
  if (raw === 'friend' || raw === 'client' || raw === 'customer' || raw === 'founder' || raw === 'other') {
    return raw;
  }
  return 'client';
}

export function categoryLabel(category: ContactCategory): string {
  return CONTACT_CATEGORIES.find((c) => c.id === category)?.label ?? 'Client';
}

export interface SearchableConnection {
  id: string;
  name: string;
  company: string | null;
  jobTitle: string | null;
  phone: string | null;
  email: string | null;
  websiteUrl: string | null;
  location: string | null;
  slug: string | null;
  notes: string | null;
  category: ContactCategory;
  source: 'saved' | 'lead' | 'handshake';
  createdAt: string;
}

/**
 * Ranks matches prefix-first (typing "A" shows every name starting with "A" first in A-Z order,
 * then names/companies containing "A") and supports category filtering + single-letter A-Z filter.
 */
export function filterAndRankConnections<T extends { name: string; company?: string | null; phone?: string | null; email?: string | null; category: ContactCategory }>(
  items: T[],
  options: { query?: string; category?: 'all' | ContactCategory; letter?: string } = {}
): T[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const cat = options.category ?? 'all';
  const letter = (options.letter ?? '').trim().toUpperCase();

  const filtered = items.filter((item) => {
    if (cat !== 'all' && item.category !== cat) return false;
    if (letter && letter !== 'ALL') {
      const first = item.name.trim().charAt(0).toUpperCase();
      if (letter === '#') {
        if (/^[A-Z]$/.test(first)) return false;
      } else if (first !== letter) {
        return false;
      }
    }
    if (!q) return true;
    const hay = [item.name, item.company ?? '', item.phone ?? '', item.email ?? ''].join(' ').toLowerCase();
    return hay.includes(q);
  });

  return filtered.sort((a, b) => {
    if (q) {
      const aName = a.name.trim().toLowerCase();
      const bName = b.name.trim().toLowerCase();
      const aPrefix = aName.startsWith(q) ? 0 : 1;
      const bPrefix = bName.startsWith(q) ? 0 : 1;
      if (aPrefix !== bPrefix) return aPrefix - bPrefix;

      const aWord = aName.split(/\s+/).some((w) => w.startsWith(q)) ? 0 : 1;
      const bWord = bName.split(/\s+/).some((w) => w.startsWith(q)) ? 0 : 1;
      if (aWord !== bWord) return aWord - bWord;
    }
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });
}

export function getAvailableLetters(items: Array<{ name: string }>): string[] {
  const set = new Set<string>();
  for (const item of items) {
    const ch = item.name.trim().charAt(0).toUpperCase();
    if (/^[A-Z]$/.test(ch)) set.add(ch);
    else if (ch) set.add('#');
  }
  return Array.from(set).sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)));
}

/**
 * Merges saved contacts, NFC tap leads, and digital handshakes for one signed-in member
 * into one deduplicated, searchable list without hiding anything.
 */
export function mergeMemberConnections(params: {
  saved: SearchableConnection[];
  leads: SearchableConnection[];
  handshakes: SearchableConnection[];
}): SearchableConnection[] {
  const out: SearchableConnection[] = [];
  const seenSlugs = new Set<string>();
  const seenPhones = new Set<string>();
  const seenEmails = new Set<string>();
  const seenNames = new Set<string>();

  for (const group of [params.saved, params.leads, params.handshakes]) {
    for (const item of group) {
      const cleanName = item.name.trim().toLowerCase();
      if (!cleanName) continue;
      const slugKey =
        item.slug && !item.slug.startsWith('vcf-') && !item.slug.startsWith('hs-') && !item.slug.startsWith('conn-')
          ? item.slug.trim().toLowerCase()
          : '';
      const phoneKey = (item.phone ?? '').replace(/[^\d]/g, '').slice(-10);
      const emailKey = (item.email ?? '').trim().toLowerCase();

      const isDup =
        (slugKey && seenSlugs.has(slugKey)) ||
        (phoneKey.length === 10 && seenPhones.has(phoneKey)) ||
        (emailKey && seenEmails.has(emailKey)) ||
        (!slugKey && phoneKey.length < 10 && !emailKey && seenNames.has(cleanName));
      if (isDup) continue;

      if (slugKey) seenSlugs.add(slugKey);
      if (phoneKey.length === 10) seenPhones.add(phoneKey);
      if (emailKey) seenEmails.add(emailKey);
      seenNames.add(cleanName);
      out.push(item);
    }
  }

  return out.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}
