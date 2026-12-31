import { growFromOpener } from '../lib/opener';

/**
 * Nudges a small popup menu back inside both the window and any clipping card around it, `edge` px clear, in either
 * direction. A menu that would open upward under the fixed top bar opens downward instead, one that would run under the
 * phone's bar of places opens upward, and one too tall for either side scrolls the page just enough to show it whole.
 * Call it in a layout effect each time the menu opens. Once placed, the menu is set to grow from the press that opened
 * it (lib/opener.ts), which can only be worked out after placement.
 */
export function keepInView(el: HTMLElement, edge = 8): void {
  el.style.transform = '';
  el.style.top = '';
  el.style.bottom = '';
  let r = el.getBoundingClientRect();
  const ceiling = fixedEdge('top', '--nav-bottom') + edge;
  const floor = fixedEdge('bottom', '--bottom-chrome') - edge;
  if (r.height > 0 && r.top < ceiling) {
    el.style.top = 'calc(100% + 8px)';
    el.style.bottom = 'auto';
    r = el.getBoundingClientRect();
  } else if (r.height > 0 && r.bottom > floor) {
    el.style.top = 'auto';
    el.style.bottom = 'calc(100% + 8px)';
    const up = el.getBoundingClientRect();
    if (up.top >= ceiling) r = up;
    else {
      el.style.top = '';
      el.style.bottom = '';
      r = el.getBoundingClientRect();
    }
  }
  if (r.height > 0 && r.bottom > floor && r.top - (r.bottom - floor) >= ceiling) {
    window.scrollBy({ top: r.bottom - floor, behavior: 'instant' });
    r = el.getBoundingClientRect();
  }
  let left = edge;
  let right = window.innerWidth - edge;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const overflow = getComputedStyle(p).overflowX;
    if (overflow && overflow !== 'visible') {
      const box = p.getBoundingClientRect();
      left = Math.max(left, box.left + edge);
      right = Math.min(right, box.right - edge);
      break;
    }
  }
  let dx = 0;
  if (r.right > right) dx = right - r.right;
  if (r.left + dx < left) dx = left - r.left;
  if (dx !== 0) el.style.transform = `translateX(${Math.round(dx)}px)`;
  growFromOpener(el);
}

/**
 * Where the fixed top bar ends, or the phone's bar of places begins, in px from the top of the window, as the stylesheet
 * measures it; with no such bar, the window's own edge.
 */
function fixedEdge(side: 'top' | 'bottom', size: string): number {
  const probe = document.createElement('div');
  probe.style.cssText = `position:fixed;${side}:var(${size}, 0px);left:0;width:0;height:0;visibility:hidden;pointer-events:none`;
  document.body.appendChild(probe);
  const y = probe.getBoundingClientRect().top;
  probe.remove();
  return Number.isFinite(y) ? y : side === 'top' ? 0 : window.innerHeight;
}
