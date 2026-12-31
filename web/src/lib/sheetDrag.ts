import { useEffect, useRef, type RefObject } from 'react';
import { releaseVelocity, shouldDismiss, type DragSample } from '@kurda/shared';
import { LEAVE_MS, playsMotion } from './motion';

/** The width at which the panels that use this become sheets on the bottom edge (styles/social.css, filter.css, composer.css). */
export const SHEET_WIDTH = '(max-width: 640px)';
/** How far a finger moves before the sheet comes with it; less is a tap. */
const SLOP_PX = 4;

interface Drag {
  id: number;
  x: number;
  y: number;
  /** Whether the sheet is moving with the finger. */
  held: boolean;
  /** How far down it is, and how tall it stands. */
  dy: number;
  height: number;
  samples: DragSample[];
}

/**
 * Whether a pull down that starts on `target` moves the sheet: not where something under the finger is scrolled down,
 * which the pull scrolls back up first, nor on what a finger drags itself (a slider, a drawing, a field being edited).
 */
function movesSheet(target: EventTarget | null, panel: HTMLElement): boolean {
  let el = target instanceof Element ? target : null;
  while (el && panel.contains(el)) {
    if (el.scrollTop > 0) return false;
    if (el.matches('input[type="range"]') || (el === document.activeElement && el.matches('input, textarea, [contenteditable="true"]'))) return false;
    if (['none', 'pan-x'].includes(getComputedStyle(el).touchAction)) return false;
    el = el.parentElement;
  }
  return true;
}

/** Draws the sheet `y` pixels down, its scrim thinning as it goes; `ease` is how it gets there, or null under a finger. */
function place(panel: HTMLElement, y: number, height: number, ease: string | null): void {
  panel.style.transition = ease ?? 'none';
  panel.style.transform = y > 0 ? `translateY(${y}px)` : '';
  panel.parentElement?.style.setProperty('--sheet-pulled', String(Math.min(1, y / Math.max(1, height))));
}

/**
 * A bottom sheet on a phone that follows the finger down and, let go, closes or springs back by where the flick would
 * carry it, as the system's own do. `onClose` is asked once; a sheet still open after it (it is busy, or asks about
 * unsaved words) springs back. `slides` is for a panel with no exit of its own: it slides off before `onClose`.
 */
export function useSheetDrag(panelRef: RefObject<HTMLElement | null>, open: boolean, onClose: () => void, { slides = false }: { slides?: boolean } = {}): void {
  const latest = useRef({ onClose, slides });
  latest.current = { onClose, slides };

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    let drag: Drag | null = null;
    let timer = 0;

    const settle = (): void => {
      place(panel, 0, 1, playsMotion() ? 'transform 380ms var(--ease-emphasis)' : null);
    };
    const close = (): void => {
      latest.current.onClose();
      timer = window.setTimeout(() => {
        if (panel.isConnected && !panel.closest('.is-leaving')) settle();
      }, 50);
    };

    const start = (e: TouchEvent): void => {
      // A second finger is a pinch, or a mistake; either way the sheet goes home.
      if (e.touches.length !== 1) {
        if (drag?.held) settle();
        drag = null;
        return;
      }
      if (window.matchMedia?.(SHEET_WIDTH).matches !== true || !movesSheet(e.target, panel)) return;
      const touch = e.touches[0]!;
      drag = { id: touch.identifier, x: touch.clientX, y: touch.clientY, held: false, dy: 0, height: panel.offsetHeight, samples: [{ time: e.timeStamp, position: touch.clientY }] };
    };

    const move = (e: TouchEvent): void => {
      const touch = drag && [...e.changedTouches].find((x) => x.identifier === drag?.id);
      if (!drag || !touch) return;
      const dy = touch.clientY - drag.y;
      if (!drag.held) {
        const dx = Math.abs(touch.clientX - drag.x);
        // Up, or sideways: the finger is scrolling, or swiping something in the sheet.
        if (dy < 0 || dx > Math.max(dy, SLOP_PX)) {
          drag = null;
          return;
        }
        // Held off from the first move down, because a browser that has begun to scroll no longer lets go.
        if (dy > 0 && e.cancelable) e.preventDefault();
        if (dy < SLOP_PX) return;
        drag.held = true;
        // It takes over from the sheet still rising.
        for (const a of panel.getAnimations?.() ?? []) a.finish();
      }
      if (e.cancelable) e.preventDefault();
      drag.dy = Math.max(0, dy);
      drag.samples.push({ time: e.timeStamp, position: touch.clientY });
      place(panel, drag.dy, drag.height, null);
    };

    const end = (e: TouchEvent): void => {
      const d = drag;
      if (!d || ![...e.changedTouches].some((x) => x.identifier === d.id)) return;
      drag = null;
      if (!d.held) return;
      // The drag never becomes a click on what the finger lifted over.
      if (e.cancelable) e.preventDefault();
      if (e.type === 'touchcancel' || !shouldDismiss(d.dy, releaseVelocity(d.samples, e.timeStamp), d.height)) {
        settle();
        return;
      }
      if (latest.current.slides && playsMotion()) {
        place(panel, d.height, d.height, `transform ${LEAVE_MS}ms var(--ease-out)`);
        timer = window.setTimeout(close, LEAVE_MS);
      } else close();
    };

    panel.addEventListener('touchstart', start, { passive: true });
    panel.addEventListener('touchmove', move, { passive: false });
    panel.addEventListener('touchend', end, { passive: false });
    panel.addEventListener('touchcancel', end, { passive: false });
    return () => {
      window.clearTimeout(timer);
      panel.removeEventListener('touchstart', start);
      panel.removeEventListener('touchmove', move);
      panel.removeEventListener('touchend', end);
      panel.removeEventListener('touchcancel', end);
    };
  }, [open, panelRef]);
}
