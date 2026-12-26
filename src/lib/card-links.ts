// The links a member adds to their card: multiple websites, social media, Google Drive files/folders,
// online stores, payment pages, maps and reviews, booking pages, apps and documents.
// Each link is stored as { label, url }; its kind (and logo) is worked out from the URL and label.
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
  | 'drive'
  | 'folder'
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
  drive: 'Google Drive',
  folder: 'Catalog Folder',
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
  ['drive', ['drive.google.com', 'docs.google.com']],
  ['document', ['dropbox.com', 'onedrive.live.com', '1drv.ms', 'sharepoint.com', 'notion.site', 'scribd.com', 'issuu.com']],
];

const LABEL_RULES: Array<[CardLinkKind, RegExp]> = [
  ['folder', /\bfolders?\b|\bcatalog\s+folder\b|\bdrive\s+folder\b/i],
  ['drive', /\bgoogle\s*drive\b|\bgdrive\b|\bdrive\b/i],
  ['instagram', /\binstagram\b|\binsta\b|\big\b/i],
  ['linkedin', /\blinkedin\b/i],
  ['facebook', /\bfacebook\b|\bfb\b/i],
  ['youtube', /\byoutube\b|\byt\b|\bvideo\b|\bchannel\b/i],
  ['whatsapp', /\bwhatsapp\b|\bwa\b/i],
  ['x', /\btwitter\b|\bx\s*\(twitter\)/i],
  ['telegram', /\btelegram\b/i],
  ['threads', /\bthreads\b/i],
  ['pinterest', /\bpinterest\b/i],
  ['snapchat', /\bsnapchat\b|\bsnap\b/i],
  ['github', /\bgithub\b|\bgit\b/i],
  ['review', /\breviews?\b|\brating\b/i],
  ['maps', /\bmaps?\b|\blocation\b|\bdirections?\b|\baddress\b/i],
  ['payment', /\bpay(?:ment|ments|online)?\b|\brazorpay\b|\bstripe\b|\bpaypal\b|\bupi\b/i],
  ['food', /\bzomato\b|\bswiggy\b|\bfood\b|\bmenu\b/i],
  ['store', /\bstore\b|\bshop\b|\bamazon\b|\bflipkart\b|\bmeesho\b|\bindiamart\b|\bproducts?\b|\bcatalog\s+store\b/i],
  ['booking', /\bbook\b|\bbooking\b|\bmeeting\b|\bcall\b|\bcalendar\b|\bcalendly\b|\bappointment\b/i],
  ['app', /\bplay\s*store\b|\bapp\s*store\b|\bdownload\s*app\b|\bget\s+the\s+app\b|\bapp\b/i],
  ['music', /\bspotify\b|\bmusic\b|\bpodcast\b|\bsong\b|\baudio\b/i],
  ['document', /\bpdf\b|\bbrochure\b|\bprice\s*list\b|\bcatalog(?:ue)?\b|\bdocument\b|\bdeck\b|\bpresentation\b|\bmenu\s*pdf\b/i],
  ['website', /\bwebsite\b|\bsite\b|\bportal\b|\bweb\b/i],
];

const DOCUMENT_PATH = /\.(pdf|docx?|pptx?|xlsx?|csv|png|jpe?g|webp)$/i;
const FOLDER_PATH = /(\/drive\/(?:u\/\d+\/)?folders\/|\/folders\/|dropbox\.com\/sh\/|onedrive\.live\.com.*\/folder|sharepoint\.com.*:f:)/i;

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
}

function hostMatches(host: string, rule: string): boolean {
  return host === rule || host.endsWith(`.${rule}`);
}

/** True when the URL points to a Google Drive / Dropbox / OneDrive / SharePoint folder. */
export function isFolderUrl(rawUrl: string): boolean {
  try {
    const url = new URL(normalizeLinkUrl(rawUrl));
    return FOLDER_PATH.test(`${hostOf(url)}${url.pathname}${url.search}`);
  } catch {
    return false;
  }
}

