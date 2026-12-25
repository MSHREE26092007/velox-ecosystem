// Unit tests for the 3D tap sound's player. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTapSound } from '../../src/lib/home3d/tap-sound.ts';

/** A sound device that takes `delay` ms to start, and answers only then. */
function device(delay) {
  return class {
    state = 'suspended';
    currentTime = 0;
    resume() {
      return new Promise((resolve) => setTimeout(() => {
        this.state = 'running';
        resolve();
      }, delay));
    }
  };
}

test('turning sound on also works when the device is slow to start, as with Bluetooth earphones', async () => {
  globalThis.window = { AudioContext: device(900) };
  globalThis.AudioContext = window.AudioContext;
  assert.equal(await createTapSound().unlock(), true);
});

test('a browser without sound gets none', () => {
  globalThis.window = {};
  assert.equal(createTapSound(), null);
});
