// The links a member adds to their card: social media, online stores, payment pages, maps and
// reviews, booking pages, apps and documents. Each link is stored as { label, url }; its kind
// (and so its icon) is worked out from the address whenever the card is shown.
//
// This file is used in the browser and on the server, so it imports nothing from either side.

export interface CardLink {
  label: string;
  url: string;
}

export type CardLinkKind =
  | 'facebook'
  | 'instagram'
  | 'x'
  | 'youtube'
  | 'linkedin'
  | 'whatsapp'
  | 'telegram'
  | 'threads'
  | 'pinterest'
  | 'snapchat'
  | 'github'
  | 'review'
  | 'maps'
  | 'payment'
  | 'store'
  | 'food'
  | 'booking'
  | 'app'
  | 'music'
  | 'document'
  | 'website';

export const MAX_CARD_LINKS = 20;
export const MAX_LINK_LABEL = 40;
export const MAX_LINK_URL = 500;

/** The name shown for each kind, used as the label when the member leaves it empty. */
export const LINK_KIND_NAMES: Record<CardLinkKind, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  x: 'X (Twitter)',
  youtube: 'YouTube',
  linkedin: 'LinkedIn',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  threads: 'Threads',
  pinterest: 'Pinterest',
  snapchat: 'Snapchat',
  github: 'GitHub',
  review: 'Review us on Google',
  maps: 'Find us on the map',
  payment: 'Pay online',
  store: 'Online store',
  food: 'Order food',
  booking: 'Book a meeting',
  app: 'Get the app',
  music: 'Listen',
  document: 'Document',
  website: 'Website',
};

// Hosts are matched without "www." and "m.", and a rule also matches its subdomains.
const HOST_RULES: Array<[CardLinkKind, string[]]> = [
  ['facebook', ['facebook.com', 'fb.com', 'fb.me', 'fb.watch']],
  ['instagram', ['instagram.com', 'instagr.am']],
  ['x', ['x.com', 'twitter.com']],
  ['youtube', ['youtube.com', 'youtu.be']],
  ['linkedin', ['linkedin.com', 'lnkd.in']],
  ['whatsapp', ['wa.me', 'whatsapp.com']],
  ['telegram', ['t.me', 'telegram.me', 'telegram.org']],
  ['threads', ['threads.net', 'threads.com']],
  ['pinterest', ['pinterest.com', 'pinterest.co.in', 'pin.it']],
  ['snapchat', ['snapchat.com']],
  ['github', ['github.com']],
  ['maps', ['maps.app.goo.gl', 'maps.google.com', 'maps.apple.com', 'g.page']],
  [
    'payment',
    [
      'razorpay.me',
      'rzp.io',
      'pages.razorpay.com',
      'paypal.me',
      'paypal.com',
      'instamojo.com',
      'imjo.in',
      'buy.stripe.com',
      'payments.cashfree.com',
      'cashfree.com',
      'pmny.in',
      'payu.in',
      'paytm.me',
      'phon.pe',
    ],
  ],
  [
    'store',
    [
      'amazon.in',
      'amazon.com',
      'amzn.to',
      'amzn.in',
      'amzn.eu',
      'flipkart.com',
      'fkrt.it',
      'meesho.com',
      'myshopify.com',
      'shop.app',
      'etsy.com',
      'indiamart.com',
      'tradeindia.com',
      'myntra.com',
      'ajio.com',
      'nykaa.com',
      'jiomart.com',
      'mydukaan.io',
      'dukaan.app',
    ],
  ],
  ['food', ['zomato.com', 'swiggy.com']],
  ['booking', ['calendly.com', 'cal.com', 'zcal.co', 'topmate.io', 'koalendar.com', 'tidycal.com']],
  ['app', ['play.google.com', 'apps.apple.com']],
  ['music', ['spotify.com', 'music.apple.com', 'soundcloud.com', 'jiosaavn.com', 'gaana.com']],
  [
    'document',
    ['drive.google.com', 'docs.google.com', 'dropbox.com', 'onedrive.live.com', '1drv.ms', 'sharepoint.com', 'notion.site', 'scribd.com', 'issuu.com'],
  ],
];

