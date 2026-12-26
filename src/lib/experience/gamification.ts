// Pure gamification engine: XP -> Level, 10 achievement badges, unlockable themes,
// promise reliability scoring, and globe city coordinates (#62, #81, #84, #85, #87, #90).

export interface BadgeStats {
  handshakes: number;
  leads: number;
  stories: number;
  verifiedBusiness: boolean;
  acceptedQuotes: number;
  appreciations: number;
  globePins: number;
  milestones: number;
  referrals: number;
  xp: number;
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  tier: 'bronze' | 'silver' | 'gold' | 'obsidian';
  unlocked: boolean;
}

export function xpToLevel(xp: number): { level: number; currentXp: number; nextLevelXp: number; pct: number } {
  const safe = Math.max(0, Math.floor(xp));
  const level = Math.floor(Math.sqrt(safe / 50)) + 1;
  const floorXp = 50 * (level - 1) * (level - 1);
  const nextXp = 50 * level * level;
  const span = Math.max(1, nextXp - floorXp);
  return {
    level,
    currentXp: safe - floorXp,
    nextLevelXp: nextXp - floorXp,
    pct: Math.min(100, Math.round(((safe - floorXp) / span) * 100)),
  };
}

export function evaluateBadges(stats: BadgeStats): AchievementBadge[] {
  return [
    { id: 'first_handshake', title: 'First Handshake', description: 'Seal your first mutual digital handshake.', tier: 'bronze', unlocked: stats.handshakes >= 1 },
    { id: 'trusted_identity', title: 'Verified Identity', description: 'Earn business or GST verification badge.', tier: 'gold', unlocked: stats.verifiedBusiness },
    { id: 'storyteller', title: 'Brand Storyteller', description: 'Publish 3+ interactive intro story chapters.', tier: 'silver', unlocked: stats.stories >= 3 },
    { id: 'connector_10', title: 'Master Connector', description: 'Capture 10+ networking connections.', tier: 'silver', unlocked: stats.leads >= 10 },
    { id: 'closer', title: 'Deal Closer', description: 'Get your first quotation accepted online.', tier: 'gold', unlocked: stats.acceptedQuotes >= 1 },
    { id: 'crowd_favorite', title: 'Appreciated Brand', description: 'Receive 3+ approved customer appreciations.', tier: 'silver', unlocked: stats.appreciations >= 3 },
    { id: 'globe_trotter', title: 'Global Footprint', description: 'Pin 3+ cities on your 3D Business Globe.', tier: 'gold', unlocked: stats.globePins >= 3 },
    { id: 'ambassador', title: 'Velox Ambassador', description: 'Generate 1+ successful referral event.', tier: 'silver', unlocked: stats.referrals >= 1 },
    { id: 'legacy_builder', title: 'Legacy Builder', description: 'Document 3+ journey milestones.', tier: 'obsidian', unlocked: stats.milestones >= 3 },
    { id: 'gold_patron', title: 'Gold Patron', description: 'Reach 500+ networking XP.', tier: 'obsidian', unlocked: stats.xp >= 500 },
  ];
}

export interface UnlockableTheme {
  id: 'emerald' | 'gold' | 'obsidian' | 'ocean' | 'light';
  label: string;
  requiredXp: number;
  accent: string;
}

export const UNLOCKABLE_THEMES: UnlockableTheme[] = [
  { id: 'emerald', label: 'Midnight Emerald', requiredXp: 0, accent: '#10b981' },
  { id: 'gold', label: 'Royal Black & Gold', requiredXp: 0, accent: '#f59e0b' },
  { id: 'obsidian', label: 'Stealth Obsidian', requiredXp: 100, accent: '#a1a1aa' },
  { id: 'ocean', label: 'Imperial Sapphire', requiredXp: 250, accent: '#38bdf8' },
  { id: 'light', label: 'Champagne Daylight', requiredXp: 500, accent: '#eab308' },
];

export function canUnlockTheme(themeId: string, xp: number): boolean {
  const theme = UNLOCKABLE_THEMES.find((t) => t.id === themeId);
  return Boolean(theme && xp >= theme.requiredXp);
}

export function computeReliabilityPct(statuses: string[]): number {
  const closed = statuses.filter((s) => s === 'kept' || s === 'missed');
  if (closed.length === 0) return 100;
  const kept = closed.filter((s) => s === 'kept').length;
  return Math.round((kept / closed.length) * 100);
}

const CITY_COORDS: Record<string, { lat: number; lng: number; country: string }> = {
  chennai: { lat: 13.0827, lng: 80.2707, country: 'India' },
  bengaluru: { lat: 12.9716, lng: 77.5946, country: 'India' },
  bangalore: { lat: 12.9716, lng: 77.5946, country: 'India' },
  mumbai: { lat: 19.076, lng: 72.8777, country: 'India' },
  delhi: { lat: 28.6139, lng: 77.209, country: 'India' },
  hyderabad: { lat: 17.385, lng: 78.4867, country: 'India' },
  pune: { lat: 18.5204, lng: 73.8567, country: 'India' },
  kolkata: { lat: 22.5726, lng: 88.3639, country: 'India' },
  coimbatore: { lat: 11.0168, lng: 76.9558, country: 'India' },
  ahmedabad: { lat: 23.0225, lng: 72.5714, country: 'India' },
  dubai: { lat: 25.2048, lng: 55.2708, country: 'UAE' },
  singapore: { lat: 1.3521, lng: 103.8198, country: 'Singapore' },
  london: { lat: 51.5074, lng: -0.1278, country: 'UK' },
  'new york': { lat: 40.7128, lng: -74.006, country: 'USA' },
  'san francisco': { lat: 37.7749, lng: -122.4194, country: 'USA' },
  tokyo: { lat: 35.6762, lng: 139.6503, country: 'Japan' },
  sydney: { lat: -33.8688, lng: 151.2093, country: 'Australia' },
};

export function lookupCityCoords(city: string): { lat: number; lng: number; country: string } | null {
  const key = city.trim().toLowerCase();
  if (key in CITY_COORDS) return CITY_COORDS[key];
  const hit = Object.keys(CITY_COORDS).find((k) => key.includes(k));
  return hit ? CITY_COORDS[hit] : null;
}
