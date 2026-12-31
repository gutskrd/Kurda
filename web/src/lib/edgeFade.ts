/**
 * A sideways row fades out at an edge only while there is more to scroll that way, so nothing looks cut off mid-card
 * and a row at rest is drawn whole. The side is marked on the element (`data-edge="left right"`) and ui.css draws it.
 */
import { useCallback, useRef } from 'react';

/** Which physical sides of a scroller have more beyond them, as `data-edge` reads. */
export function edgesOf(el: Pick<HTMLElement, 'scrollLeft' | 'scrollWidth' | 'clientWidth'>, rtl: boolean): string {
  const max = el.scrollWidth - el.clientWidth;
  if (max <= 1) return '';
  // Right-to-left rows count scrollLeft from zero downwards in every current browser.
  const x = Math.abs(el.scrollLeft);
  const start = x > 1;
  const end = x < max - 1;
  const left = rtl ? end : start;
  const right = rtl ? start : end;
  return [left ? 'left' : '', right ? 'right' : ''].filter(Boolean).join(' ');
}

/**
 * A ref for a horizontal scroller that keeps its `data-edge` current as it scrolls, resizes or gains items. Pass the
 * component's own ref to keep it working too.
 */
export function useEdgeFade<T extends HTMLElement>(own?: React.RefObject<T | null>): (el: T | null) => (() => void) | undefined {
  const keep = useRef(own);
  keep.current = own;
  return useCallback((el: T | null) => {
    if (keep.current) keep.current.current = el;
    if (!el) return undefined;
    let frame = 0;
    const mark = () => {
      frame = 0;
      const edges = edgesOf(el, getComputedStyle(el).direction === 'rtl');
      // A row that fits carries no mask at all, so nothing it draws past its box is clipped.
      if (!edges) delete el.dataset.edge;
      else if (el.dataset.edge !== edges) el.dataset.edge = edges;
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(mark);
    };
    // The row and each item in it, since a picture loading inside changes how far it scrolls.
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(soon) : null;
    const watch = () => {
      sized?.observe(el);
      for (const item of Array.from(el.children)) sized?.observe(item);
    };
    const grown =
      typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            watch();
            soon();
          })
        : null;
    mark();
    watch();
    el.addEventListener('scroll', soon, { passive: true });
    grown?.observe(el, { childList: true });
    return () => {
      el.removeEventListener('scroll', soon);
      sized?.disconnect();
      grown?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (keep.current) keep.current.current = null;
    };
  }, []);
}