const DOCUMENT_PATH = /\.(pdf|docx?|pptx?|xlsx?|csv|png|jpe?g|webp)$/i;

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
}

function hostMatches(host: string, rule: string): boolean {
  return host === rule || host.endsWith(`.${rule}`);
}

/** What a link is, from its address: drives the icon on the card. */
export function detectLinkKind(rawUrl: string): CardLinkKind {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return 'website';
  }
  const host = hostOf(url);
  const path = url.pathname.toLowerCase();

  // Google review links: g.page/r/<id>/review and search.google.com/local/writereview.
  if ((hostMatches(host, 'g.page') && path.includes('/review')) || path.includes('writereview')) return 'review';
  // Google Maps pages live on google.com and goo.gl too.
  if ((host === 'google.com' || /^google\.[a-z.]+$/.test(host)) && path.startsWith('/maps')) return 'maps';
  if (host === 'goo.gl' && path.startsWith('/maps')) return 'maps';

  for (const [kind, hosts] of HOST_RULES) {
    if (hosts.some((rule) => hostMatches(host, rule))) return kind;
  }
  // Files uploaded to the card (and any other link straight to a PDF or picture).
  if (DOCUMENT_PATH.test(path)) return 'document';
  return 'website';
}

const UPLOADED_FILE_PATH = /\/storage\/v1\/object\/public\/[^/]+\/(?:.+\/)?files\/(?:[0-9a-f-]{36}-)?([^/]+)$/i;

/** "facebook.com/shreetraders", or a shared file's name, for showing under a link's name. */
export function displayLinkAddress(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const file = url.pathname.match(UPLOADED_FILE_PATH);
    if (file) return decodeURIComponent(file[1]);
    const path = url.pathname === '/' ? '' : decodeURIComponent(url.pathname).replace(/\/+$/, '');
    const text = `${hostOf(url)}${path}`;
    return text.length > 48 ? `${text.slice(0, 47)}…` : text;
  } catch {
    return rawUrl;
  }
}

/** Accepts "facebook.com/page" as https://facebook.com/page. */
export function normalizeLinkUrl(raw: string): string {
  const value = raw.trim();
  if (!value) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  if (/^[^\s/]+\.[^\s/]{2,}/.test(value)) return `https://${value.replace(/^\/+/, '')}`;
  return value;
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Reads the links column defensively: anything that is not a list of {label, url} is skipped. */
export function readCardLinks(value: unknown): CardLink[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is CardLink =>
        Boolean(item) && typeof item === 'object' && typeof item.label === 'string' && typeof item.url === 'string'
    )
    .filter((item) => isHttpUrl(item.url))
    .slice(0, MAX_CARD_LINKS)
    .map((item) => ({ label: item.label, url: item.url }));
}

/** Ready-made rows for the card editor's "Add a link" buttons. */
export const LINK_PRESETS: Array<{ label: string; placeholder: string }> = [
  { label: 'Facebook', placeholder: 'facebook.com/yourpage' },
  { label: 'YouTube', placeholder: 'youtube.com/@yourchannel' },
  { label: 'X (Twitter)', placeholder: 'x.com/yourname' },
  { label: 'Telegram', placeholder: 't.me/yourname' },
  { label: 'Find us on the map', placeholder: 'Google Maps share link' },
  { label: 'Review us on Google', placeholder: 'g.page/r/…/review' },
  { label: 'Online store', placeholder: 'yourstore.com' },
  { label: 'Pay online', placeholder: 'razorpay.me/@yourname' },
  { label: 'Book a meeting', placeholder: 'calendly.com/yourname' },
  { label: 'Document', placeholder: 'Google Drive or Dropbox link' },
];
