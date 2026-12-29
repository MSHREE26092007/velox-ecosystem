// Words and shortcuts on the screen a visitor sees right after tapping a card.

export type WelcomeShortcutId = 'save' | 'whatsapp' | 'call' | 'pay' | 'catalog';

export interface WelcomeShortcut {
  id: WelcomeShortcutId;
  label: string;
  href: string;
}

/** Sections of the card page that the shortcuts scroll to. */
export const PAY_SECTION_ID = 'upi-pay-heading';
export const CATALOG_SECTION_ID = 'catalog-heading';

const PHRASES: Record<WelcomeShortcutId, string> = {
  save: 'save my contact',
  whatsapp: 'chat on WhatsApp',
  call: 'call me',
  pay: 'pay by UPI',
  catalog: 'see what I offer',
};

/** What this card can really do, most useful first. Nothing is offered that the owner hasn't filled in. */
export function welcomeShortcuts(card: {
  slug: string;
  ownerName: string;
  phone?: string | null;
  whatsappDigits?: string | null;
  hasUpi: boolean;
  hasCatalog: boolean;
}): WelcomeShortcut[] {
  const phone = card.phone?.replace(/[^+\d]/g, '');
  const list: Array<WelcomeShortcut | null> = [
    { id: 'save', label: 'Save', href: `/c/${encodeURIComponent(card.slug)}/vcard` },
    card.whatsappDigits
      ? {
          id: 'whatsapp',
          label: 'WhatsApp',
          href: `https://wa.me/${card.whatsappDigits}?text=${encodeURIComponent(`Hi ${card.ownerName}, I just tapped your card.`)}`,
        }
      : null,
    phone ? { id: 'call', label: 'Call', href: `tel:${phone}` } : null,
    card.hasUpi ? { id: 'pay', label: 'Pay', href: `#${PAY_SECTION_ID}` } : null,
    card.hasCatalog ? { id: 'catalog', label: 'Catalog', href: `#${CATALOG_SECTION_ID}` } : null,
  ];
  return list.filter((item) => item !== null).slice(0, 4);
}

function sentence(shortcuts: WelcomeShortcut[]): string {
  const parts = shortcuts.map((item) => PHRASES[item.id]);
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}` : parts[0];
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}. It all starts here.`;
}

export function welcomeWords(input: {
  ownerName: string;
  shortcuts: WelcomeShortcut[];
  visitorName?: string | null;
  returning?: boolean;
  welcomeMessage?: string | null;
  anniversary?: { active: boolean; years: number };
}): { badge: string; title: string; message: string } {
  const { ownerName, shortcuts, visitorName, returning = false, anniversary } = input;

  let badge = returning ? 'Welcome back' : 'Nice to meet you';
  if (anniversary?.active) {
    badge =
      anniversary.years > 0
        ? `Celebrating ${anniversary.years} ${anniversary.years === 1 ? 'year' : 'years'}`
        : 'Celebrating our anniversary';
  }

  const title = returning
    ? `Good to see you again${visitorName ? `, ${visitorName}` : ''}`
    : `Hi${visitorName ? ` ${visitorName}` : ''}, I’m ${ownerName}`;

  const message =
    input.welcomeMessage?.trim() || (shortcuts.length > 0 ? sentence(shortcuts) : 'Tap View to open my card.');

  return { badge, title, message };
}
