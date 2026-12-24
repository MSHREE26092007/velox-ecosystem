// Answers buyers get in more than one place. Each is true of Velox Connect today.

export type Question = { q: string; a: string };

export const NEEDS_NO_APP: Question = {
  q: 'Does the person I share with need an app?',
  a: 'No. Your card page opens in their phone’s browser, and Save Contact adds you to their contacts.',
};

export const WORKS_ON_PHONES: Question = {
  q: 'Does it work with iPhone and Android?',
  a: 'Tapping works on iPhone XS and newer, and on Android phones with NFC switched on. Any phone can open a card page from its QR code or link.',
};

export const LOST_CARD: Question = {
  q: 'What if I lose my card?',
  a: 'Switch it off in your dashboard, so it stops opening your page. You can link a new card in its place, and your page stays the same.',
};
