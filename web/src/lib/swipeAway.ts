import { useCallback, useRef } from 'react';
import { playsMotion } from './motion';

/** How far up, or how fast, a flick must go to send a banner away. */
const AWAY_PX = 36;
const AWAY_SPEED = 0.45; // px per ms
/** How far a finger moves before it is dragging rather than tapping. */
const SLOP_PX = 8;
/** The widths at which banners drop from the top of the screen (pages.css, rail.css). */
const TOP_BANNERS = '(max-width: 820px)';

/**
 * A banner at the top of a phone's screen flicked up and away, as the phone's own are: it follows the finger up, resists
 * being pulled down, and either leaves or springs back on release. A tap stays a tap; the drag that moved it never
 * becomes a click. A mouse has the close button instead.
 */
export function useSwipeAway<T extends HTMLElement>(
  onAway: () => void,
): {
  ref: React.RefObject<T | null>;
  handlers: Pick<React.DOMAttributes<T>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onClickCapture'>;
} {
  const ref = useRef<T>(null);
  const drag = useRef<{ id: number; y: number; at: number; dy: number; moving: boolean } | null>(null);
  const swallow = useRef(false);
  const away = useRef(onAway);
  away.current = onAway;

  const onPointerDown = useCallback((e: React.PointerEvent<T>) => {
    swallow.current = false;
    // Only where banners drop from the top: a phone's width, as their styles place them.
    if (e.pointerType === 'mouse' || window.matchMedia?.(TOP_BANNERS).matches !== true) return;
    drag.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp, dy: 0, moving: false };
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<T>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y;
    if (!d.moving) {
      if (Math.abs(dy) < SLOP_PX) return;
      d.moving = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    d.dy = dy;
    // Up follows the finger; down gives a little and no more.
    place(ref.current, dy < 0 ? dy : Math.min(dy * 0.25, 18), null);
  }, []);

  const end = useCallback((e: React.PointerEvent<T>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || e.pointerId !== d.id || !d.moving) return;
    swallow.current = true;
    const speed = d.dy / Math.max(1, e.timeStamp - d.at);
    const motion = playsMotion();
    if (e.type === 'pointerup' && (d.dy < -AWAY_PX || speed < -AWAY_SPEED)) {
      const el = ref.current;
      if (el && motion) {
        el.style.transition = 'transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 200ms linear';
        el.style.transform = 'translateY(calc(-100% - 24px))';
        el.style.opacity = '0';
        window.setTimeout(() => away.current(), 180);
      } else away.current();
      return;
    }
    place(ref.current, 0, motion ? 'transform 420ms var(--ease-spring), opacity 200ms ease-out' : null);
  }, []);

  const onClickCapture = useCallback((e: React.MouseEvent<T>) => {
    if (!swallow.current) return;
    swallow.current = false;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return { ref, handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture } };
}

/** Moves the banner `dy` pixels, fading it as it rises, with `settle` as its transition (none while a finger holds it). */
function place(el: HTMLElement | null, dy: number, settle: string | null): void {
  if (!el) return;
  el.style.transition = settle ?? 'none';
  el.style.transform = dy === 0 ? '' : `translateY(${dy}px)`;
  el.style.opacity = dy < 0 ? String(Math.max(0.35, 1 + dy / 140)) : '';
}
