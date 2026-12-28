import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BG_HEIGHT,
  BG_WIDTH,
  MEETING_BG_DESIGNS,
  buildMeetingBgFilename,
  computeMeetingBgLayout,
  displayShortCardUrl,
  getMeetingBgDesign,
  normalizeBgText,
} from '../../src/lib/meeting-background.ts';

function rectsOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

test('canvas dimensions are strictly Full HD 1920x1080', () => {
  assert.equal(BG_WIDTH, 1920);
  assert.equal(BG_HEIGHT, 1080);
});

test('defines exactly 3 distinct designs with fallback safety', () => {
  assert.equal(MEETING_BG_DESIGNS.length, 3);
  const ids = new Set(MEETING_BG_DESIGNS.map((d) => d.id));
  assert.equal(ids.size, 3);
  assert.equal(getMeetingBgDesign('obsidian-gold').id, 'obsidian-gold');
  assert.equal(getMeetingBgDesign('emerald-studio').id, 'emerald-studio');
  assert.equal(getMeetingBgDesign('executive-light').isLight, true);
});

test('top-right and top-left layouts stay inside canvas bounds with zero overlap', () => {
  for (const corner of ['top-right', 'top-left']) {
    const layout = computeMeetingBgLayout(corner);

    // QR card sits inside the chosen top corner
    assert.ok(layout.qrCard.y >= 0 && layout.qrCard.y + layout.qrCard.height <= 360);
    if (corner === 'top-right') {
      assert.ok(layout.qrCard.x > BG_WIDTH / 2);
      assert.equal(layout.textAlign, 'left');
    } else {
      assert.ok(layout.qrCard.x + layout.qrCard.width < BG_WIDTH / 2);
      assert.equal(layout.textAlign, 'right');
    }

    // QR image fits cleanly inside QR card
    assert.ok(layout.qrImage.x > layout.qrCard.x);
    assert.ok(layout.qrImage.y > layout.qrCard.y);
    assert.ok(layout.qrImage.x + layout.qrImage.width < layout.qrCard.x + layout.qrCard.width);
    assert.ok(layout.qrImage.y + layout.qrImage.height < layout.qrCard.y + layout.qrCard.height);

    // Identity box stays in bounds and does not overlap QR card or speaker safe zone
    assert.ok(layout.identityBox.x >= 0 && layout.identityBox.x + layout.identityBox.width <= BG_WIDTH);
    assert.equal(rectsOverlap(layout.qrCard, layout.identityBox), false);
    assert.equal(rectsOverlap(layout.qrCard, layout.speakerSafeZone), false);
    assert.equal(rectsOverlap(layout.identityBox, layout.speakerSafeZone), false);
  }
});

test('buildMeetingBgFilename sanitizes slug and includes dimensions', () => {
  assert.equal(
    buildMeetingBgFilename('GoRobo Labs!', 'obsidian-gold'),
    'velox-meeting-bg-gorobo-labs-obsidian-gold-1920x1080.png'
  );
  assert.equal(
    buildMeetingBgFilename('   ', 'emerald-studio'),
    'velox-meeting-bg-card-emerald-studio-1920x1080.png'
  );
});

test('normalizeBgText and displayShortCardUrl tidy user strings cleanly', () => {
  assert.equal(normalizeBgText('  Asha   Nair  ', 20), 'Asha Nair');
  assert.equal(normalizeBgText('A very long executive title for testing truncation', 16), 'A very long exe…');
  assert.equal(displayShortCardUrl('https://velox-connect.vercel.app/c/gorobo/'), 'velox-connect.vercel.app/c/gorobo');
});
