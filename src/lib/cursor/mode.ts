// Which cursor a pointer target gets: the NFC cursor, its widened form over things that can be clicked, or the
// browser's own cursor over fields that take typing.

export type CursorMode = 'default' | 'interactive' | 'native';

/** Inputs that don't take typing: every other input keeps the browser's own cursor. */
const UNTYPED_INPUTS = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image']);
/** Inputs that act like buttons. */
const BUTTON_INPUTS = new Set(['button', 'submit', 'reset', 'image', 'checkbox', 'radio', 'color', 'file']);
const CONTROLS = 'a[href], button, summary, label, [role="button"], [role="link"], [role="tab"], input, [data-cursor="interactive"]';

function disabled(element: Element): boolean {
  return element.matches(':disabled') || element.getAttribute('aria-disabled') === 'true';
}

export function cursorModeFor(target: EventTarget | null): CursorMode {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return 'default';
  if (target.matches('textarea, select') || target.closest('select')) return 'native';
  if (target instanceof HTMLInputElement && !UNTYPED_INPUTS.has(target.type)) return 'native';
  if (target instanceof HTMLElement && target.isContentEditable) return 'native';
  const control = target.closest(CONTROLS);
  if (!control || disabled(control)) return 'default';
  if (control instanceof HTMLInputElement) return BUTTON_INPUTS.has(control.type) ? 'interactive' : 'default';
  return 'interactive';
}
