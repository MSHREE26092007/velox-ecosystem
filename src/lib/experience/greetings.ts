// Pure Indian festival calendar, anniversary detector, and countdown formatter (#55, #66, #76, #79).

export interface FestivalEntry {
  mmdd: string;
  name: string;
  greeting: string;
}

export const INDIAN_FESTIVALS: FestivalEntry[] = [
  { mmdd: '01-01', name: 'New Year', greeting: 'Wishing you a bold, prosperous New Year!' },
  { mmdd: '01-14', name: 'Pongal / Makar Sankranti', greeting: 'Warm wishes for harvest abundance and joy!' },
  { mmdd: '01-26', name: 'Republic Day', greeting: 'Proud Republic Day wishes to you and your team!' },
  { mmdd: '03-14', name: 'Holi', greeting: 'Wishing you a vibrant and joyful Holi!' },
  { mmdd: '04-14', name: 'Tamil New Year / Vishu', greeting: 'Happy New Year! Wishing success and harmony!' },
  { mmdd: '08-15', name: 'Independence Day', greeting: 'Happy Independence Day! Building India forward together.' },
  { mmdd: '09-05', name: 'Onam', greeting: 'Warm Onam greetings filled with prosperity!' },
  { mmdd: '10-20', name: 'Navratri / Dussehra', greeting: 'Wishing victory, strength, and growth this festive season!' },
  { mmdd: '11-01', name: 'Diwali Season', greeting: 'Wishing light, prosperity, and new milestones this Diwali!' },
  { mmdd: '12-25', name: 'Christmas', greeting: 'Warm Christmas wishes to you and your family!' },
];

export function todayMmDdIst(now = new Date()): string {
  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return `${mm}-${dd}`;
}

export function getTodaysFestival(now = new Date()): FestivalEntry | null {
  const key = todayMmDdIst(now);
  return INDIAN_FESTIVALS.find((f) => f.mmdd === key) ?? null;
}

export function buildGreetingMessage(params: {
  name: string;
  occasion: 'birthday' | 'anniversary' | 'festival';
  senderBusiness: string;
  customMessage?: string | null;
  festivalName?: string | null;
}): string {
  if (params.customMessage?.trim()) return params.customMessage.trim();
  if (params.occasion === 'birthday') {
    return `Happy Birthday, ${params.name}! Wishing you an inspiring year ahead from ${params.senderBusiness}.`;
  }
  if (params.occasion === 'anniversary') {
    return `Happy Anniversary, ${params.name}! Celebrating your milestones with warm wishes from ${params.senderBusiness}.`;
  }
  return `Warm ${params.festivalName || 'festive'} greetings, ${params.name}! Wishing you growth and success — ${params.senderBusiness}.`;
}

export function checkBusinessAnniversary(
  foundedOnIso: string | null | undefined,
  override = false,
  now = new Date()
): { active: boolean; years: number } {
  if (!foundedOnIso) return { active: override, years: 0 };
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(foundedOnIso.trim());
  if (!match) return { active: override, years: 0 };
  const fYear = Number(match[1]);
  const fMonth = Number(match[2]);
  const fDay = Number(match[3]);

  const ist = new Date(now.getTime() + 330 * 60 * 1000);
  const cYear = ist.getUTCFullYear();
  const years = Math.max(0, cYear - fYear);

  const anniv = Date.UTC(cYear, fMonth - 1, fDay);
  const today = Date.UTC(cYear, ist.getUTCMonth(), ist.getUTCDate());
  const diffDays = Math.abs(Math.round((today - anniv) / (24 * 60 * 60 * 1000)));
  return { active: override || (years >= 1 && diffDays <= 3), years };
}

export function computeCountdown(targetIso: string, nowMs = Date.now()): {
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    expired: false,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}
