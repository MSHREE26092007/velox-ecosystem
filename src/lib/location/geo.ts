/**
 * Pure location & network helpers (zero framework or `@/` imports so Node unit tests import directly).
 */

export const LOCATION_EXPIRY_MINUTES = {
  '15m': 15,
  '1h': 60,
  '4h': 240,
  '24h': 1440,
  until_stopped: 0,
} as const;

export type LocationExpiryOption = keyof typeof LOCATION_EXPIRY_MINUTES;

export const NETWORK_POST_TYPES = [
  'update',
  'milestone',
  'hiring',
  'looking_for',
  'showcase',
  'location_checkin',
] as const;

export type NetworkPostType = (typeof NETWORK_POST_TYPES)[number];

export function isValidCoords(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function roundCoord(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${roundCoord(lat)},${roundCoord(lng)}`;
}

export function buildAppleMapsUrl(lat: number, lng: number, label?: string | null): string {
  const q = label?.trim() ? `&q=${encodeURIComponent(label.trim().slice(0, 60))}` : '';
  return `https://maps.apple.com/?ll=${roundCoord(lat)},${roundCoord(lng)}${q}`;
}

export function buildOsmEmbedUrl(lat: number, lng: number, delta = 0.008): string {
  const safeLat = Math.max(-85, Math.min(85, lat));
  const minLng = Math.max(-180, lng - delta);
  const maxLng = Math.min(180, lng + delta);
  const minLat = Math.max(-85, safeLat - delta * 0.7);
  const maxLat = Math.min(85, safeLat + delta * 0.7);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${roundCoord(minLng, 5)}%2C${roundCoord(minLat, 5)}%2C${roundCoord(maxLng, 5)}%2C${roundCoord(maxLat, 5)}&layer=mapnik&marker=${roundCoord(lat, 5)}%2C${roundCoord(lng, 5)}`;
}

export function buildWhatsAppLocationShareUrl(params: {
  senderName: string;
  label: string;
  shareUrl: string;
  mapsUrl: string;
  note?: string | null;
}): string {
  const lines = [
    `${params.senderName} shared a location (${params.label}):`,
    params.note?.trim() ? params.note.trim() : null,
    `Live card map: ${params.shareUrl}`,
    `Google Maps: ${params.mapsUrl}`,
  ].filter(Boolean);
  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function computeExpiryIso(option: LocationExpiryOption, nowMs = Date.now()): string | null {
  const mins = LOCATION_EXPIRY_MINUTES[option];
  if (!mins || mins <= 0) return null;
  return new Date(nowMs + mins * 60_000).toISOString();
}

export function isLocationActive(
  row: { is_active: boolean; expires_at: string | null },
  nowMs = Date.now(),
): boolean {
  if (!row.is_active) return false;
  if (!row.expires_at) return true;
  const exp = Date.parse(row.expires_at);
  return Number.isFinite(exp) && exp > nowMs;
}

export function formatDistanceLabel(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}
