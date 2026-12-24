/**
 * The apple bough the phone app opens with: the lesson road's own scene (path-scenes.ts), drawn big. It reaches in from
 * the page's edge in front of Hevalo, over his antlers, and the apple hangs from it on a twig beside his mouth. The wood,
 * the twig, each leaf and the apple are pictures of their own, since each swings on its own as he bites. Everything is in
 * the road scene's points, from its top left at the page's edge.
 */
import { leaf } from './path-scenes.js';
import { VALLEY, ellipsePath, fill, stroke } from './valley.js';

const svg = (v: { x?: number; y?: number; w: number; h: number }, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${v.x ?? 0} ${v.y ?? 0} ${v.w} ${v.h}" aria-hidden="true" focusable="false">${body}</svg>`;

/** The bough's canvas, its left end past the page's edge. */
export const BOUGH_VIEW = { x: -14, y: 0, w: 136, h: 64 } as const;
/** What the bough turns about when tugged. */
export const BOUGH_ROOT = { x: -8, y: 28 } as const;
/** Where the apple's twig leaves the bough, which it swings from, and how far down it the apple's stalk starts. */
export const BOUGH_TWIG = { x: 20.5, y: 22, long: 52 } as const;

/** The lit side of the wood. */
const WOOD_LIGHT = '#a3714a';

/** The bough's wood: a long limb with its lit upper side, and two spurs. */
export function boughWood(): string {
  return svg(
    BOUGH_VIEW,
    stroke('M50 18C56 10 63 6 73 5', VALLEY.trunk, 2) +
      stroke('M80 27C86 33 89 39 89 47', VALLEY.trunk, 1.8) +
      fill('M-14 22C16 12 45 11 69 18.4C88 24.2 102 33 114 46C99 36.6 86 31 67 27C45 21.6 18 24 -14 35Z', VALLEY.trunk) +
      fill('M-14 22C16 12 45 11 69 18.4C88 24.2 102 33 114 46C98 34.4 85 27.6 67 23.4C44 17.4 17 18.4 -14 28Z', WOOD_LIGHT) +
      stroke('M6 24.8C12 23 18 22 25 21.8M52 22.4C57 23 61 23.8 65 25', '#5e3518', 0.9),
  );
}

/** The twig's canvas; it hangs from the middle of its top. */
export const TWIG_VIEW = { x: -10, y: -2, w: 20, h: 54 } as const;
export function appleTwig(): string {
  return svg(TWIG_VIEW, stroke('M0 -1C2.6 10 3.2 24 1.4 37', VALLEY.trunk, 2.4) + stroke('M1.4 37C1 42 0.4 47 0 51', VALLEY.trunk, 1.7) + stroke('M0.6 3C2.6 12 3 23 1.6 34', WOOD_LIGHT, 0.8));
}

/** 0 in the shade, 1 lit. */
export type LeafTone = 0 | 1;
/** A leaf's canvas: its stem at the left edge, half way down, its length the canvas's width. */
export const LEAF_VIEW = { w: 100, h: 64 } as const;
export function foldedLeaf(tone: LeafTone): string {
  const [face, shade] = tone ? [VALLEY.leafLight, VALLEY.leaf] : [VALLEY.leafShade, '#3e6c33'];
  return svg(LEAF_VIEW, leaf(1, LEAF_VIEW.h / 2, 98, 0, face, shade));
}

/** A leaf: where its stem is, which way it points in degrees, how long it is, and whether it is lit. */
export interface LeafPlace {
  x: number;
  y: number;
  turn: number;
  long: number;
  tone: LeafTone;
}

/** The leaves in the order they are drawn: the shaded ones first, the lit ones over them. */
export const BOUGH_LEAVES: readonly LeafPlace[] = [
  { x: 10, y: 19, turn: -146, long: 22, tone: 0 },
  { x: 43, y: 15, turn: -70, long: 22, tone: 0 },
  { x: 78, y: 22, turn: -28, long: 21, tone: 0 },
  { x: 92, y: 32, turn: 116, long: 18, tone: 0 },
  { x: 37, y: 22, turn: 112, long: 17, tone: 0 },
  { x: 89, y: 45, turn: 130, long: 19, tone: 0 },
  { x: 104, y: 38, turn: -34, long: 18, tone: 0 },
  { x: 22, y: 17, turn: -100, long: 22, tone: 1 },
  { x: 3, y: 28, turn: 108, long: 18, tone: 1 },
  { x: 56, y: 22, turn: 50, long: 23, tone: 1 },
  { x: 72, y: 5, turn: -8, long: 22, tone: 1 },
  { x: 65, y: 7.4, turn: -96, long: 19, tone: 1 },
  { x: 89, y: 46, turn: 62, long: 20, tone: 1 },
  { x: 113, y: 45, turn: 54, long: 20, tone: 1 },
];

/** The apple's canvas, its stalk's top in the middle, `stalk` down from the canvas's top, and how big it hangs on the bough. */
export const APPLE_VIEW = { w: 40, h: 44, stalk: 6, size: 0.86 } as const;

/** The apple's outline: broad shoulders, a dip for the stalk, narrowing to a foot with two soft lobes. */
const APPLE = 'M20 15.4C17.6 13.2 13.8 12.2 10.4 13C5.6 14.2 3.2 18.8 3.6 24.4C4.1 31.6 8.6 39.4 14 41.2C16.2 41.9 18 40.8 20 40.8C22 40.8 23.8 41.9 26 41.2C31.4 39.4 35.9 31.6 36.4 24.4C36.8 18.8 34.4 14.2 29.6 13C26.2 12.2 22.4 13.2 20 15.4Z';
/** What one bite takes from the side toward his mouth: three tooth marks above and below, and the hollow they leave. */
const BITTEN = 'M44 15.6L33.4 15.8C30.6 16.2 29.4 18 29.8 20C27.6 20.6 26.6 22.8 27.6 25C26 26.6 26.2 29.2 28.2 30.4C27.8 32.6 29.2 34.2 31.4 34.4L44 36Z';
const HOLLOW = 'M44 13.6L32 14.4C28.2 14.6 26 16.6 26.2 19.2C23.4 20.2 22.4 23 23.4 25.4C21.8 27.6 22.4 30.6 24.8 31.8C24.6 34.6 26.6 36.6 29.6 36.8L44 38Z';

/** The apple on its stalk with a leaf of its own, whole or with one bite out of it, lit from the upper left. */
export function launchApple(bitten: boolean, id = 'launch-apple'): string {
  const inside = (d: string): string => `<g clip-path="url(#${id}-skin)">${d}</g>`;
  const skin =
    fill(APPLE, '#c8332b') +
    inside(
      // Its far side in shade, and a blush where the sun ripened it.
      fill('M31 8C35 20 31 34 12 42L40 46L42 10Z', '#a32220') +
        fill('M20 15.4C16 17.4 9.6 16.6 7.4 21.4C6 24.6 7 29 9 32C5.4 30 1 24 3 17C5 10 14 9 20 15.4Z', '#dc4a38') +
        fill('M12.4 14.4C15 17.6 25 17.6 27.8 14.2C25.4 12.4 22 13.4 20 15.4C18 13.4 14.8 12.4 12.4 14.4Z', '#8c1c1c'),
    ) +
    fill('M8 22.6C8 19.6 10 17.4 12.2 17.3C13.7 17.3 13.9 18.8 12.6 19.5C11 20.3 10.4 21.6 10.2 23.3C10 24.7 8.1 24.6 8 22.6Z', '#ffd8cc');
  const flesh = inside(fill(HOLLOW, '#fdf3dc') + fill('M44 13.6L32 14.4C28.2 14.6 26 16.6 26.2 19.2C23.4 20.2 22.4 23 23.4 25.4C21.8 27.6 22.4 30.6 24.8 31.8C24.6 34.6 26.6 36.6 29.6 36.8C27.6 35.4 27 33.6 27.4 31.6C25.2 30.4 24.8 27.8 26.2 25.6C25 23.2 25.8 20.8 28.2 20C28 17.4 29.4 15.6 32 15.2Z', '#f0dcb2'));
  return svg(
    APPLE_VIEW,
    `<defs><clipPath id="${id}-skin"><path d="${APPLE}"/></clipPath>${bitten ? `<mask id="${id}-left" maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="44"><path d="M0 0H40V44H0Z" fill="#fff"/><path d="${BITTEN}" fill="#000"/></mask>` : ''}</defs>` +
      (bitten ? `<g mask="url(#${id}-left)">${skin}${flesh}</g>` : skin) +
      stroke('M20 5.4C20.6 8.6 20.2 12 19.8 16', '#5e3518', 1.9) +
      leaf(20, 11.4, 13.5, -156, VALLEY.leafLight, VALLEY.leaf),
  );
}

/** A crumb of the apple: its flesh, or a chip of its skin. */
export type CrumbKind = 'flesh' | 'skin';
export const CRUMB_VIEW = { w: 10, h: 10 } as const;
export function crumb(kind: CrumbKind): string {
  return svg(CRUMB_VIEW, kind === 'flesh' ? fill('M2 3.4L6.4 1.6L8.6 5L5.6 8.4L2.2 7Z', '#fbf0d6') + fill('M2 3.4L6.4 1.6L7 3L3 5Z', '#c43a2e') : fill(ellipsePath(5, 5, 3.4, 2.2), '#c43a2e'));
}
