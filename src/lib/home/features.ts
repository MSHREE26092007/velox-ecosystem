// The features the home page's 3D story walks through, in order.
// The 3D phone shows one screen per feature, keyed by its id, and a smooth 3D workflow plays under each chapter.

export type FeatureId =
  | 'contact'
  | 'catalog'
  | 'leads'
  | 'pay'
  | 'workspace'
  | 'search'
  | 'location'
  | 'network'
  | 'notes'
  | 'vault'
  | 'security'
  | 'standee';

export type HomeFeature = {
  id: FeatureId;
  title: string;
  line: string;
  badge?: string;
  hasStillWebp?: boolean;
};

export const HOME_FEATURES: readonly HomeFeature[] = [
  {
    id: 'contact',
    title: 'One tap, full introduction',
    line: 'Tap the card on any phone to open your profile, save your contact, call, email or WhatsApp you. No app needed.',
    hasStillWebp: true,
  },
  {
    id: 'catalog',
    title: 'Catalogs & product photos',
    line: 'Share your catalog PDF and a product list with photos and prices. Visitors can build a quote and send it to you.',
    hasStillWebp: true,
  },
  {
    id: 'leads',
    title: 'Receive their details too',
    line: 'People you meet can send back their name, phone, email and brochure. It lands in your leads inbox.',
    hasStillWebp: true,
  },
  {
    id: 'pay',
    title: 'Instant UPI & Velox Pay wallets',
    line: 'Tap your QR code to launch GPay, PhonePe, Paytm or any installed UPI app directly, or run prepaid NFC event wallets.',
    hasStillWebp: true,
  },
  {
    id: 'workspace',
    title: 'Your own private workspace',
    line: 'Your leads, contacts and payments are kept apart from every other member’s, and you can download a full copy any time.',
    hasStillWebp: true,
  },
  {
    id: 'search',
    title: 'Search & A–Z Connections',
    line: 'Organize everyone you tap into Friends, Clients, Customers & Founders with instant A–Z typeahead search.',
    hasStillWebp: true,
  },
  {
    id: 'location',
    title: 'Live Location & Multi-Stop Routes',
    line: 'Share your live location when you choose to, see your clients on a map, and plan a route with several stops.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'network',
    title: 'Velox Network & Direct Messages',
    line: 'A built-in mini LinkedIn feed with hiring posts, showcases, GPS check-ins, notification bell and 1-on-1 DMs.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'notes',
    title: 'Voice-Typed Meeting Notes',
    line: 'Speak your notes in English, Tamil, Hindi, Telugu, Kannada or Malayalam after a meeting. They save privately as you go.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'vault',
    title: 'Encrypted Government ID Vault',
    line: 'Keep Aadhaar, PAN, passport, licence and GST papers encrypted. Nobody sees one until you approve their request.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'security',
    title: 'NFC-Only Gate & Password Lock',
    line: 'Show your profile only to people who tap the card, with a password that stops anyone writing over it.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'standee',
    title: 'QR Standees, Passport & 3D Globe',
    line: 'Print A5 or A4 QR stands for your card and UPI, and share a digital business passport with your badges.',
    badge: 'NEW',
    hasStillWebp: true,
  },
];
