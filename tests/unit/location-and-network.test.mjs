import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAppleMapsUrl,
  buildGoogleMapsMultiStopRouteUrl,
  buildGoogleMapsUrl,
  buildOsmEmbedUrl,
  buildWhatsAppLocationShareUrl,
  canonicalConversationPair,
  computeExpiryIso,
  distanceKm,
  formatDistanceLabel,
  formatSpeedKmh,
  isLocationActive,
  isValidCoords,
  NETWORK_POST_TYPES,
  projectPinsToPercent,
} from '../../src/lib/location/geo.ts';

test('isValidCoords validates latitude/longitude bounds and rejects bad inputs', () => {
  assert.equal(isValidCoords(13.0827, 80.2707), true);
  assert.equal(isValidCoords(-90, 180), true);
  assert.equal(isValidCoords(90, -180), true);
  assert.equal(isValidCoords(91, 80), false);
  assert.equal(isValidCoords(13, 181), false);
  assert.equal(isValidCoords(Number.NaN, 80), false);
  assert.equal(isValidCoords('13.08', '80.27'), false);
  assert.equal(isValidCoords(null, null), false);
});

test('map URL builders produce safe, accurate Google, Apple, OSM, and WhatsApp links', () => {
  const gUrl = buildGoogleMapsUrl(13.0826802, 80.2707184);
  assert.equal(gUrl, 'https://www.google.com/maps?q=13.08268,80.270718');

  const aUrl = buildAppleMapsUrl(13.0827, 80.2707, 'Client Office');
  assert.match(aUrl, /^https:\/\/maps\.apple\.com\/\?ll=13\.0827,80\.2707&q=Client%20Office$/);

  const osm = buildOsmEmbedUrl(13.0827, 80.2707);
  assert.match(osm, /^https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=/);
  assert.match(osm, /marker=13\.0827%2C80\.2707$/);

  const wa = buildWhatsAppLocationShareUrl({
    senderName: 'Arun',
    label: 'Meeting Spot',
    shareUrl: 'https://velox-connect.vercel.app/loc/abc123',
    mapsUrl: gUrl,
    note: 'Gate 2',
  });
  assert.match(wa, /^https:\/\/wa\.me\/\?text=/);
  assert.match(decodeURIComponent(wa), /Gate 2/);
  assert.match(decodeURIComponent(wa), /velox-connect\.vercel\.app\/loc\/abc123/);
});

test('distanceKm and formatDistanceLabel compute realistic Haversine distances', () => {
  assert.equal(distanceKm(13.0827, 80.2707, 13.0827, 80.2707), 0);
  // Chennai to Bengaluru ~ 290 km
  const km = distanceKm(13.0827, 80.2707, 12.9716, 77.5946);
  assert.ok(km > 280 && km < 305, `expected ~290 km, got ${km}`);
  assert.equal(formatDistanceLabel(0.42), '420 m away');
  assert.equal(formatDistanceLabel(3.26), '3.3 km away');
  assert.equal(formatDistanceLabel(km), `${Math.round(km)} km away`);
});

test('computeExpiryIso and isLocationActive enforce expiry and stop state', () => {
  const base = Date.UTC(2026, 11, 27, 5, 0, 0);
  assert.equal(computeExpiryIso('until_stopped', base), null);
  const exp1h = computeExpiryIso('1h', base);
  assert.equal(exp1h, new Date(base + 3_600_000).toISOString());

  assert.equal(isLocationActive({ is_active: false, expires_at: null }, base), false);
  assert.equal(isLocationActive({ is_active: true, expires_at: null }, base), true);
  assert.equal(isLocationActive({ is_active: true, expires_at: exp1h }, base + 1000), true);
  assert.equal(isLocationActive({ is_active: true, expires_at: exp1h }, base + 3_600_001), false);
});

test('NETWORK_POST_TYPES contains Mini LinkedIn categories including location_checkin', () => {
  assert.ok(NETWORK_POST_TYPES.includes('update'));
  assert.ok(NETWORK_POST_TYPES.includes('hiring'));
  assert.ok(NETWORK_POST_TYPES.includes('looking_for'));
  assert.ok(NETWORK_POST_TYPES.includes('location_checkin'));
});

test('multi-stop route builder, pin projection, speed format, and canonical DM pairs', () => {
  assert.equal(buildGoogleMapsMultiStopRouteUrl([]), null);
  const route = buildGoogleMapsMultiStopRouteUrl(
    [
      { lat: 13.08, lng: 80.27 },
      { lat: 13.01, lng: 80.22 },
      { lat: 12.97, lng: 80.24 },
    ],
    { lat: 13.1, lng: 80.28 },
  );
  assert.ok(route);
  assert.match(route, /origin=13\.1%2C80\.28/);
  assert.match(route, /destination=12\.97%2C80\.24/);
  assert.match(route, /waypoints=13\.08%2C80\.27%7C13\.01%2C80\.22/);

  const proj = projectPinsToPercent([
    { id: 'north', lat: 13.2, lng: 80.2 },
    { id: 'south', lat: 12.8, lng: 80.4 },
  ]);
  assert.ok(proj.get('north').y < proj.get('south').y);
  assert.ok(proj.get('north').x < proj.get('south').x);

  assert.equal(formatSpeedKmh(0.1), null);
  assert.equal(formatSpeedKmh(10), '36 km/h');

  assert.deepEqual(canonicalConversationPair('b', 'a'), ['a', 'b']);
  assert.deepEqual(canonicalConversationPair('a', 'b'), ['a', 'b']);
  assert.equal(canonicalConversationPair('same', 'same'), null);
});
