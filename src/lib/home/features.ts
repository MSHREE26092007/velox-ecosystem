// The six features the home page's story walks through, in order.
// The 3D phone shows one screen per feature, keyed by its id.

export type FeatureId = 'contact' | 'catalog' | 'leads' | 'pay' | 'workspace' | 'search';

export type HomeFeature = { id: FeatureId; title: string; line: string };

export const HOME_FEATURES: readonly HomeFeature[] = [
  {
    id: 'contact',
    title: 'One tap, full introduction',
    line: 'Tap the card on any phone to open your profile, save your contact, call, email or WhatsApp you. No app needed.',
  },
  {
    id: 'catalog',
    title: 'Catalogs & product photos',
    line: 'Share your catalog PDF and a product list with photos and prices. Visitors can build a quote and send it to you.',
  },
  {
    id: 'leads',
    title: 'Receive their details too',
    line: 'People you meet can send back their name, phone, email and brochure. It lands in your leads inbox.',
  },
  {
    id: 'pay',
    title: 'Velox Pay wallets',
    line: 'Issue prepaid NFC wallet cards for events and stalls, top them up and take payments with the POS screen.',
  },
  {
    id: 'workspace',
    title: 'Your own private workspace',
    line: 'Your leads, contacts and payments are kept apart from every other member’s, and you can download a full copy any time.',
  },
  {
    id: 'search',
    title: 'Search everything',
    line: 'Find founders in the directory and search your own leads, saved contacts, products and payments in one box.',
  },
];
