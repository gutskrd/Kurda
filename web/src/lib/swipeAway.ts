import { useCallback, useRef } from 'react';
import { playsMotion } from './motion';

/** How far, or how fast, a flick must go to send a banner away. */
const AWAY_PX = 36;
const AWAY_SPEED = 0.45; // px per ms
/** How far a finger moves before it is dragging rather than tapping. */
const SLOP_PX = 8;
/** The widths at which banners drop from the top of the screen (pages.css, rail.css) and snacks sit over the bar. */
const PHONE_WIDTH = '(max-width: 820px)';

/**
 * A banner on a phone's screen flicked away toward its own edge, as the phone's own are: one at the top goes up, a snack
 * over the bar goes down. It follows the finger that way, resists being pulled the other, and either leaves or springs
 * back on release. A tap stays a tap; the drag that moved it never becomes a click. A mouse has the close button or
 * the timer instead.
 */
export function useSwipeAway<T extends HTMLElement>(
  onAway: () => void,
  toward: 'up' | 'down' = 'up',
): {
  ref: React.RefObject<T | null>;
  handlers: Pick<React.DOMAttributes<T>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onClickCapture'>;
} {
  const ref = useRef<T>(null);
  const sign = toward === 'up' ? -1 : 1;
  const drag = useRef<{ id: number; y: number; at: number; dy: number; moving: boolean } | null>(null);
  const swallow = useRef(false);
  const away = useRef(onAway);
  away.current = onAway;

  const onPointerDown = useCallback((e: React.PointerEvent<T>) => {
    swallow.current = false;
    // Only at a phone's width, where their styles pin them to an edge.
    if (e.pointerType === 'mouse' || window.matchMedia?.(PHONE_WIDTH).matches !== true) return;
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
    // Toward its edge follows the finger; the other way gives a little and no more.
    const out = dy * sign;
    place(ref.current, (out > 0 ? out : Math.max(out * 0.25, -18)) * sign, sign, null);
  }, [sign]);

  const end = useCallback((e: React.PointerEvent<T>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || e.pointerId !== d.id || !d.moving) return;
    swallow.current = true;
    const out = d.dy * sign;
    const speed = out / Math.max(1, e.timeStamp - d.at);
    const motion = playsMotion();
    // Far enough, or fast enough, either one past its mark.
    const flung = Math.max(out / AWAY_PX, speed / AWAY_SPEED) > 1;
    if (e.type === 'pointerup' && flung) {
      const el = ref.current;
      if (el && motion) {
        el.style.transition = 'transform 200ms cubic-bezier(0.4, 0, 1, 1), opacity 200ms linear';
        el.style.transform = sign < 0 ? 'translateY(calc(-100% - 24px))' : 'translateY(calc(100% + 24px))';
        el.style.opacity = '0';
        window.setTimeout(() => away.current(), 180);
      } else away.current();
      return;
    }
    place(ref.current, 0, sign, motion ? 'transform 420ms var(--ease-spring), opacity 200ms ease-out' : null);
  }, [sign]);

  const onClickCapture = useCallback((e: React.MouseEvent<T>) => {
    if (!swallow.current) return;
    swallow.current = false;
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return { ref, handlers: { onPointerDown, onPointerMove, onPointerUp: end, onPointerCancel: end, onClickCapture } };
}

/**
 * Moves the banner `dy` pixels, fading it as it heads for its edge (`sign` -1 up, 1 down), with `settle` as its
 * transition (none while a finger holds it).
 */
function place(el: HTMLElement | null, dy: number, sign: number, settle: string | null): void {
  if (!el) return;
  el.style.transition = settle ?? 'none';
  el.style.transform = dy === 0 ? '' : `translateY(${dy}px)`;
  const out = dy * sign;
  el.style.opacity = out > 0 ? String(Math.max(0.35, 1 - out / 140)) : '';
}
