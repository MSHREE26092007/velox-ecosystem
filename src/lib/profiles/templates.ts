export type ProfileTemplateId =
  | 'founder'
  | 'sales'
  | 'clinic'
  | 'real_estate'
  | 'agency'
  | 'retail'
  | 'creator';

export interface ProfileTemplate {
  id: ProfileTemplateId;
  label: string;
  tagline: string;
  primaryCta: string;
  recommendedSections: string[];
  accentTheme: 'emerald' | 'obsidian' | 'gold' | 'ocean' | 'light';
}

export const PROFILE_TEMPLATES: ProfileTemplate[] = [
  {
    id: 'founder',
    label: 'Founder & Executive',
    tagline: 'Pitch deck, investor booking, LinkedIn, verified GST badge.',
    primaryCta: 'Connect & Exchange Card',
    recommendedSections: ['Bio', 'Book Meeting', 'Smart Links', 'Catalog'],
    accentTheme: 'obsidian',
  },
  {
    id: 'sales',
    label: 'Sales & B2B Rep',
    tagline: 'Fast WhatsApp quote cart, GST invoices, instant lead capture.',
    primaryCta: 'Request Bulk Quote',
    recommendedSections: ['Catalog', 'Quote Cart', 'Book Meeting', 'UPI Pay'],
    accentTheme: 'emerald',
  },
  {
    id: 'clinic',
    label: 'Doctor & Clinic',
    tagline: 'OPD timing rules, IST consultation slots, UPI fee QR, location.',
    primaryCta: 'Book Consultation',
    recommendedSections: ['Book Meeting', 'Location', 'UPI Pay', 'Voice Greeting'],
    accentTheme: 'ocean',
  },
  {
    id: 'real_estate',
    label: 'Real Estate & Builder',
    tagline: 'Site brochures via Drive, virtual tours, WhatsApp inquiry flow.',
    primaryCta: 'Schedule Site Visit',
    recommendedSections: ['Drive Catalog', 'Book Meeting', 'WhatsApp', 'Links'],
    accentTheme: 'gold',
  },
  {
    id: 'agency',
    label: 'Agency & Consulting',
    tagline: 'Case study links, protected portfolio links, GST quotes.',
    primaryCta: 'Book Discovery Call',
    recommendedSections: ['Smart Links', 'Book Meeting', 'Quotes', 'LinkedIn'],
    accentTheme: 'obsidian',
  },
  {
    id: 'retail',
    label: 'Retail & Wholesale',
    tagline: 'Live catalog stock, smart discounts, ONDC export, UPI QR.',
    primaryCta: 'Order on WhatsApp',
    recommendedSections: ['Catalog', 'UPI Pay', 'Discounts', 'Location'],
    accentTheme: 'emerald',
  },
  {
    id: 'creator',
    label: 'Creator & Speaker',
    tagline: 'Social hub, press kit, event bookings, clean light theme option.',
    primaryCta: 'Collaborate',
    recommendedSections: ['Links', 'Book Meeting', 'Voice Greeting', 'UPI Pay'],
    accentTheme: 'light',
  },
];

export interface SmartProfileRule {
  id: string;
  label: string;
  banner_message: string;
  cta_label?: string;
  cta_url?: string;
  start_hour?: number; // 0-23 IST
  end_hour?: number; // 0-23 IST (exclusive)
  weekdays?: number[]; // 0=Sun..6=Sat
  active: boolean;
}

export function evaluateSmartRules(
  rules: SmartProfileRule[],
  now: Date = new Date()
): SmartProfileRule | null {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const hour = ist.getUTCHours();
  const weekday = ist.getUTCDay();

  for (const rule of rules) {
    if (!rule.active) continue;
    if (Array.isArray(rule.weekdays) && rule.weekdays.length > 0 && !rule.weekdays.includes(weekday)) {
      continue;
    }
    const hasStart = typeof rule.start_hour === 'number';
    const hasEnd = typeof rule.end_hour === 'number';
    if (hasStart && hasEnd) {
      if (rule.start_hour! <= rule.end_hour!) {
        if (hour < rule.start_hour! || hour >= rule.end_hour!) continue;
      } else {
        // Overnight window (e.g. 20:00 -> 08:00 IST)
        if (hour < rule.start_hour! && hour >= rule.end_hour!) continue;
      }
    }
    return rule;
  }
  return null;
}
