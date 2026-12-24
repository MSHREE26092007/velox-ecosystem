// Remembers the pages visited inside the site in this tab, so a Back button can return to the previous one rather than
// leave the site. An app installed on a phone's home screen has no browser back button, so this is the only way back.
//
// Where the browser keeps its own record of the tab's history (the Navigation API, in Chrome and on Android), that
// decides. Elsewhere (Safari, Firefox) each route change is recorded: one the router made with a push is a step forward,
// one from the browser's back or forward buttons (a popstate) is a step back when it returns to the previous page, and
// one made with a replace (a redirect) takes the current page's place.

type NavigationLike = { currentEntry?: { index?: number } | null };
type WindowLike = {
  history: Pick<History, 'pushState' | 'replaceState'>;
  addEventListener(type: 'popstate', listener: () => void): void;
  navigation?: NavigationLike;
};

export type NavTracker = {
  /** Starts watching a window's history: the router's pushes and replaces, and the back and forward buttons. */
  watch(target: WindowLike): void;
  /** Records a page view; called on every route change. */
  note(path: string): void;
  /** True when an earlier page of this site is in this tab's history to go back to. */
  canGoBack(): boolean;
  /** Calls `listener` after each recorded page view; returns a function that stops it. */
  subscribe(listener: () => void): () => void;
};

export function createNavTracker(): NavTracker {
  let target: WindowLike | null = null;
  let stack: string[] = [];
  let lastMove: 'push' | 'replace' | null = null;
  let popped = false;
  const listeners = new Set<() => void>();

  return {
    watch(win) {
      if (target) return;
      target = win;
      const { history } = win;
      const push = history.pushState;
      history.pushState = function pushState(this: History, ...args: Parameters<History['pushState']>) {
        lastMove = 'push';
        return push.apply(this, args);
      };
      const replace = history.replaceState;
      history.replaceState = function replaceState(this: History, ...args: Parameters<History['replaceState']>) {
        lastMove = 'replace';
        return replace.apply(this, args);
      };
      win.addEventListener('popstate', () => {
        popped = true;
      });
    },

    note(path) {
      const top = stack[stack.length - 1];
      if (!stack.length) {
        stack = [path];
      } else if (popped) {
        if (stack.length > 1 && stack[stack.length - 2] === path) stack.pop();
        else if (top !== path) stack.push(path);
      } else if (lastMove === 'push') {
        if (top !== path) stack.push(path);
      } else if (top !== path) {
        stack[stack.length - 1] = path;
      }
      popped = false;
      lastMove = null;
      for (const listener of listeners) listener();
    },

    canGoBack() {
      const index = target?.navigation?.currentEntry?.index;
      if (typeof index === 'number' && index >= 0) return index > 0;
      return stack.length > 1;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const tracker = createNavTracker();

/** Records a page view of this tab, watching its history from the first call. */
export function notePageView(path: string): void {
  if (typeof window === 'undefined') return;
  tracker.watch(window as unknown as WindowLike);
  tracker.note(path);
}

export function canGoBackInSite(): boolean {
  return typeof window !== 'undefined' && tracker.canGoBack();
}

export function subscribeToHistory(listener: () => void): () => void {
  return tracker.subscribe(listener);
}
