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
    line: 'Opt-in GPS pin sharing, continuous live tracking with arrival badges, an interactive client pin map and multi-stop Google Maps routing.',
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
    line: 'Speak notes in English (IN), Tamil, Hindi, Telugu, Kannada or Malayalam right after tapping a card — auto-saved privately to Supabase.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'vault',
    title: 'Encrypted Government ID Vault',
    line: 'Lock Aadhaar, PAN, Passport, Driving License & GST cards behind AES-256-GCM encryption. Visitors must request access and wait for your approval.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'security',
    title: 'NFC-Only Gate & Password Lock',
    line: 'Keep profiles locked against direct Chrome URL browsing, verify NTAG 424 DNA CMAC signatures, and protect NTAG 216 cards with founder-only write passwords.',
    badge: 'NEW',
    hasStillWebp: true,
  },
  {
    id: 'standee',
    title: 'QR Standees, Passport & 3D Globe',
    line: 'Generate print-ready A5/A4 Card & UPI standees, share your cinematic Digital Business Passport, earn XP badges and explore your 3D globe.',
    badge: 'NEW',
    hasStillWebp: true,
  },
];
