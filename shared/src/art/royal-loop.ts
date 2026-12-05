/**
 * The royal velvet's living round (Hevalo+'s background, `plus-qedife.webp`): light runs over the gold stags, the
 * stars glint in turn and a little gold dust rises. Each part is a small picture laid over the still on the picture's
 * own 1280 × 720 grid and played on transform and opacity alone, as a gift's round is (gift-loop.ts), so nothing is
 * drawn again. Every part starts and ends the round unseen, so the still is its first frame and an app can swap one
 * for the other unseen; Reduce Motion keeps the still. The parts are drawn by scripts/generate-royal-loop.mjs.
 */
import { giftLoop, giftLoopSweepLayers, type GiftLoop, type GiftLoopBeat, type GiftLoopBox, type GiftLoopLayer, type GiftLoopPlan } from './gift-loop.js';
import { hashOf } from './svg.js';

/** The background that lives. */
export const ROYAL_LOOP_SKU = 'bg-plus-qedife';

/** The still's grid: the parts' boxes are in its units, one pixel each in their files, as the still is. */
export const ROYAL_LOOP_FRAME = { w: 1280, h: 720 } as const;

/** Where the gold stags and their stars lie on the still, with room round them for the light's soft edge. */
export const ROYAL_SHEEN_BOX: GiftLoopBox = [512, 252, 256, 200];

/** How many steps the light takes across the stags; each is a picture of the stags lit where the light then is. */
export const ROYAL_SHEEN_STEPS = 9;

/** The stars' middles and sizes on the still: the great star between the heads, and one over each back. */
export const ROYAL_STARS = {
  great: { at: [640, 286.5], r: 19.5 },
  left: { at: [621.7, 268.1], r: 6.1 },
  right: { at: [658.3, 268.1], r: 6.1 },
} as const;

/** Where each mote of gold dust is born, near the stags, and how far it drifts aside as it rises. */
export const ROYAL_MOTES: ReadonlyArray<{ at: readonly [number, number]; size: number; drift: number; born: number }> = [
  { at: [556, 418], size: 10, drift: 6, born: 400 },
  { at: [720, 404], size: 8, drift: -5, born: 1700 },
  { at: [604, 436], size: 7, drift: 4, born: 3100 },
  { at: [742, 368], size: 9, drift: -7, born: 4300 },
  { at: [532, 372], size: 7, drift: 5, born: 5600 },
  { at: [684, 434], size: 10, drift: -4, born: 6600 },
];

/** The round: long enough that the light passing reads as a moment, not a flicker. */
const ROUND = 10_000;

/** A box of `size` round a point, in whole units so every part's file is a whole number of pixels. */
function around([x, y]: readonly [number, number], size: number): GiftLoopBox {
  return [Math.round(x - size / 2), Math.round(y - size / 2), size, size];
}

/** A star's flare: it opens and turns a little as it comes up, holds, and closes as it goes. */
function glint(at: readonly [number, number], size: number, when: number, peak: number): GiftLoopPlan {
  const beats: GiftLoopBeat[] = [
    [when, { o: 0, sx: 0.4, sy: 0.4, rot: -14 }, 'linear'],
    [when + 280, { o: peak, sx: 1, sy: 1, rot: 0 }, 'out'],
    [when + 420, {}, 'linear'],
    [when + 1250, { o: 0, sx: 0.7, sy: 0.7, rot: 12 }, 'inOut'],
  ];
  return { box: around(at, size), origin: [at[0], at[1]], from: { o: 0, sx: 0.4, sy: 0.4, rot: -14 }, beats };
}

/** A mote of gold dust: it brightens as it leaves the cloth, rises, swaying, and fades before it is gone. */
function mote({ at, size, drift, born }: (typeof ROYAL_MOTES)[number]): GiftLoopPlan {
  const beats: GiftLoopBeat[] = [
    [born, { o: 0 }, 'linear'],
    [born + 800, { o: 0.9, y: -16, x: drift * 0.6, sx: 1, sy: 1 }, 'out'],
    [born + 2000, { o: 0.65, y: -46, x: -drift * 0.4 }, 'inOut'],
    [born + 3200, { o: 0, y: -70, x: drift, sx: 0.6, sy: 0.6 }, 'in'],
  ];
  return { box: around(at, size), from: { o: 0, sx: 0.8, sy: 0.8 }, beats };
}

/** Each step of the light's pass, by name. */
export const ROYAL_SHEEN_NAMES: readonly string[] = Array.from({ length: ROYAL_SHEEN_STEPS }, (_, i) => `sheen${i}`);

/**
 * The round: the light crosses the stags from left to right early on, the great star flares as it passes, the small
 * stars answer later in turn, and the dust rises all the while.
 */
export const ROYAL_LOOP: GiftLoop = giftLoop(ROUND, () => ({
  ...giftLoopSweepLayers(ROYAL_SHEEN_NAMES, ROYAL_SHEEN_NAMES.map(() => ROYAL_SHEEN_BOX), 500, 2200),
  glint: glint(ROYAL_STARS.great.at, 96, 1450, 1),
  glintLeft: glint(ROYAL_STARS.left.at, 40, 4300, 0.85),
  glintRight: glint(ROYAL_STARS.right.at, 40, 7400, 0.85),
  ...Object.fromEntries(ROYAL_MOTES.map((m, i) => [`mote${i}`, mote(m)])),
}));

/**
 * A part's file under /cosmetics: `royal-loops/qedife-1x2y3z/sheen0.webp`, in a folder named for the shape of the
 * round, so an app that knows an older round never stacks a newer one's parts, and simply keeps the still. The
 * folder is scripts/generate-royal-loop.mjs's own.
 */
export function royalLoopKey(part: string): string {
  const shape = JSON.stringify([ROYAL_LOOP_FRAME, ROYAL_LOOP.layers.map((l) => [l.name, l.box])]);
  return `royal-loops/qedife-${hashOf(shape)}/${part}.webp`;
}

/** The round as an app stacks it over the still: the still's grid, and each part with its picture. */
export interface RoyalLoopPicture {
  loop: GiftLoop;
  frame: typeof ROYAL_LOOP_FRAME;
  layers: ReadonlyArray<{ layer: GiftLoopLayer; src: string }>;
}

const STILL = /^(.*\/)backgrounds\/plus-qedife\.webp(?:[?#].*)?$/;

/**
 * The round for the background whose still is at `still` (`/cosmetics/backgrounds/plus-qedife.webp`, or the same under
 * a site's address), with its parts' addresses beside it; null for any other picture.
 */
export function royalLoopPicture(still: string | null | undefined): RoyalLoopPicture | null {
  const m = still ? STILL.exec(still) : null;
  if (!m) return null;
  const root = m[1]!;
  return { loop: ROYAL_LOOP, frame: ROYAL_LOOP_FRAME, layers: ROYAL_LOOP.layers.map((layer) => ({ layer, src: root + royalLoopKey(layer.name) })) };
}

/**
 * Where the still's grid lies in a box `w` × `h` that shows it covered and centred, as `object-fit: cover` and
 * `resizeMode="cover"` do: its scale, and its left and top edges in the box (negative where it is cut off).
 */
export function royalLoopCover(w: number, h: number): { scale: number; x: number; y: number } {
  const scale = Math.max(w / ROYAL_LOOP_FRAME.w, h / ROYAL_LOOP_FRAME.h);
  return { scale, x: (w - ROYAL_LOOP_FRAME.w * scale) / 2, y: (h - ROYAL_LOOP_FRAME.h * scale) / 2 };
}
