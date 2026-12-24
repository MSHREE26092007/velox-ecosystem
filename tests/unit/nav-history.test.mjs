// Unit tests for the in-site history behind the Back buttons. Run with: npm run test:unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavTracker } from '../../src/lib/site/nav-history.ts';

/** A stand-in for the browser window: a history whose push and replace the router calls, and a popstate event. */
function fakeWindow({ navigation } = {}) {
  const handlers = {};
  return {
    history: { pushState() {}, replaceState() {} },
    addEventListener(type, handler) { handlers[type] = handler; },
    navigation,
    popstate() { handlers.popstate?.(); },
  };
}

/** A tracker watching a fake window, with helpers for the router's moves. */
function setup(options) {
  const win = fakeWindow(options);
  const tracker = createNavTracker();
  tracker.watch(win);
  return {
    tracker,
    win,
    open: (path) => tracker.note(path),
    push: (path) => { win.history.pushState({}, '', path); tracker.note(path); },
    replace: (path) => { win.history.replaceState({}, '', path); tracker.note(path); },
    back: (path) => { win.popstate(); tracker.note(path); },
  };
}

test('the first page of the site has nothing to go back to', () => {
  const { tracker, open } = setup();
  open('/dashboard');
  assert.equal(tracker.canGoBack(), false);
});

test('a page reached by a link can go back', () => {
  const { tracker, open, push } = setup();
  open('/dashboard');
  push('/shop');
  assert.equal(tracker.canGoBack(), true);
});

test('going back to the first page leaves nothing to go back to', () => {
  const { tracker, open, push, back } = setup();
  open('/dashboard');
  push('/shop');
  back('/dashboard');
  assert.equal(tracker.canGoBack(), false);
});

test('a link followed after going back can go back again', () => {
  const { tracker, open, push, back } = setup();
  open('/dashboard');
  push('/shop');
  back('/dashboard');
  push('/directory');
  assert.equal(tracker.canGoBack(), true);
});

test('a redirect replaces the page instead of adding one', () => {
  const { tracker, open, replace } = setup();
  open('/admin/encode');
  replace('/onboarding');
  assert.equal(tracker.canGoBack(), false);
});

test('where the browser keeps its own history (the Navigation API), it decides', () => {
  const first = setup({ navigation: { currentEntry: { index: 0 } } });
  first.open('/dashboard');
  first.push('/shop');
  assert.equal(first.tracker.canGoBack(), false);
  const later = setup({ navigation: { currentEntry: { index: 3 } } });
  later.open('/c/someone');
  assert.equal(later.tracker.canGoBack(), true);
});

test('listeners hear about each page view', () => {
  const { tracker, open, push } = setup();
  let heard = 0;
  const stop = tracker.subscribe(() => { heard += 1; });
  open('/dashboard');
  push('/shop');
  stop();
  push('/terms');
  assert.equal(heard, 2);
});
