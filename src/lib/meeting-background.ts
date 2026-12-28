export const BG_WIDTH = 1920;
export const BG_HEIGHT = 1080;

export type MeetingBgDesignId = 'obsidian-gold' | 'emerald-studio' | 'executive-light';
export type MeetingBgCorner = 'top-right' | 'top-left';

export interface MeetingBgInput {
  fullName: string;
  role?: string;
  business?: string;
  cardUrl: string;
  qrValue: string;
  design: MeetingBgDesignId;
  corner: MeetingBgCorner;
  showRole?: boolean;
  showBusiness?: boolean;
  showCardUrl?: boolean;
}

export interface MeetingBgDesignSpec {
  id: MeetingBgDesignId;
  label: string;
  desc: string;
  swatch: string;
  isLight: boolean;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  glowPrimary: string;
  glowSecondary: string;
  gridColor: string;
  accent: string;
  accentSoft: string;
  nameColor: string;
  roleColor: string;
  businessColor: string;
  mutedColor: string;
  badgeBg: string;
  badgeBorder: string;
  qrCardBg: string;
  qrCardBorder: string;
  qrCaptionColor: string;
  qrDark: string;
}

export const MEETING_BG_DESIGNS: MeetingBgDesignSpec[] = [
  {
    id: 'obsidian-gold',
    label: 'Obsidian Gold',
    desc: 'Velox black & brushed gold studio',
    swatch: 'bg-amber-400',
    isLight: false,
    bgStart: '#060608',
    bgMid: '#0d0c09',
    bgEnd: '#15120c',
    glowPrimary: 'rgba(245, 158, 11, 0.16)',
    glowSecondary: 'rgba(251, 191, 36, 0.08)',
    gridColor: 'rgba(251, 191, 36, 0.06)',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.35)',
    nameColor: '#fafafa',
    roleColor: '#fbbf24',
    businessColor: '#e4e4e7',
    mutedColor: '#a1a1aa',
    badgeBg: 'rgba(9, 9, 11, 0.72)',
    badgeBorder: 'rgba(251, 191, 36, 0.28)',
    qrCardBg: '#ffffff',
    qrCardBorder: 'rgba(251, 191, 36, 0.72)',
    qrCaptionColor: '#09090b',
    qrDark: '#09090b',
  },
  {
    id: 'emerald-studio',
    label: 'Emerald Studio',
    desc: 'Architectural slate & emerald glow',
    swatch: 'bg-emerald-500',
    isLight: false,
    bgStart: '#040a09',
    bgMid: '#081412',
    bgEnd: '#0b1c18',
    glowPrimary: 'rgba(16, 185, 129, 0.18)',
    glowSecondary: 'rgba(6, 182, 212, 0.10)',
    gridColor: 'rgba(52, 211, 153, 0.06)',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.35)',
    nameColor: '#f8fafc',
    roleColor: '#34d399',
    businessColor: '#cbd5e1',
    mutedColor: '#94a3b8',
    badgeBg: 'rgba(6, 18, 16, 0.74)',
    badgeBorder: 'rgba(52, 211, 153, 0.28)',
    qrCardBg: '#ffffff',
    qrCardBorder: 'rgba(52, 211, 153, 0.70)',
    qrCaptionColor: '#064e3b',
    qrDark: '#09090b',
  },
  {
    id: 'executive-light',
    label: 'Executive Daylight',
    desc: 'Bright minimal office aesthetic',
    swatch: 'bg-zinc-200',
    isLight: true,
    bgStart: '#f8fafc',
    bgMid: '#f1f5f9',
    bgEnd: '#e2e8f0',
    glowPrimary: 'rgba(16, 185, 129, 0.10)',
    glowSecondary: 'rgba(245, 158, 11, 0.09)',
    gridColor: 'rgba(15, 23, 42, 0.045)',
    accent: '#059669',
    accentSoft: 'rgba(5, 150, 105, 0.35)',
    nameColor: '#0f172a',
    roleColor: '#047857',
    businessColor: '#334155',
    mutedColor: '#64748b',
    badgeBg: 'rgba(255, 255, 255, 0.84)',
    badgeBorder: 'rgba(15, 23, 42, 0.10)',
    qrCardBg: '#ffffff',
    qrCardBorder: 'rgba(15, 23, 42, 0.14)',
    qrCaptionColor: '#0f172a',
    qrDark: '#0f172a',
  },
];

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MeetingBgLayout {
  marginX: number;
  marginY: number;
  qrCard: Rect;
  qrImage: Rect;
  identityBox: Rect;
  textAlign: 'left' | 'right';
  speakerSafeZone: Rect;
}

export function getMeetingBgDesign(id: MeetingBgDesignId): MeetingBgDesignSpec {
  return MEETING_BG_DESIGNS.find((item) => item.id === id) ?? MEETING_BG_DESIGNS[0];
}

export function normalizeBgText(raw: string | undefined, maxChars = 64): string {
  const collapsed = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxChars) return collapsed;
  return `${collapsed.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

export function displayShortCardUrl(url: string): string {
  return url.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function buildMeetingBgFilename(slug: string, design: MeetingBgDesignId): string {
  const safeSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'card';
  return `velox-meeting-bg-${safeSlug}-${design}-${BG_WIDTH}x${BG_HEIGHT}.png`;
}

/**
 * Pure geometry layout for a 1920x1080 virtual meeting backdrop.
 * Places the QR card cleanly in the selected top corner and anchors the member's
 * name, role, and business in the opposite top corner so neither block overlaps
 * the other or the central speaker head-and-shoulders safe zone.
 */
export function computeMeetingBgLayout(corner: MeetingBgCorner): MeetingBgLayout {
  const marginX = 72;
  const marginY = 64;
  const qrCardWidth = 236;
  const qrCardHeight = 282;
  const qrPadding = 20;
  const qrImageSize = qrCardWidth - qrPadding * 2; // 196px crisp scan size

  const identityWidth = 680;
  const identityHeight = 186;

  const qrCardX = corner === 'top-right' ? BG_WIDTH - marginX - qrCardWidth : marginX;
  const identityX = corner === 'top-right' ? marginX : BG_WIDTH - marginX - identityWidth;

  return {
    marginX,
    marginY,
    qrCard: {
      x: qrCardX,
      y: marginY,
      width: qrCardWidth,
      height: qrCardHeight,
    },
    qrImage: {
      x: qrCardX + qrPadding,
      y: marginY + qrPadding,
      width: qrImageSize,
      height: qrImageSize,
    },
    identityBox: {
      x: identityX,
      y: marginY,
      width: identityWidth,
      height: identityHeight,
    },
    textAlign: corner === 'top-right' ? 'left' : 'right',
    speakerSafeZone: {
      x: 610,
      y: 340,
      width: 700,
      height: 740,
    },
  };
}
