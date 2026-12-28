export type SignatureTheme = 'emerald' | 'gold' | 'minimal';
export type SignatureQrSize = 72 | 88 | 104;

export interface EmailSignatureInput {
  fullName: string;
  role?: string;
  business?: string;
  phone?: string;
  email?: string;
  cardUrl: string;
  qrImageUrl: string;
  theme?: SignatureTheme;
  qrSize?: SignatureQrSize;
  showRole?: boolean;
  showBusiness?: boolean;
  showPhone?: boolean;
  showEmail?: boolean;
  showCardLink?: boolean;
  showQr?: boolean;
}

const THEME_PALETTES: Record<
  SignatureTheme,
  {
    cardBg: string;
    cardBorder: string;
    accent: string;
    name: string;
    role: string;
    business: string;
    meta: string;
    link: string;
    muted: string;
    qrBg: string;
    qrBorder: string;
    dividerWidth: string;
  }
> = {
  emerald: {
    cardBg: '#ffffff',
    cardBorder: '#e4e4e7',
    accent: '#10b981',
    name: '#09090b',
    role: '#047857',
    business: '#3f3f46',
    meta: '#52525b',
    link: '#059669',
    muted: '#71717a',
    qrBg: '#ffffff',
    qrBorder: '#e4e4e7',
    dividerWidth: '3px',
  },
  gold: {
    cardBg: '#09090b',
    cardBorder: '#27272a',
    accent: '#f59e0b',
    name: '#fafafa',
    role: '#fbbf24',
    business: '#e4e4e7',
    meta: '#d4d4d8',
    link: '#fbbf24',
    muted: '#a1a1aa',
    qrBg: '#ffffff',
    qrBorder: '#f59e0b',
    dividerWidth: '3px',
  },
  minimal: {
    cardBg: 'transparent',
    cardBorder: 'transparent',
    accent: '#d4d4d8',
    name: '#111827',
    role: '#374151',
    business: '#4b5563',
    meta: '#4b5563',
    link: '#111827',
    muted: '#6b7280',
    qrBg: '#ffffff',
    qrBorder: '#d1d5db',
    dividerWidth: '2px',
  },
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function safeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeTelHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return `tel:${hasPlus ? '+' : ''}${digits}`;
}

