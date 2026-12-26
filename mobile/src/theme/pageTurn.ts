/**
 * How a page of paper turns: where its fold lies at each moment, and which page is in the air while a row of them is
 * swiped. Measures are in points, with x and y from the page's left and top. The drawing is turnShader.ts.
 */

/** What the drawing needs: the way the paper is pulled, how far along that way its roll begins, and the roll's radius. */
export interface Fold {
  n: [number, number];
  c: number;
  r: number;
}

/** A finger this far down the page, or lower, pulls the lower corner; above it, the upper one. */
const UPPER = 0.36;
/** The fold leans by this much, and by up to `LEAN_MORE` more toward the page's ends, in radians. */
const LEAN = 0.2;
const LEAN_MORE = 0.1;
/** The most a lifted corner runs ahead of the finger, as a share of the width: on a long sheet the fold leans less. */
const AHEAD = 0.35;
/** How far past the page's far side the roll goes, so its shadow has left with it. */
const PAST = 0.3;

/** The fold of a page `w` by `h` turned by `t`, 0 lying and 1 gone, by a finger at the height `y`. */
export function foldAt(t: number, w: number, h: number, y: number): Fold {
  'worklet';
  const low = y > h * UPPER;
  const reach = Math.max(1, low ? h - y : y);
  const lean = Math.min(LEAN + LEAN_MORE * Math.min(1, Math.abs(y / h - 0.5) * 2), Math.atan((AHEAD * w) / reach));
  // It straightens as it goes, and the paper rolls wider once it is well up.
  const tilt = (low ? lean : -lean) * Math.pow(1 - t, 0.85);
  const r = w * (0.03 + 0.1 * Math.min(1, Math.pow(t / 0.3, 0.8)));
  const x = (w + reach * Math.tan(lean)) * (1 - t) - PAST * w * t;
  const n: [number, number] = [Math.cos(tilt), Math.sin(tilt)];
  return { n, c: x * n[0] + y * n[1] - r * Math.min(1, t / 0.05), r };
}

/** Less of a turn than this is a page at rest. */
const STILL = 0.001;

/** The page in the air while a row stands at `at` pages from its start, and how far it has turned; `page` is -1 at rest and past either end. */
export function inTheAir(at: number, count: number): { page: number; t: number } {
  'worklet';
  const page = Math.floor(at);
  const t = at - page;
  return page < 0 || page > count - 2 || t < STILL || t > 1 - STILL ? { page: -1, t: 0 } : { page, t };
}
