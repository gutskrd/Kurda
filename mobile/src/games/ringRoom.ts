import { layout, spacing } from '../theme/tokens';

/** The front stamp on the ring, at its widest: the website's on a phone. */
const RING_STAMP = 228;
/** The narrowest screen the page is laid out for, which a window reports before it is measured. */
const NARROWEST = 320;

/**
 * The page's column and the width of the stamps on a ring, for a window `windowWidth` wide; the stories' display shelf
 * takes the same column. The column is never wider than a reading column, and the ring is seen across the whole screen.
 */
export function ringRoom(windowWidth: number): { column: number; stamp: number } {
  const page = Math.max(NARROWEST, Math.min(windowWidth, layout.column));
  const column = page - layout.gutter * 2;
  return { column, stamp: Math.min(RING_STAMP, column - spacing.xl * 2) };
}