export function safeEmailAddress(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned || /[\r\n\s<>":]/.test(cleaned)) return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return '';
  return cleaned;
}

export function displayCardUrl(cardUrl: string): string {
  return cardUrl.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function buildEmailQrImageUrl(siteOrigin: string, slug: string): string {
  const cleanOrigin = siteOrigin.trim().replace(/\/+$/, '');
  const cleanSlug = slug.trim().toLowerCase();
  return `${cleanOrigin}/api/qr/${cleanSlug}.png`;
}

function normalizeQrSize(size: number | undefined): SignatureQrSize {
  if (size === 72 || size === 104) return size;
  return 88;
}

function cleanText(raw: string | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Generates email-client-safe nested-table HTML with strictly inline styles.
 * Never embeds base64 data URIs or inline SVGs so Gmail, Outlook, and Apple Mail
 * render the QR code cleanly from our public HTTPS PNG endpoint.
 */
export function buildEmailSignatureHtml(input: EmailSignatureInput): string {
  const theme: SignatureTheme = input.theme && input.theme in THEME_PALETTES ? input.theme : 'emerald';
  const palette = THEME_PALETTES[theme];
  const qrSize = normalizeQrSize(input.qrSize);

  const fullName = cleanText(input.fullName) || 'Velox Connect Member';
  const role = (input.showRole ?? true) ? cleanText(input.role) : '';
  const business = (input.showBusiness ?? true) ? cleanText(input.business) : '';
  const phone = (input.showPhone ?? true) ? cleanText(input.phone) : '';
  const email = (input.showEmail ?? false) ? safeEmailAddress(input.email ?? '') : '';

  const safeCardUrl = safeHttpUrl(input.cardUrl);
  const safeQrUrl = safeHttpUrl(input.qrImageUrl);
  const showCardLink = (input.showCardLink ?? true) && Boolean(safeCardUrl);
  const showQr = (input.showQr ?? true) && Boolean(safeQrUrl);

  const telHref = phone ? normalizeTelHref(phone) : '';
  const cardLabel = safeCardUrl ? displayCardUrl(safeCardUrl) : '';

  const titleParts: string[] = [];
  if (role) {
    titleParts.push(
      `<span style="color:${palette.role};font-weight:600;">${escapeHtml(role)}</span>`
    );
  }
  if (business) {
    titleParts.push(
      `<span style="color:${palette.business};font-weight:500;">${escapeHtml(business)}</span>`
    );
  }
  const roleLineHtml = titleParts.length
    ? `<div style="margin:2px 0 0 0;font-size:13px;line-height:18px;color:${palette.business};">${titleParts.join(
        `<span style="color:${palette.muted};"> &middot; </span>`
      )}</div>`
    : '';

  const metaRows: string[] = [];
  if (phone) {
    const phoneHtml = telHref
      ? `<a href="${escapeHtml(telHref)}" style="color:${palette.meta};text-decoration:none;font-weight:500;">${escapeHtml(phone)}</a>`
      : `<span style="color:${palette.meta};">${escapeHtml(phone)}</span>`;
    metaRows.push(
      `<tr><td style="padding:2px 0 0 0;font-size:12px;line-height:17px;color:${palette.muted};font-family:Arial,Helvetica,sans-serif;"><span style="color:${palette.muted};font-weight:600;">P:</span>&nbsp;${phoneHtml}</td></tr>`
    );
  }
  if (email) {
    metaRows.push(
      `<tr><td style="padding:2px 0 0 0;font-size:12px;line-height:17px;color:${palette.muted};font-family:Arial,Helvetica,sans-serif;"><span style="color:${palette.muted};font-weight:600;">E:</span>&nbsp;<a href="mailto:${escapeHtml(email)}" style="color:${palette.meta};text-decoration:none;">${escapeHtml(email)}</a></td></tr>`
    );
  }
  if (showCardLink) {
    metaRows.push(
      `<tr><td style="padding:4px 0 0 0;font-size:12px;line-height:17px;font-family:Arial,Helvetica,sans-serif;"><a href="${escapeHtml(safeCardUrl)}" target="_blank" rel="noopener noreferrer" style="color:${palette.link};text-decoration:underline;font-weight:600;">${escapeHtml(cardLabel)}</a></td></tr>`
    );
  }

  const metaTableHtml = metaRows.length
    ? `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="margin-top:8px;border-collapse:collapse;">${metaRows.join('')}</table>`
    : '';

  const qrAlt = `QR code for ${fullName}'s digital business card`;
  const qrImgHtml = `<img src="${escapeHtml(safeQrUrl)}" width="${qrSize}" height="${qrSize}" alt="${escapeHtml(qrAlt)}" style="display:block;border:0;outline:none;text-decoration:none;width:${qrSize}px;height:${qrSize}px;" />`;
  const qrCellContent = safeCardUrl
    ? `<a href="${escapeHtml(safeCardUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;border:0;">${qrImgHtml}</a>`
    : qrImgHtml;

  const qrColumnHtml = showQr
    ? `<td valign="middle" style="padding:0 14px 0 0;vertical-align:middle;">` +
      `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:separate;background-color:${palette.qrBg};border:1px solid ${palette.qrBorder};border-radius:8px;">` +
      `<tr><td style="padding:6px;background-color:${palette.qrBg};border-radius:8px;line-height:0;">${qrCellContent}</td></tr>` +
      `</table>` +
      `<div style="margin:4px 0 0 0;font-size:9px;line-height:11px;letter-spacing:0.6px;text-transform:uppercase;color:${palette.muted};text-align:center;font-family:Arial,Helvetica,sans-serif;">Scan Card</div>` +
      `</td>`
    : '';

  const outerPadding = theme === 'minimal' ? '4px 0' : '14px 16px';
  const outerBorder =
    theme === 'minimal'
      ? 'border:0;'
      : `border:1px solid ${palette.cardBorder};border-radius:12px;background-color:${palette.cardBg};`;

  const brandLineHtml = showCardLink
    ? `<div style="margin:8px 0 0 0;font-size:10px;line-height:13px;letter-spacing:0.5px;text-transform:uppercase;color:${palette.muted};font-family:Arial,Helvetica,sans-serif;">Digital card via <a href="${escapeHtml(safeCardUrl)}" target="_blank" rel="noopener noreferrer" style="color:${palette.muted};text-decoration:none;font-weight:700;">Velox Connect</a></div>`
    : '';

  return [
    `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:separate;font-family:Arial,Helvetica,sans-serif;max-width:480px;${outerBorder}">`,
    `<tr>`,
    `<td style="padding:${outerPadding};">`,
    `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;">`,
    `<tr>`,
    qrColumnHtml,
    `<td valign="middle" style="vertical-align:middle;border-left:${palette.dividerWidth} solid ${palette.accent};padding:2px 0 2px 14px;font-family:Arial,Helvetica,sans-serif;">`,
    `<div style="margin:0;font-size:16px;line-height:21px;font-weight:700;color:${palette.name};">${escapeHtml(fullName)}</div>`,
    roleLineHtml,
    metaTableHtml,
    brandLineHtml,
    `</td>`,
    `</tr>`,
    `</table>`,
    `</td>`,
    `</tr>`,
    `</table>`,
  ].join('');
}

export function buildEmailSignatureText(input: EmailSignatureInput): string {
  const fullName = cleanText(input.fullName) || 'Velox Connect Member';
  const role = (input.showRole ?? true) ? cleanText(input.role) : '';
  const business = (input.showBusiness ?? true) ? cleanText(input.business) : '';
  const phone = (input.showPhone ?? true) ? cleanText(input.phone) : '';
  const email = (input.showEmail ?? false) ? safeEmailAddress(input.email ?? '') : '';
  const safeCardUrl = safeHttpUrl(input.cardUrl);
  const showCardLink = (input.showCardLink ?? true) && Boolean(safeCardUrl);

  const lines: string[] = [fullName];
  const roleBusiness = [role, business].filter(Boolean).join(' · ');
  if (roleBusiness) lines.push(roleBusiness);
  if (phone) lines.push(`Phone: ${phone}`);
  if (email) lines.push(`Email: ${email}`);
  if (showCardLink) lines.push(`Digital Card: ${safeCardUrl}`);
  return lines.join('\n');
}
