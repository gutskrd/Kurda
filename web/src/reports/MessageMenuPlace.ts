import { growFromOpener } from '../lib/opener';

/** The gap between a message and its open options, as the stylesheet sets it below the message. */
const GAP = 'calc(100% + 6px)';

/**
 * Opens a message's options above it when the thread's scrolling box or the window would cut them off below, as it
 * would for the last messages of a thread, unless there is even less room above. Call it after `keepInView`, which
 * places the options sideways and resets their height.
 */
export function openAboveWhenCut(el: HTMLElement, edge = 8): void {
  const line = el.parentElement;
  if (!line) return;
  let top = barBottom();
  let bottom = window.innerHeight;
  for (let p: HTMLElement | null = line.parentElement; p && p !== document.body; p = p.parentElement) {
    const overflow = getComputedStyle(p).overflowY;
    if (overflow && overflow !== 'visible') {
      const box = p.getBoundingClientRect();
      top = Math.max(top, box.top);
      bottom = Math.min(bottom, box.bottom);
      break;
    }
  }
  const menu = el.getBoundingClientRect();
  if (menu.height <= 0 || menu.bottom <= bottom - edge) return;
  const below = bottom - edge - menu.top;
  const above = line.getBoundingClientRect().top - 6 - (top + edge);
  if (above < menu.height && above <= below) return;
  el.style.top = 'auto';
  el.style.bottom = GAP;
  // Grown from the press again, now that the options sit somewhere else.
  growFromOpener(el);
}

/** Where the fixed top bar ends, in px from the top of the window, as the stylesheet measures it. */
function barBottom(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:var(--nav-bottom, 0px);left:0;width:0;height:0;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const y = probe.getBoundingClientRect().top;
  probe.remove();
  return Number.isFinite(y) ? y : 0;
}
