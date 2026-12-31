/** How wide the stamps on a ring are, from the room the page's column gives it; the games' ring and the stories' share it. */
import { useLayoutEffect, useRef, useState } from 'react';

/** The front stamp: the phone app's width on a phone, growing with the page to a width that still reads as one stamp. */
const RING_STAMP = 228;
const RING_STAMP_WIDEST = 272;
const RING_SHARE = 0.3;
/** Air either side of the front stamp, so its neighbours always show. */
const RING_AIR = 32;
/** The least room the ring is laid out for; a narrower page is cut at its edges rather than squeezed. */
const LEAST_ROOM = 240;
/** A 320px phone's room less its gutters, the guess when the window will not say how wide it is. */
const PHONE_ROOM = 288;
/** The page's widest column and its gutters (`--container` in styles/tokens.css, `.container` in styles/base.css). */
const COLUMN = 1120;
const GUTTER = { phone: 16, wide: 24, phoneUpTo: 640 } as const;

/** The front stamp's width in the page's room: the phone app's on a phone, a little wider on a wide page, never to its edge. */
export function ringStampWidth(across: number): number {
  const room = Math.max(LEAST_ROOM, across);
  return Math.min(Math.max(RING_STAMP, Math.round(room * RING_SHARE)), RING_STAMP_WIDEST, room - RING_AIR * 2);
}

/** The page's room judged from the window alone, for the first draw before measuring. */
function roomFromWindow(): number {
  const across = typeof window === 'undefined' ? 0 : window.innerWidth;
  if (!(across > 0)) return PHONE_ROOM;
  return Math.min(across, COLUMN) - (across <= GUTTER.phoneUpTo ? GUTTER.phone : GUTTER.wide) * 2;
}

/**
 * The room the page's column has for stamps, and the ref of the measured box. A stamp's perforations are counted out for
 * its width, so it must be known here: guessed from the window, measured before the first draw is shown so the ring
 * never changes size, then followed on resize. Without an observer or layout the guess stands.
 */
export function useRingRoom(): [React.RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(roomFromWindow);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = (): void => {
      const across = el.clientWidth;
      if (across > 0) setRoom(across);
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const watching = new ResizeObserver(measure);
    watching.observe(el);
    return () => watching.disconnect();
  }, []);
  return [box, room];
}
