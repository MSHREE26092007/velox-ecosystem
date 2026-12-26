import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canUnlockTheme,
  computeReliabilityPct,
  evaluateBadges,
  lookupCityCoords,
  xpToLevel,
} from '../../src/lib/experience/gamification.ts';
import {
  buildGreetingMessage,
  checkBusinessAnniversary,
  computeCountdown,
  getTodaysFestival,
} from '../../src/lib/experience/greetings.ts';

test('greetings calendar detects festivals and builds personalized messages', () => {
  const ny = getTodaysFestival(new Date('2026-01-01T06:00:00Z'));
  assert.equal(ny?.name, 'New Year');
  const msg = buildGreetingMessage({ name: 'Aarav', occasion: 'birthday', senderBusiness: 'Velox' });
  assert.match(msg, /Happy Birthday, Aarav/);
});

test('anniversary detector activates within ±3 days and computes years accurately', () => {
  const active = checkBusinessAnniversary('2022-12-26', false, new Date('2026-12-26T06:00:00Z'));
  assert.equal(active.active, true);
  assert.equal(active.years, 4);

  const inactive = checkBusinessAnniversary('2022-03-10', false, new Date('2026-12-26T06:00:00Z'));
  assert.equal(inactive.active, false);

  const forced = checkBusinessAnniversary('2022-03-10', true, new Date('2026-12-26T06:00:00Z'));
  assert.equal(forced.active, true);
});

test('countdown calculator handles future and expired targets', () => {
  const now = Date.UTC(2026, 11, 26, 0, 0, 0);
  const fut = computeCountdown(new Date(now + 90_061_000).toISOString(), now);
  assert.equal(fut.expired, false);
  assert.equal(fut.days, 1);
  assert.equal(fut.hours, 1);
  assert.equal(fut.minutes, 1);

  assert.equal(computeCountdown(new Date(now - 5000).toISOString(), now).expired, true);
});

test('XP leveling, badge evaluation, unlockable themes, reliability & city coords work accurately', () => {
  const lvl = xpToLevel(200);
  assert.equal(lvl.level, 3);
  assert.equal(lvl.pct, 0);

  const badges = evaluateBadges({
    handshakes: 2,
    leads: 12,
    stories: 3,
    verifiedBusiness: true,
    acceptedQuotes: 1,
    appreciations: 0,
    globePins: 4,
    milestones: 3,
    referrals: 0,
    xp: 550,
  });
  assert.equal(badges.filter((b) => b.unlocked).length, 8);
  assert.equal(canUnlockTheme('ocean', 200), false);
  assert.equal(canUnlockTheme('ocean', 260), true);
  assert.equal(computeReliabilityPct(['kept', 'kept', 'kept', 'missed', 'open']), 75);
  assert.equal(lookupCityCoords('Chennai')?.country, 'India');
  assert.equal(lookupCityCoords('Atlantis'), null);
});
