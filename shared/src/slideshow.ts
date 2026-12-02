/**
 * How both apps show where a reader is in a post's slideshow. Up to `SLIDESHOW_DOTS` pictures each get a dot; past
 * that the dots are a window of that many sliding along with the reader, smaller toward an end with more beyond it,
 * as a long slideshow would otherwise fill the frame with dots.
 */

/** Dots shown at most. */
export const SLIDESHOW_DOTS = 7;

/** One dot: the picture it stands for, whether it is the one shown, and how small it is drawn. */
export interface SlideDot {
  index: number;
  on: boolean;
  /** `far` at an end of the window with more beyond it, `near` next to that, else full size */
  size: 'full' | 'near' | 'far';
}

/** The dots for a slideshow of `total` pictures showing the one at `index`. */
export function slideDots(total: number, index: number): SlideDot[] {
  const shown = Math.min(Math.max(0, total), SLIDESHOW_DOTS);
  if (shown === 0) return [];
  const at = Math.min(Math.max(0, index), total - 1);
  const start = Math.min(Math.max(0, at - Math.floor(SLIDESHOW_DOTS / 2)), total - shown);
  const before = start > 0;
  const after = start + shown < total;
  return Array.from({ length: shown }, (_, k) => {
    const far = (k === 0 && before) || (k === shown - 1 && after);
    const near = (k === 1 && before) || (k === shown - 2 && after);
    return { index: start + k, on: start + k === at, size: far ? 'far' : near ? 'near' : 'full' };
  });
}
