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

export interface LatLngPoint {
  id: string;
  lat: number;
  lng: number;
}

/** Builds a Google Maps multi-stop driving route URL for up to 5 stops. */
export function buildGoogleMapsMultiStopRouteUrl(
  stops: Array<{ lat: number; lng: number }>,
  origin?: { lat: number; lng: number } | null,
): string | null {
  const valid = stops.filter((s) => isValidCoords(s.lat, s.lng)).slice(0, 6);
  if (valid.length === 0) return null;
  const destination = valid[valid.length - 1];
  const waypoints = valid.slice(0, -1);
  const params = new URLSearchParams({ api: '1' });
  if (origin && isValidCoords(origin.lat, origin.lng)) {
    params.set('origin', `${roundCoord(origin.lat)},${roundCoord(origin.lng)}`);
  }
  params.set('destination', `${roundCoord(destination.lat)},${roundCoord(destination.lng)}`);
  if (waypoints.length > 0) {
    params.set(
      'waypoints',
      waypoints.map((w) => `${roundCoord(w.lat)},${roundCoord(w.lng)}`).join('|'),
    );
  }
  params.set('travelmode', 'driving');
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Projects lat/lng pins onto normalized 10..90% x/y coordinates for a clean relative pin map. */
export function projectPinsToPercent(
  points: LatLngPoint[],
): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>();
  const valid = points.filter((p) => isValidCoords(p.lat, p.lng));
  if (valid.length === 0) return result;
  if (valid.length === 1) {
    result.set(valid[0].id, { x: 50, y: 50 });
    return result;
  }
  let minLat = valid[0].lat;
  let maxLat = valid[0].lat;
  let minLng = valid[0].lng;
  let maxLng = valid[0].lng;
  for (const p of valid) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const latSpan = Math.max(maxLat - minLat, 0.002);
  const lngSpan = Math.max(maxLng - minLng, 0.002);
  for (const p of valid) {
    const x = maxLng === minLng ? 50 : 12 + ((p.lng - minLng) / lngSpan) * 76;
    const y = maxLat === minLat ? 50 : 14 + (1 - (p.lat - minLat) / latSpan) * 72;
    result.set(p.id, {
      x: Math.round(Math.max(10, Math.min(90, x)) * 10) / 10,
      y: Math.round(Math.max(12, Math.min(88, y)) * 10) / 10,
    });
  }
  return result;
}

/** Ensures a deterministic ordered participant pair for unique 1-on-1 DM conversations. */
export function canonicalConversationPair(a: string, b: string): [string, string] | null {
  const x = a.trim();
  const y = b.trim();
  if (!x || !y || x === y) return null;
  return x < y ? [x, y] : [y, x];
}

export function formatSpeedKmh(speedMps: number | null | undefined): string | null {
  if (typeof speedMps !== 'number' || !Number.isFinite(speedMps) || speedMps < 0.3) return null;
  return `${Math.round(speedMps * 3.6)} km/h`;
}
