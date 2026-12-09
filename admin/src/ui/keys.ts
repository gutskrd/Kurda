/** When a page's single-key shortcuts (j, k, c…) must stay quiet, one rule for every page that has them. */

/** Where a key belongs to what has focus: a field being typed in, or a dialog or menu with keys of its own. */
const OWNS_KEYS = 'input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"], [role="menu"]';

/**
 * Whether a shortcut should leave this key alone: a modifier is held (the browser's own shortcuts), something already
 * handled it, focus is in a field, dialog or menu, or a layer is open over the page.
 */
export function shortcutBlocked(e: KeyboardEvent): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return true;
  if (e.target instanceof Element && e.target.closest(OWNS_KEYS)) return true;
  return document.body.classList.contains('has-layer');
}