/** True when the URL points to Google Drive or Google Docs. */
export function isGoogleDriveUrl(rawUrl: string): boolean {
  try {
    const host = hostOf(new URL(normalizeLinkUrl(rawUrl)));
    return hostMatches(host, 'drive.google.com') || hostMatches(host, 'docs.google.com');
  } catch {
    return false;
  }
}

/** True when the label represents an extra website (e.g. "Website 2", "Website - Store", "Site"). */
export function isWebsiteLabel(label: string): boolean {
  return /^\s*(website|web\s*site|site)\b/i.test(label);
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

  // Shared folders (Google Drive folder, Dropbox folder, OneDrive folder, SharePoint folder)
  if (FOLDER_PATH.test(`${host}${path}${url.search}`)) return 'folder';

  for (const [kind, hosts] of HOST_RULES) {
    if (hosts.some((rule) => hostMatches(host, rule))) return kind;
  }
  // Files uploaded to the card (and any other link straight to a PDF or picture).
  if (DOCUMENT_PATH.test(path)) return 'document';
  return 'website';
}

/** Detects the best logo/kind using the URL first, falling back to the button label text when helpful. */
export function detectLinkKindFromLabelAndUrl(label: string, rawUrl: string): CardLinkKind {
  const normalized = normalizeLinkUrl(rawUrl);
  const fromUrl = detectLinkKind(normalized);
  if (fromUrl !== 'website') return fromUrl;
  const trimmedLabel = label.trim();
  if (trimmedLabel) {
    for (const [kind, pattern] of LABEL_RULES) {
      if (pattern.test(trimmedLabel)) return kind;
    }
  }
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

export interface LinkPreset {
  label: string;
  placeholder: string;
  kind: CardLinkKind;
}

/** Ready-made branded buttons for the card editor's "Add a link" grid. */
export const LINK_PRESETS: LinkPreset[] = [
  { label: 'Website', placeholder: 'yourproduct.com', kind: 'website' },
  { label: 'Google Drive', placeholder: 'drive.google.com/file/d/…', kind: 'drive' },
  { label: 'Catalog Folder', placeholder: 'drive.google.com/drive/folders/…', kind: 'folder' },
  { label: 'Online store', placeholder: 'yourstore.com or amazon.in/…', kind: 'store' },
  { label: 'Instagram', placeholder: 'instagram.com/yourbrand', kind: 'instagram' },
  { label: 'LinkedIn', placeholder: 'linkedin.com/in/yourname', kind: 'linkedin' },
  { label: 'Facebook', placeholder: 'facebook.com/yourpage', kind: 'facebook' },
  { label: 'YouTube', placeholder: 'youtube.com/@yourchannel', kind: 'youtube' },
  { label: 'WhatsApp', placeholder: 'wa.me/919876543210', kind: 'whatsapp' },
  { label: 'X (Twitter)', placeholder: 'x.com/yourname', kind: 'x' },
  { label: 'Telegram', placeholder: 't.me/yourname', kind: 'telegram' },
  { label: 'GitHub', placeholder: 'github.com/yourname', kind: 'github' },
  { label: 'Find us on the map', placeholder: 'Google Maps share link', kind: 'maps' },
  { label: 'Review us on Google', placeholder: 'g.page/r/…/review', kind: 'review' },
  { label: 'Pay online', placeholder: 'razorpay.me/@yourname', kind: 'payment' },
  { label: 'Book a meeting', placeholder: 'calendly.com/yourname', kind: 'booking' },
  { label: 'Order food', placeholder: 'zomato.com or swiggy.com link', kind: 'food' },
  { label: 'Get the app', placeholder: 'play.google.com/store/apps/…', kind: 'app' },
  { label: 'Listen', placeholder: 'open.spotify.com/…', kind: 'music' },
  { label: 'Document', placeholder: 'PDF, brochure or Dropbox link', kind: 'document' },
];
