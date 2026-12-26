export type CardLang = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml';

export interface CardLabels {
  call: string;
  email: string;
  whatsapp: string;
  saveContact: string;
  connectBack: string;
  catalog: string;
  payUpi: string;
  bookMeeting: string;
}

const LABELS: Record<CardLang, CardLabels> = {
  en: {
    call: 'Call',
    email: 'Email',
    whatsapp: 'WhatsApp',
    saveContact: 'Save Contact',
    connectBack: 'Connect Back',
    catalog: 'Products & Catalog',
    payUpi: 'Pay via UPI',
    bookMeeting: 'Book Meeting',
  },
  hi: {
    call: 'कॉल करें',
    email: 'ईमेल',
    whatsapp: 'व्हाट्सऐप',
    saveContact: 'कॉन्टैक्ट सेव करें',
    connectBack: 'जुड़ें',
    catalog: 'उत्पाद और कैटलॉग',
    payUpi: 'UPI से भुगतान',
    bookMeeting: 'मीटिंग बुक करें',
  },
  ta: {
    call: 'அழைக்க',
    email: 'மின்னஞ்சல்',
    whatsapp: 'வாட்ஸ்அப்',
    saveContact: 'தொடர்பைச் சேமி',
    connectBack: 'இணைக்கவும்',
    catalog: 'தயாரிப்புகள்',
    payUpi: 'UPI பணம்',
    bookMeeting: 'சந்திப்பு பதிவு',
  },
  te: {
    call: 'కాల్ చేయండి',
    email: 'ఇమెయిల్',
    whatsapp: 'వాట్సాప్',
    saveContact: 'కాంటాక్ట్ సేవ్',
    connectBack: 'కనెక్ట్ అవ్వండి',
    catalog: 'ఉత్పత్తులు',
    payUpi: 'UPI చెల్లింపు',
    bookMeeting: 'మీటింగ్ బుక్',
  },
  kn: {
    call: 'ಕರೆ ಮಾಡಿ',
    email: 'ಇಮೇಲ್',
    whatsapp: 'ವಾಟ್ಸಾಪ್',
    saveContact: 'ಸಂಪರ್ಕ ಉಳಿಸಿ',
    connectBack: 'ಸಂಪರ್ಕಿಸಿ',
    catalog: 'ಉತ್ಪನ್ನಗಳು',
    payUpi: 'UPI ಪಾವತಿ',
    bookMeeting: 'ಭೇಟಿ ಕಾಯ್ದಿರಿಸಿ',
  },
  ml: {
    call: 'വിളിക്കുക',
    email: 'ഇമെയിൽ',
    whatsapp: 'വാട്ട്‌സ്ആപ്പ്',
    saveContact: 'സേവ് ചെയ്യുക',
    connectBack: 'ബന്ധപ്പെടുക',
    catalog: 'ഉൽപ്പന്നങ്ങൾ',
    payUpi: 'UPI പേയ്‌മെന്റ്',
    bookMeeting: 'മീറ്റിംഗ് ബുക്ക്',
  },
};

export function detectCardLang(acceptLanguageHeader: string | null | undefined): CardLang {
  if (!acceptLanguageHeader) return 'en';
  const tags = acceptLanguageHeader.toLowerCase().split(',').map((p) => p.split(';')[0]?.trim().slice(0, 2));
  for (const tag of tags) {
    if (tag && tag in LABELS) return tag as CardLang;
  }
  return 'en';
}

export function getCardLabels(lang: CardLang): CardLabels {
  return LABELS[lang] ?? LABELS.en;
}
