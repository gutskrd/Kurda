/**
 * Hevalo: the app's deer standing on four legs facing forward, the same deer as the app icon from the antlers to the
 * freckles, with a body. His head is drawn on the icon's own grid (512 across) so the two overlay exactly; the body is
 * drawn on a smaller grid, where the head is 0.29 of that size, and `at` brings it onto the head's grid. Unlike the people
 * he is lit like a soft toy, with round radial light on the head and eyes as the icon is painted. His mouth is a small
 * line under the nose, which is the overlay, so every shape tucks under it.
 *
 * Character: a young deer, curious and quick, who hops when pleased, tilts his head when puzzled and pricks his ears at
 * anything new; cheeky in a sweet way, and kind at a miss. He has no brows, so his ears and lids do their work: ears up and
 * eyes wide when startled, one eye narrowed when weighing something up. He flicks an ear, sniffs, and rarely shows his
 * tongue.
 */
import type { Viseme } from '../lipsync/visemes.js';
import type { Pt } from '../art/svg.js';
import { linearAt, linearBox, n, radialBox } from '../art/svg.js';
import type { BrowState, CharacterArt, FigurePart, MouthShape } from './types.js';
import type { Knot } from './pen.js';
import { alpha, clipDef, clipped, curve, ellipse, fill, line, mirror, oval, part, symmetric, taper } from './pen.js';

const C = {
  fur: '#be7b41',
  lid: '#c78850',
  lidEdge: '#d6a05f',
  patch: '#eabc92',
  muzzle: '#e8c68f',
  muzzleLow: '#dfae7e',
  freckle: '#e8bb88',
  cream: '#f2d5a8',
  ear: '#97512a',
  earLow: '#b06f3a',
  earIn: '#f0d8b0',
  earFold: '#dcb189',
  antlerTop: '#5c3a30',
  antler: '#4c2d28',
  antlerFoot: '#3f2221',
  antlerLight: '#724d41',
  antlerDeep: '#3a1d1b',
  white: '#ffffff',
  whiteEdge: '#f2d4ae',
  pupil: '#4f2a23',
  nose: '#4a2a24',
  noseLight: '#7f5a51',
  nostril: '#371516',
  mouth: '#4a2822',
  lip: '#d4a070',
  tongue: '#d98477',
  teeth: '#fbf1e6',
  neck: '#a9622f',
  neckLow: '#c98747',
  body: '#c68c50',
  thigh: '#b97f46',
  shin: '#a86f3c',
  edge: '#8f5a2c',
  hind: '#935d34',
  shade: '#9a4a24',
  bibTop: '#e0b184',
  bib: '#e9cb9b',
  hoof: '#73503a',
  hoofLight: '#8a6447',
  hoofDeep: '#4e3324',
  hindHoof: '#472e21',
  rim: '#ffe7bd',
} as const;

/** His face is drawn about this upright line, in the icon's measure; his eyes sit a hair to one side, as in the icon. */
const AXIS = 255;
const EYE_AXIS = 253.5;

/** A point on the body's smaller grid, brought onto the head's. */
const at = (x: number, y: number): Pt => [(x - 118.55) / 0.29, (y - 183.8) / 0.29];
const atK = (pts: readonly (readonly [number, number, number?])[]): Knot[] => pts.map(([x, y, r]) => [...at(x, y), r ?? 1] as const);

// ─────────────────────────────────────────────────────────────── the body

/** Neck, chest and front legs as one outline, down to the hooves; the neck runs on up behind the head. */
const FRONT: Knot[] = atK([
  [220.1, 315.2], [222.5, 325.3], [226.1, 335.5], [233.3, 353], [242.7, 376.7], [247.5, 393.1], [248.9, 402.5], [249.2, 409.1], [247.6, 425.8], [244.7, 436.6],
  [241.7, 444.5], [236.7, 468.8], [228.2, 500.9], [227.4, 507.3], [228.6, 516.2], [228.6, 521.4], [227.7, 526.3],
  [225.1, 532.5], [224.2, 536.8], [222.2, 564.4], [222.1, 585.6], [224.3, 597.1], [224.1, 608.6], [227.6, 615.0],
  [229.1, 620.9], [228.2, 623.1], [225.3, 624.6], [223.6, 624.5], [220.6, 622.6, 0.4], [218.6, 624.7],
  [217.2, 624.9], [211.2, 622.4], [208.2, 619.6], [208.2, 604], [207.4, 600], [207.8, 596], [209.8, 588],
  [210.3, 580], [212.2, 576], [212.1, 556], [211.9, 552], [210.6, 548], [210.4, 536], [209.2, 532], [206.9, 528],
  [205.6, 520], [206.4, 512], [207.7, 508], [208.1, 504], [207.6, 488], [206.8, 484], [206.8, 476],
  [204.4, 454.2, 0.4], [199, 453], [193.4, 452.6], [187.8, 453], [182.6, 454.2, 0.4], [181.4, 464], [179.1, 504],
  [179.6, 508], [180.8, 512], [181.7, 520], [181.3, 524], [177.3, 536], [177.6, 548], [175.7, 552], [175.6, 556],
  [175.6, 576], [177.4, 580], [177.2, 584], [177.7, 588], [179.6, 596], [179.7, 600], [179.1, 604], [179.6, 610],
  [179.4, 619.1], [178.4, 621.0], [171.8, 624.6], [168.7, 625.0], [167.4, 623.3], [166.4, 623.0], [163.9, 624.5],
  [162.4, 624.7], [159.7, 623.4], [158.5, 621.8], [159.5, 616.6], [163.7, 608.0], [163.3, 598.4], [165.2, 586.6],
  [165.1, 564.4], [163.0, 534.7], [159.7, 525.0], [158.9, 520.8], [158.9, 514.8], [160.1, 508.6], [160.0, 504.2],
  [149.3, 462.3], [145.6, 444.5], [142.4, 436.0], [139.4, 425.4], [138.2, 416.1], [138.0, 405.9], [139.5, 393.6],
  [142.2, 382.6], [152.1, 353], [159.3, 335.5], [163.1, 325.3], [165.2, 315.2], [166, 300, 0.4], [220, 300, 0.4],
]);

/** The hind legs between the front legs, a shade darker; they run on under the front legs so no gap opens at their edges. */
const HIND_LEFT: Knot[] = atK([
  [180.3, 450, 0.4], [180.1, 460], [179.4, 464], [178.3, 480], [177.1, 504], [177.6, 508], [178.8, 512],
  [179.7, 520], [179.3, 524], [175.3, 536], [175.1, 540], [175.6, 548], [177.3, 552], [177.7, 556], [177.8, 572],
  [177.4, 576], [175.4, 580], [175.2, 584], [177.6, 596], [177.1, 606, 0.4], [187.9, 606, 0.4], [187.9, 604],
  [186.9, 600], [189.2, 592], [186.9, 580], [186.3, 564], [187.3, 540], [187.9, 532], [189.6, 520], [189.7, 512],
  [184.9, 496], [184.7, 492], [187.2, 472], [190.1, 456], [190.1, 450, 0.4],
]);

const HIND_RIGHT: Knot[] = atK([
  [206.6, 450, 0.4], [206.6, 456], [208.8, 476], [208.8, 484], [209.6, 488], [210.1, 504], [209.7, 508],
  [208.4, 512], [207.6, 520], [208.9, 528], [211.2, 532], [212.4, 536], [212.7, 540], [212.6, 548], [210.1, 552],
  [209.8, 560], [209.9, 576], [212.3, 580], [212.3, 584], [211.8, 588], [209.8, 596], [209.4, 600],
  [210.2, 606, 0.4], [199.6, 606, 0.4], [200.3, 600], [198.6, 592], [198.9, 588], [201.1, 576], [201.2, 564],
  [199.7, 536], [198.2, 520], [198.2, 512], [199.9, 504], [202.4, 496], [202.7, 492], [201.4, 480], [197.6, 456],
  [197.6, 450, 0.4],
]);

/** The cream of his chest and belly, from up behind the chin to between the legs. */
const BIB: Knot[] = atK([
  [190, 455.8], [181.5, 452.7], [178.3, 449.6], [172.4, 441.4], [168.2, 433.7], [165.1, 426.7], [162.4, 418.6],
  [160.2, 408.4], [159.2, 399], [159.4, 390], [161.1, 376.3], [165, 356.9], [168.9, 339.8], [172.6, 325.3],
  [173.9, 312.6], [174.5, 300, 0.4], [211.3, 300, 0.4], [211.9, 312.6], [213.1, 325.3], [216.9, 339.8], [221, 357.1], [225.9, 383.9], [227.4, 399], [226.6, 411],
  [223.8, 421.4], [219.8, 430.2], [215.8, 439.7], [211.4, 446], [205.9, 452.5], [197.5, 456.1], [192.6, 454.7],
]);

/** Where the head's shadow falls on the neck; behind the chin it runs on up. */
const CHIN_SHADE: Knot[] = symmetric([[AXIS, 380], [136, 380, 0.4], [148, 424], [161, 441], [174, 459], [190, 475], [220, 498], [AXIS, 510]], AXIS);

/** The front hooves, cloven, the split showing at the toe. */
const HOOF_LEFT: Knot[] = atK([
  [161.5, 624.1], [159.1, 622.5], [158.9, 619.7], [161.2, 612.9], [164.4, 608.5], [168.6, 607.3], [173.3, 608.1],
  [178.0, 611.1], [178.9, 613.2], [179.8, 613.8, 0.4], [179.0, 615.6], [179.0, 619.9], [177.4, 621.7],
  [170.6, 624.9], [168.6, 624.8], [166.8, 623.0], [163.3, 624.4],
]);

const HOOF_RIGHT: Knot[] = atK([
  [228.3, 622.7], [224.6, 624.5], [220.4, 622.6, 0.4], [218.6, 624.5], [217.6, 624.8], [209.9, 621.5],
  [208.2, 619.2], [208.1, 615.0], [204.9, 613.1, 0.15], [208.6, 612.8, 0.4], [208.7, 611.2], [207.6, 608.9],
  [208.1, 606.2, 0.4], [208.9, 606.2], [209.8, 607.4], [209.6, 610.1], [210.2, 610.7, 0.4], [216.9, 607.3],
  [219.3, 607.3], [223.5, 608.8], [227.8, 615.8], [228.9, 619.7],
]);

/** The hind hooves, darker, half hidden behind the front legs. */
const HIND_HOOF_LEFT: Knot[] = atK([
  [179.9, 613.7], [178.9, 613.2], [178.2, 610.9], [178.1, 607.4], [179.8, 604.5], [180.2, 600.6], [181.6, 600.0],
  [183.3, 600.5], [186.6, 603.0], [187.6, 605.7], [187.9, 608.8], [186.1, 611.2], [181.4, 613.5],
]);

const HIND_HOOF_RIGHT: Knot[] = atK([
  [207.3, 613.7], [201.2, 611.2], [199.6, 609.1], [199.6, 606.7], [200.7, 603.3], [205.9, 600.0], [206.9, 600.7],
  [208.1, 606.4], [207.6, 608.8], [208.8, 610.6], [208.5, 612.8],
]);

/** The same outline cut off straight under his chest, for a portrait from the antlers to the chest (a badge), the hidden legs left out rather than covered. */
const CHEST: Knot[] = atK([
  [220.1, 315.2], [222.5, 325.3], [226.1, 335.5], [233.3, 353], [242.7, 376.7], [247.5, 393.1], [248.9, 402.5], [249.2, 409.1], [247.6, 425.8], [244.7, 436.6],
  [241.7, 444.5], [236.7, 468.8], [236.2, 476, 0.4], [149.8, 476, 0.4], [149.3, 462.3], [145.6, 444.5], [142.4, 436.0],
  [139.4, 425.4], [138.2, 416.1], [138.0, 405.9], [139.5, 393.6], [142.2, 382.6], [152.1, 353], [159.3, 335.5],
  [163.1, 325.3], [165.2, 315.2], [166, 300, 0.4], [220, 300, 0.4],
]);

/** The body: neck, chest and legs, or with `legs` false only as far as the chest. */
function body(p: string, legs = true): string {
  const id = (name: string): string => `${p}${name}`;
  const [, neck] = at(0, 318);
  const [left] = at(137, 0);
  const [right] = at(249, 0);
  const [, foot] = at(0, 610);
  const [, bibTop] = at(0, 323);
  const [, bibMid] = at(0, 350);
  const [, hoofTop] = at(0, 606);
  const [, hoofEnd] = at(0, 626);
  const torso = `M${n(at(120, 0)[0])},${n(at(0, 290)[1])}H${n(at(266, 0)[0])}V${n(at(0, 470)[1])}H${n(at(120, 0)[0])}z`;
  return part(
    [
      // The fur darkens from the chest to the hooves, as in light from above.
      linearAt(id('fur'), [
        [0, C.neck],
        [0.12, C.neckLow],
        [0.22, C.body],
        [0.47, C.body],
        [0.6, C.thigh],
        [0.64, C.shin],
        [1, C.shin],
      ], 0, neck, 0, foot),
      linearAt(id('side'), [
        [0, C.edge, 0.55],
        [0.16, C.edge, 0],
        [0.84, C.edge, 0],
        [1, C.edge, 0.55],
      ], left, 0, right, 0),
      clipDef(id('figure'), curve(legs ? FRONT : CHEST)),
      radialBox(id('neckside'), [
        [0, C.edge, 0.2],
        [1, C.edge, 0],
      ]),
      linearAt(id('bib'), [
        [0, C.bibTop],
        [1, C.bib],
      ], 0, bibTop, 0, bibMid),
      ...(legs
        ? [
            linearAt(id('hoof'), [
              [0, C.hoofLight],
              [0.4, C.hoof],
              [1, C.hoofDeep],
            ], 0, hoofTop, 0, hoofEnd),
          ]
        : []),
    ],
    [
      ...(legs ? [fill(curve(HIND_LEFT) + curve(HIND_RIGHT), C.hind), fill(curve(HIND_HOOF_LEFT) + curve(HIND_HOOF_RIGHT), C.hindHoof)] : []),
      fill(curve(legs ? FRONT : CHEST), `url(#${id('fur')})`),
      // The sides of the body and neck turn from the light; the legs below are lit evenly.
      clipped(id('figure'), fill(torso, `url(#${id('side')})`)),
      // Each side of the neck softly in shade.
      clipped(id('figure'), ellipse(at(166.6, 0)[0], at(0, 332)[1], 34, 92, `url(#${id('neckside')})`) + ellipse(at(219.4, 0)[0], at(0, 332)[1], 34, 92, `url(#${id('neckside')})`)),
      fill(curve(BIB), `url(#${id('bib')})`),
      // The shadow the head throws on the neck, one clear step, as on the icon.
      clipped(id('figure'), fill(curve(CHIN_SHADE), C.shade, alpha(0.36))),
      ...(legs ? hooves(p) : []),
    ],
  );
}

/** Head and neck put in at a window: from over the antlers to well under the sill, so a hop never lifts a cut edge into view. */
export const NECK_BOX = { x: -15, y: -16, w: 540, h: 736 } as const;

/** Where the window's sill crosses his neck, a little under the chin before it widens into the chest. */
export const NECK_SILL = 600;

/** His body as far as the chest, with daylight behind him catching his neck's edges as it comes in over the sill. */
function neck(p: string): string {
  const id = `${p}neckrim`;
  return (
    body(p, false) +
    part(
      [linearAt(id, [[0, C.rim, 0], [1, C.rim, 0.8]], 0, NECK_SILL - 190, 0, NECK_SILL - 70)],
      [clipped(`${p}figure`, `<path d="${curve(CHEST)}" fill="none" stroke="url(#${id})" stroke-width="22"/>`)],
    )
  );
}

/** The front hooves, with the split between each one's two toes. */
function hooves(p: string): string[] {
  return [
    fill(curve(HOOF_LEFT) + curve(HOOF_RIGHT), `url(#${p}hoof)`),
    fill(
      taper(atK([[166.6, 616], [166.8, 620], [166.9, 623.4]]).map(([x, y]) => [x, y] as Pt), [0, 3, 4]) +
        taper(atK([[219, 616], [218.8, 620], [218.6, 623.6]]).map(([x, y]) => [x, y] as Pt), [0, 3, 4]),
      C.hoofDeep,
    ),
  ];
}

// ─────────────────────────────────────────────────────────────── the head

/** His left antler's outline (the right is its mirror); the shop's deer icon wears the same antlers. */
export const ANTLER: Knot[] = [
  [163.4, 160, 0],
  [151.2, 136, 0.4],
  [99.7, 113.6],
  [70.6, 74.6],
  [66.9, 26.9],
  [80.5, 2.7],
  [104.9, 2.9],
  [117, 21.5],
  [112.4, 47],
  [116.6, 61, 0.8],
  [125, 49],
  [135, 27.4],
  [169.3, 31.5],
  [168.7, 68.8],
  [151.6, 87, 0.5],
  [172.7, 91.1, 0.7],
  [180.2, 77.3],
  [197.3, 66.1],
  [219.7, 75.9],
  [221.6, 103.8],
  [199.3, 127.6, 0.5],
  [201.8, 140.9],
  [206, 160, 0],
];

/** The light on the top and inner edge of each tine, as the icon shows it: along the outline, then back inside it. */
const ANTLER_LIGHT: readonly (readonly Knot[])[] = [
  [[92, 0, 0], ...ANTLER.slice(6, 9), [114, 57, 0], [105, 47], [105, 14]],
  [[146, 24, 0], ANTLER[12]!, [168.7, 68.8, 0], [165, 46], [160, 32]],
  [[161, 92.6, 0], ...ANTLER.slice(15, 18), [211, 70, 0], [186, 80], [177, 94]],
];
/** The shade on the outer edge of each tine, drawn the same way. */
const ANTLER_DARK: readonly (readonly Knot[])[] = [
  [[151.2, 136, 0], ...ANTLER.slice(2, 5), [78, 5, 0], [73, 36], [92, 90], [140, 117]],
  [[119.4, 60, 0], ...ANTLER.slice(10, 12), [146, 24, 0], [137, 52], [125, 65]],
  [[213, 70.4, 0], ...ANTLER.slice(18, 20), [199.3, 127.6, 0], [193, 112], [210, 93]],
];

const EAR: Knot[] = [
  [142.6, 173],
  [137, 163.6],
  [130.6, 154.4],
  [122.4, 144.4],
  [112, 134.6],
  [99.4, 125.4],
  [85.4, 117.8],
  [69.6, 112.2],
  [48, 108.4],
  [22, 106.6],
  [8, 108.6, 0.7],
  [1.6, 116, 0.7],
  [1.2, 132],
  [2.4, 150],
  [5.4, 166],
  [10.4, 181],
  [17, 194],
  [25, 206],
  [35.6, 217],
  [48, 225.6],
  [63, 232.6],
  [80, 237.4],
  [100, 240],
  [118, 236],
  [128, 210],
  [138, 185],
];

const EAR_IN: Knot[] = [
  [17, 131.4], [23.5, 126.8], [46, 132.6], [76, 150], [98.4, 177.6], [108.4, 202.6], [109.6, 219.6], [103.6, 225],
  [81, 220], [51, 200], [31, 175], [18.8, 148],
];

/** The shaded fold along the ear's upper edge, ending in the tufts at its foot. */
const EAR_FOLD: Knot[] = [
  [27, 128.6, 0], [51, 141.6], [75, 162], [89, 183.4, 0], [66, 171.6, 0], [71.4, 182.8], [84.6, 193, 0], [72.4, 199.8, 0],
  [79, 211], [93.6, 220.4], [108.6, 223.8], [109.6, 207.6], [98.4, 177.6], [76, 150], [46, 132.6],
];

const HEAD: Knot[] = symmetric(
  [
    [AXIS, 137],
    [228, 139.4],
    [203, 145],
    [180, 153],
    [160, 162.6],
    [143, 173],
    [128, 188],
    [114, 208],
    [105, 228],
    [100, 248],
    [97.6, 268],
    [97, 288],
    [98.4, 310],
    [101.4, 330],
    [105.6, 348],
    [111.6, 364],
    [119, 378],
    [127.6, 391],
    [138.6, 403],
    [150, 414],
    [163, 425.4],
    [180, 437.6],
    [197, 449],
    [215, 460],
    [234, 469.4],
    [AXIS, 474],
  ],
  AXIS,
  // The icon's head is a touch fuller on its right; the face inside it stays centred.
).map(([x, y, r]) => [x > AXIS ? AXIS + (x - AXIS) * 1.016 : AXIS - (AXIS - x) * 1.005, y, r ?? 1] as const);

/** The muzzle, from the bridge of the nose out to its cheeks and down to the chin. */
const MUZZLE: Knot[] = symmetric(
  [
    [AXIS, 330], [238, 331], [227, 338], [219.6, 354], [208, 370], [196, 383], [189.6, 402], [192.6, 419], [203, 430], [210.6, 440],
    [219, 449], [234, 459], [AXIS, 463],
  ],
  AXIS,
);

/**
 * His head's outline drawn through its knots moved by `map`: the same curve as drawn when the map leaves them, and
 * smooth however it moves them, for his head turned aside (head-round.ts).
 */
export function hevaloHead(map: (x: number, y: number) => readonly [number, number]): string {
  return curve(
    HEAD.map(([x, y, r]) => {
      const [mx, my] = map(x, y);
      return [mx, my, r ?? 1] as const;
    }),
  );
}

/** His head's and resting ears' outlines, for shadows he throws on what is behind him (peek.ts). */
export const HEVALO_SILHOUETTE: { head: string; ears: readonly [string, string] } = {
  head: curve(HEAD),
  ears: [curve(EAR), curve(mirror(EAR, AXIS))],
};

/** What lies inside an ear, set on its own side: a little further out on the right. */
const inEar = (side: Side, k: readonly Knot[]): readonly Knot[] => (side === 'left' ? k : mirror(k, AXIS).map(([x, y, r]) => [x + 2.4, y, r] as Knot));

/** The cream inside each ear, as `ear` paints it, for a small drawing of him that listens (art/kurdish-signs.ts). */
export const HEVALO_EARS_IN: readonly [string, string] = [curve(inEar('left', EAR_IN)), curve(inEar('right', EAR_IN))];

/** Light freckles on each cheek, as on the icon. */
const FRECKLES: readonly (readonly [number, number, number, number, number])[] = [
  [130.4, 346.6, 9.6, 6.2, 48],
  [162.4, 361.8, 7.8, 5.2, 36],
  [143.4, 371.8, 6.6, 5.2, 46],
];

function freckles(): string {
  const one = ([x, y, rx, ry, deg]: readonly [number, number, number, number, number], flip: boolean): string => {
    const cx = flip ? 2 * AXIS - x : x;
    return ellipse(cx, y, rx, ry, C.freckle, ` transform="rotate(${flip ? -deg : deg} ${cx} ${y})"`);
  };
  return FRECKLES.map((f) => one(f, false) + one(f, true)).join('');
}

/** His sides are not quite mirrors: the right antler sits a little further out and is a little smaller. */
const rightAntler = (x: number, y: number): Pt => [374.4 + (x - 372.9) * 0.99, 80.6 + (y - 80.6) * 0.99];

/** His antlers on `sides`, lit from their tips to their feet, their edges light and dark. */
function litAntlers(id: string, sides: readonly Side[]): string {
  const top = Math.min(...ANTLER.map(([, y]) => y));
  const drawn = (shapes: readonly (readonly Knot[])[]): string =>
    sides.map((side) => shapes.map((k) => curve(side === 'left' ? k : mirror(k, AXIS).map(([x, y, r]) => [...rightAntler(x, y), r] as Knot))).join('')).join('');
  return part(
    [linearAt(id, [[0.3, C.antlerTop], [1, C.antlerFoot]], 0, top, 0, ANTLER_FOOT_LEFT.y)],
    [fill(drawn([ANTLER]), `url(#${id})`), fill(drawn(ANTLER_DARK), C.antlerDeep), fill(drawn(ANTLER_LIGHT), C.antlerLight)],
  );
}

/** The antlers, standing up behind the ears. */
function crown(p: string): string {
  return litAntlers(`${p}antlers`, ['left', 'right']);
}

/** The middle of each antler's foot, where it stands on the head. */
const ANTLER_FOOT_LEFT = { x: 179.8, y: 160 } as const;
const ANTLER_FOOT_RIGHT = (([x, y]) => ({ x, y }))(rightAntler(2 * AXIS - ANTLER_FOOT_LEFT.x, ANTLER_FOOT_LEFT.y));

/**
 * One antler on its own, lit like the pair by the same light from both tips to their feet, its foot run on down into the
 * head behind it, so a turning head never shows where the antler ends.
 */
function antler(p: string, side: Side): string {
  const id = `${p}antler-${side}`;
  const place = ([x, y]: Pt): Pt => (side === 'left' ? [x, y] : rightAntler(2 * AXIS - x, y));
  const foot = curve(([[164, 148, 0], [196, 148, 0], [194, 196], [166, 196]] as const).map(([x, y, r]) => [...place([x, y]), r ?? 1] as Knot));
  return part([], [fill(foot, `url(#${id})`), litAntlers(id, [side])]);
}

/** Where each ear meets the head and turns to twitch: low on its inner side, as a deer's does. */
const EAR_PIVOT_LEFT = { x: 120, y: 198 } as const;
const EAR_PIVOT_RIGHT = { x: 2 * AXIS - EAR_PIVOT_LEFT.x, y: EAR_PIVOT_LEFT.y } as const;

/** One ear with its cream inside and the fold. */
function ear(p: string, side: Side): string {
  const id = `${p}${side === 'left' ? 'earL' : 'earR'}`;
  return part(
    [linearAt(id, [[0, C.ear], [0.45, C.ear], [1, C.earLow]], 0, 106.6, 0, 240)],
    [fill(curve(side === 'left' ? EAR : mirror(EAR, AXIS)), `url(#${id})`), fill(curve(inEar(side, EAR_IN)), C.earIn), fill(curve(inEar(side, EAR_FOLD)), C.earFold)],
  );
}

/** The face's outline filled with its fur: what a turning head turns least. */
function faceOutline(p: string): string {
  const id = (name: string): string => `${p}${name}`;
  return part(
    [
      // One light, gold over the bridge of his nose and falling away to every side, as on the icon.
      radialBox(id('head'), [
        [0, '#eaca92'],
        [0.15, '#e6ba76'],
        [0.25, '#e0ae68'],
        [0.39, '#d89e55'],
        [0.53, '#cb8c49'],
        [0.67, '#c17d40'],
        [0.81, '#b46f35'],
        [1, '#a85e2f'],
      ], 0.4975, 0.64, 0.645),
    ],
    [fill(curve(HEAD), `url(#${id('head')})`)],
  );
}

/** What lies on the face (the light round and under each eye, the muzzle, the freckles), which a turning head carries furthest. */
function faceFeatures(p: string): string {
  const id = (name: string): string => `${p}${name}`;
  return part(
    [
      // The lighter fur round each eye, clearest over it and gone below, where the face's own light is as bright.
      linearBox(id('patch'), [
        [0, C.patch, 0.32],
        [0.5, C.patch, 0.22],
        [1, C.patch, 0],
      ]),
      linearBox(id('muzzle'), [
        [0, C.muzzle, 0],
        [0.26, C.muzzle],
        [0.7, C.muzzle],
        [1, C.muzzleLow],
      ]),
    ],
    [
      ellipse(EYE_AXIS - 79.5, 275, 59.5, 76, `url(#${id('patch')})`),
      ellipse(EYE_AXIS + 79.5, 275, 59.5, 76, `url(#${id('patch')})`),
      fill(curve(MUZZLE), `url(#${id('muzzle')})`),
      freckles(),
    ],
  );
}

/** Each side of his head's outline, top to bottom, for measuring its width. */
const HEAD_SIDES: Record<Side, readonly Knot[]> = {
  left: HEAD.filter(([x]) => x <= AXIS).sort((a, b) => a[1] - b[1]),
  right: HEAD.filter(([x]) => x >= AXIS).sort((a, b) => a[1] - b[1]),
};

/** His head's half-width at height `y`, from its outline (wider on his right by a hair, as drawn): a slice of the head there. */
export function headHalfWidth(y: number, side: Side = 'left'): number {
  const pts = HEAD_SIDES[side];
  if (y <= pts[0]![1]) return Math.abs(pts[0]![0] - AXIS);
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    if (y <= y1) return Math.abs(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1) - AXIS);
  }
  return Math.abs(pts[pts.length - 1]![0] - AXIS);
}

function face(p: string): string {
  return faceOutline(p) + faceFeatures(p);
}

function head(p: string): string {
  return crown(p) + ear(p, 'left') + ear(p, 'right') + face(p);
}

// ─────────────────────────────────────────────────────────────── the eyes

/** Each eye's white: its middle and its half-width and half-height. */
const EYE_WHITE = { y: 281, rx: 52.4, ry: 60.6, apart: 75 } as const;

/** Each pupil as drawn: turned in toward the other as on the icon, its light to the upper left. */
const PUPIL = { y: 281.8, rx: 22.7, ry: 34.2, apart: 60 } as const;
/** The light in each pupil, high on its left, reaching over its edge into the white as on the icon. */
const PUPIL_LIGHT = { dx: -10.8, dy: -15.4, rx: 10, ry: 12 } as const;

/** The lid's colour, warming to the fur round the eye at its edge. */
const lidLight = (id: string): string =>
  radialBox(id, [
    [0, C.lid],
    [0.8, C.lid],
    [1, C.lidEdge],
  ], 0.5, 0.4, 0.55);

type Side = 'left' | 'right';
const SIDES: readonly Side[] = ['left', 'right'];

/** The middle of an eye's white. */
const eyeX = (side: Side): number => (side === 'left' ? EYE_AXIS - EYE_WHITE.apart : EYE_AXIS + EYE_WHITE.apart);

/** The whites of the eyes, empty: both, or the side asked for; `wide` makes them a little taller and wider, as a startled eye is. */
function whites(sides: readonly Side[] = SIDES, wide = false): string {
  return sides.map((side) => ellipse(eyeX(side), EYE_WHITE.y, EYE_WHITE.rx + (wide ? 2 : 0), EYE_WHITE.ry + (wide ? 7 : 0), C.white)).join('');
}

/** One pupil and its light, on the same side in both as one light falls on them; smaller by `scale` when startled. */
function pupil(side: Side, scale = 1): string {
  const x = side === 'left' ? EYE_AXIS - PUPIL.apart : EYE_AXIS + PUPIL.apart;
  const dx = PUPIL_LIGHT.dx * scale;
  return (
    ellipse(x, PUPIL.y, PUPIL.rx * scale, PUPIL.ry * scale, C.pupil) + fill(oval(x + dx, PUPIL.y + PUPIL_LIGHT.dy * scale, PUPIL_LIGHT.rx * scale, PUPIL_LIGHT.ry * scale), C.white)
  );
}

function eyesOpen(): string {
  return whites() + pupil('left') + pupil('right');
}

/** Startled: the whites a little bigger and the pupils small, so more white shows all round. */
function eyesWide(): string {
  return whites(SIDES, true) + pupil('left', 0.8) + pupil('right', 0.8);
}

/** The lids half down, from the brow to about each eye's middle, closing along a soft dark edge. */
function lidsHalf(p: string): string {
  const id = (name: string): string => `${p}${name}`;
  const edge = (cx: number): string =>
    taper(
      [
        [cx - 52, 266],
        [cx - 26, 276],
        [cx, 279],
        [cx + 26, 276],
        [cx + 52, 266],
      ],
      [1.4, 5, 6, 5, 1.4],
    );
  // The lid comes down to a soft curve, lowest in the middle, as a sleepy eye's does.
  const cover = (cx: number): string =>
    `M${n(cx - 60)},${n(200)}H${n(cx + 60)}V${n(264)}C${n(cx + 40)},${n(275)} ${n(cx + 20)},${n(278)} ${n(cx)},${n(278)}C${n(cx - 20)},${n(278)} ${n(cx - 40)},${n(275)} ${n(cx - 60)},${n(264)}z`;
  return part(
    [lidLight(id('lidHalf')), clipDef(id('halfL'), cover(EYE_AXIS - EYE_WHITE.apart)), clipDef(id('halfR'), cover(EYE_AXIS + EYE_WHITE.apart))],
    [
      clipped(id('halfL'), ellipse(EYE_AXIS - EYE_WHITE.apart, EYE_WHITE.y, EYE_WHITE.rx + 1, EYE_WHITE.ry + 1, `url(#${id('lidHalf')})`)),
      clipped(id('halfR'), ellipse(EYE_AXIS + EYE_WHITE.apart, EYE_WHITE.y, EYE_WHITE.rx + 1, EYE_WHITE.ry + 1, `url(#${id('lidHalf')})`)),
      fill(edge(EYE_AXIS - EYE_WHITE.apart) + edge(EYE_AXIS + EYE_WHITE.apart), C.pupil, alpha(0.85)),
    ],
  );
}

/** A blink: the lids down over each eye in the fur's light colour, closed along a soft dark line. */
function eyesClosed(p: string): string {
  const id = (name: string): string => `${p}${name}`;
  const lid = (cx: number): string =>
    taper(
      [
        [cx - 46, 292],
        [cx - 25, 307],
        [cx, 312],
        [cx + 25, 307],
        [cx + 46, 292],
      ],
      [2, 6.4, 7.4, 6.4, 2],
    );
  return part(
    [lidLight(id('lid'))],
    [
      ellipse(EYE_AXIS - EYE_WHITE.apart, EYE_WHITE.y, EYE_WHITE.rx + 1, EYE_WHITE.ry + 1, `url(#${id('lid')})`),
      ellipse(EYE_AXIS + EYE_WHITE.apart, EYE_WHITE.y, EYE_WHITE.rx + 1, EYE_WHITE.ry + 1, `url(#${id('lid')})`),
      fill(lid(EYE_AXIS - EYE_WHITE.apart) + lid(EYE_AXIS + EYE_WHITE.apart), C.pupil),
    ],
  );
}

/** A smiling lid over each eye asked for: shut, the meeting line curved up instead of down, as when a face beams. */
function happyLids(p: string, tag: string, sides: readonly Side[]): string {
  const id = `${p}${tag}`;
  const arc = (cx: number): string =>
    taper(
      [
        [cx - 42, 304],
        [cx - 24, 284],
        [cx, 276],
        [cx + 24, 284],
        [cx + 42, 304],
      ],
      [2.4, 7, 8.4, 7, 2.4],
    );
  return part(
    [lidLight(id)],
    [...sides.map((side) => ellipse(eyeX(side), EYE_WHITE.y, EYE_WHITE.rx + 1, EYE_WHITE.ry + 1, `url(#${id})`)), fill(sides.map((side) => arc(eyeX(side))).join(''), C.pupil)],
  );
}

function eyesHappy(p: string): string {
  return happyLids(p, 'lidHappy', SIDES);
}

/** A wink: the left eye shut in a smile, the right one open and looking at you. */
function eyesWink(p: string): string {
  return whites(['right']) + pupil('right') + happyLids(p, 'lidWink', ['left']);
}

/**
 * A lid lowered partway over one eye on a slant: `outer` and `inner` say how far down the eye (0 to 1) it comes at each
 * corner. With no brows, a narrowed eye says what a brow would: one narrowed is him weighing you up, both narrowed a
 * little and lower toward the nose a small frown.
 */
function lidSlant(p: string, tag: string, side: Side, outer: number, inner: number): string {
  const id = `${p}${tag}`;
  const cx = eyeX(side);
  const top = EYE_WHITE.y - EYE_WHITE.ry;
  const tall = 2 * EYE_WHITE.ry;
  const [atLeft, atRight] = side === 'left' ? [outer, inner] : [inner, outer];
  const yl = top + tall * atLeft;
  const yr = top + tall * atRight;
  // The lid closes along a soft curve, sagging a little below the line between its corners.
  const mid = (yl + yr) / 2 + 8;
  const cover =
    `M${n(cx - 60)},${n(200)}H${n(cx + 60)}V${n(yr)}C${n(cx + 40)},${n(yr + (mid - yr) * 0.75)} ${n(cx + 20)},${n(mid)} ${n(cx)},${n(mid)}` +
    `C${n(cx - 20)},${n(mid)} ${n(cx - 40)},${n(yl + (mid - yl) * 0.75)} ${n(cx - 60)},${n(yl)}z`;
  const edge = taper(
    [
      [cx - 52, yl + (mid - yl) * 0.14 + 2],
      [cx - 26, yl + (mid - yl) * 0.86 + 1],
      [cx, mid + 1],
      [cx + 26, yr + (mid - yr) * 0.86 + 1],
      [cx + 52, yr + (mid - yr) * 0.14 + 2],
    ],
    [1, 3.8, 4.6, 3.8, 1],
  );
  // A lighter line than a blink's, so the look stays thoughtful rather than stern.
  return part(
    [lidLight(id), clipDef(`${id}C`, cover)],
    [clipped(`${id}C`, ellipse(cx, EYE_WHITE.y, EYE_WHITE.rx + 1, EYE_WHITE.ry + 1, `url(#${id})`)), fill(edge, C.pupil, alpha(0.7))],
  );
}

/** His stand-in for brows: nothing for raised, one eye narrowed for `one`, both drawn down toward the nose for `knit`. */
function deerBrows(p: string): Record<BrowState, string> {
  return {
    neutral: '',
    raised: '',
    one: lidSlant(p, 'lidOne', 'left', 0.3, 0.3),
    knit: lidSlant(p, 'lidKnitL', 'left', 0.12, 0.24) + lidSlant(p, 'lidKnitR', 'right', 0.12, 0.24),
  };
}

// ─────────────────────────────────────────────────────────────── the mouth

/** The nose, drawn over the mouth so every mouth starts under it. */
function nose(p: string): string {
  const id = (name: string): string => `${p}${name}`;
  const shape: Knot[] = symmetric(
    [
      [AXIS, 361.8],
      [242.9, 362.3],
      [228, 364.6],
      [218.6, 367.3],
      [213, 371.6],
      [210.4, 378.6],
      [210.6, 386],
      [211.8, 391.6],
      [214.2, 396.6],
      [218.8, 402.4],
      [232.4, 414],
      [246.8, 421],
      [AXIS, 422.6],
    ],
    AXIS,
  );
  return part(
    [
      linearBox(id('nose'), [
        [0, '#5a3930'],
        [0.5, '#482824'],
        [1, '#3f1d1c'],
      ]),
    ],
    [fill(curve(shape), `url(#${id('nose')})`), ellipse(AXIS, 373.4, 28, 7.2, C.noseLight), ellipse(227.4, 398.6, 7, 7.6, C.nostril, alpha(0.45)), ellipse(2 * AXIS - 227.4, 398.6, 7, 7.6, C.nostril, alpha(0.45))],
  );
}

/**
 * The mouth at rest and pressed shut: down from the nose, then out and a little down, full along its length and thin at
 * the corners. `sag` is its depth below `y`; `w` its fullest.
 */
function mouthTaper(y: number, hw: number, sag: number, w: number): string {
  // Along each side: how far out, how far down (in parts of `sag`) and how thick (in parts of `w`).
  const at: readonly (readonly [number, number, number])[] = [
    [1, 0.42, 0.1],
    [0.82, 0.78, 0.68],
    [0.54, 0.92, 1],
    [0.2, 0.36, 1],
  ];
  const side = (k: number): Pt[] => at.map(([f, d]) => [AXIS + k * hw * f, y + sag * d] as Pt);
  const thick = at.map(([, , t]) => t * w);
  return line(`M${AXIS},414V${y - 1}`, C.mouth, w * 0.85) + fill(taper([...side(-1), [AXIS, y + sag * 0.16], ...side(1).reverse()], [...thick, w, ...thick.reverse()]), C.mouth);
}

/**
 * The mouth line: down from the nose, then a soft curve out to either side as one round-ended stroke. `y` is where it
 * leaves the middle, `hw` how far out it reaches, `dip` how far the middle sags and `lift` how far the corners turn up.
 */
function mouthLine(y: number, hw: number, dip: number, lift: number, width = 5.2): string {
  const side = (k: number): Knot[] => [
    [AXIS + k * hw, y + dip * 0.6 - lift],
    [AXIS + k * hw * 0.82, y + dip],
    [AXIS + k * hw * 0.5, y + dip * 0.95],
    [AXIS + k * hw * 0.18, y + dip * 0.45],
  ];
  const d = curve([...side(-1), [AXIS, y, 0], ...side(1).reverse()], false);
  return line(`M${AXIS},414V${y}${d}`, C.mouth, width);
}

interface DeerOpening {
  /** half the opening's width, where its corners sit, and how far down it reaches */
  hw: number;
  corner: number;
  bottom: number;
  /** a round mouth (o, u) instead of one opening beneath the mouth line */
  round?: boolean;
  /** how high the tongue comes; `tip` lifts it to the teeth */
  tongue: number;
  tip?: boolean;
  /** how much of the upper and lower front teeth shows */
  teeth?: number;
  lower?: number;
}

/**
 * Openings sized against each other as the people's are: `a` widest and deepest, `o` round, `u` small and pushed forward,
 * `i` spread with teeth showing, `etc` teeth nearly together, `l` the tongue lifted.
 */
const DEER_OPEN: Record<Exclude<Viseme, 'rest' | 'mbp' | 'fv'>, DeerOpening> = {
  a: { hw: 46, corner: 437, bottom: 486, tongue: 16 },
  e: { hw: 43, corner: 435, bottom: 468, tongue: 11, teeth: 12 },
  i: { hw: 44, corner: 432, bottom: 458, tongue: 0, teeth: 12, lower: 9 },
  o: { hw: 23, corner: 447, bottom: 472, round: true, tongue: 9 },
  u: { hw: 13, corner: 444, bottom: 458, round: true, tongue: 0 },
  etc: { hw: 39, corner: 434, bottom: 455, tongue: 0, teeth: 11, lower: 9 },
  l: { hw: 37, corner: 435, bottom: 467, tongue: 22, tip: true, teeth: 10 },
};

const TOP = 429;

function deerOpen(o: DeerOpening, clipId: string): string {
  const { hw, corner, bottom } = o;
  const hole: Knot[] = o.round
    ? [
        [AXIS, TOP],
        [AXIS + hw, corner],
        [AXIS, bottom],
        [AXIS - hw, corner],
      ]
    : [
        [AXIS, TOP, 0.4],
        [AXIS + hw * 0.5, corner + 2],
        [AXIS + hw, corner, 0.4],
        [AXIS + hw * 0.6, bottom - (bottom - corner) * 0.2],
        [AXIS, bottom],
        [AXIS - hw * 0.6, bottom - (bottom - corner) * 0.2],
        [AXIS - hw, corner, 0.4],
        [AXIS - hw * 0.5, corner + 2],
      ];
  const d = curve(hole);
  const inner = [fill(`M${AXIS - hw - 6},${TOP - 12}h${2 * hw + 12}v${bottom - TOP + 24}h${-2 * hw - 12}z`, C.mouth)];
  if (o.tongue > 0) {
    const t = o.tip
      ? curve([
          [AXIS - hw * 0.8, bottom + 10],
          [AXIS - hw * 0.45, bottom - o.tongue * 0.6],
          [AXIS, TOP + (o.teeth ?? 0) + 4],
          [AXIS + hw * 0.45, bottom - o.tongue * 0.6],
          [AXIS + hw * 0.8, bottom + 10],
        ])
      : oval(AXIS, bottom + o.tongue * 0.25, hw * 0.62, o.tongue);
    inner.push(fill(t, C.tongue));
  }
  if (o.teeth) {
    // Two small front teeth under the nose, parted down the middle.
    inner.push(fill(`M${AXIS - 19},${TOP - 10}h38v${10 + o.teeth}h-38z`, C.teeth), line(`M${AXIS},${TOP}v${o.teeth}`, C.whiteEdge, 2));
  }
  if (o.lower) inner.push(fill(`M${AXIS - 17},${bottom + 10}v${-10 - o.lower}h34v${10 + o.lower}z`, C.teeth));
  // The lip round the opening, in the muzzle's shaded tone.
  const lip = o.round ? oval(AXIS, (TOP + bottom) / 2 + 1, hw + 5.5, (bottom - TOP) / 2 + 5.5) : curve([[AXIS - hw - 3, corner - 1], [AXIS, bottom + 6], [AXIS + hw + 3, corner - 1]]);
  return part(
    [clipDef(clipId, d)],
    [fill(lip, C.lip), clipped(clipId, inner.join('')), o.round ? line(`M${AXIS},414V${TOP + 1}`, C.mouth, 5.2) : mouthLine(TOP, hw + 3, corner - TOP + 1, 0, 4.6)],
  );
}

/** The grin: the mouth pulled wide and shallow, both rows of teeth showing, corners up by the line it hangs from. */
const DEER_GRIN: DeerOpening = { hw: 52, corner: 428, bottom: 462, tongue: 0, teeth: 13, lower: 11 };

/**
 * The tongue poked out: the rest line drawn over its root so it comes from under the lip, hanging over the muzzle's chin,
 * round at the tip with a furrow down the middle.
 */
function tongueOut(): string {
  const tongue = curve([
    [AXIS - 14, 436, 0.3],
    [AXIS - 21, 448],
    [AXIS - 13, 466],
    [AXIS, 471],
    [AXIS + 13, 466],
    [AXIS + 21, 448],
    [AXIS + 14, 436, 0.3],
    [AXIS, 433],
  ]);
  return part(
    [],
    [fill(tongue, C.tongue), fill(taper([[AXIS, 441], [AXIS, 453], [AXIS, 465]], [0, 4.2, 0]), C.mouth, alpha(0.3)), mouthTaper(428.5, 46, 10, 7.4)],
  );
}

function deerMouths(p: string): Record<MouthShape, string> {
  const id = (v: MouthShape): string => `${p}mouth-${v}`;
  return {
    rest: mouthTaper(428.5, 46, 10, 7.4),
    // Pressed: the same line drawn flatter and firmer.
    mbp: mouthTaper(429, 40, 5, 8.4),
    // The lower lip drawn up under the front teeth.
    fv: part(
      [],
      [
        fill(curve([[AXIS - 22, 433], [AXIS, 429], [AXIS + 22, 433], [AXIS + 18, 447], [AXIS, 450], [AXIS - 18, 447]]), C.mouth),
        fill(`M${AXIS - 14},428h28v13h-28z`, C.teeth),
        line(`M${AXIS},430V441`, C.whiteEdge, 2),
        fill(curve([[AXIS - 25, 440], [AXIS, 437.4], [AXIS + 25, 440], [AXIS + 16, 450], [AXIS, 452], [AXIS - 16, 450]]), C.lip),
        mouthLine(429, 38, 5, 0, 4.8),
      ],
    ),
    l: deerOpen(DEER_OPEN.l, id('l')),
    etc: deerOpen(DEER_OPEN.etc, id('etc')),
    a: deerOpen(DEER_OPEN.a, id('a')),
    e: deerOpen(DEER_OPEN.e, id('e')),
    i: deerOpen(DEER_OPEN.i, id('i')),
    o: deerOpen(DEER_OPEN.o, id('o')),
    u: deerOpen(DEER_OPEN.u, id('u')),
    grin: deerOpen(DEER_GRIN, id('grin')),
    tongue: tongueOut(),
  };
}

/** Hevalo far off: antlers, ears, head and muzzle, the body with its cream bib, and the hooves, each one flat tone. */
export const HEVALO_FIGURE: readonly FigurePart[] = [
  { shapes: [HIND_LEFT, HIND_RIGHT], colour: C.hind },
  { shapes: [HIND_HOOF_LEFT, HIND_HOOF_RIGHT], colour: C.hindHoof },
  { shapes: [FRONT], colour: C.body },
  { shapes: [BIB], colour: C.bib },
  { shapes: [HOOF_LEFT, HOOF_RIGHT], colour: C.hoof },
  { shapes: [ANTLER, mirror(ANTLER, AXIS).map(([x, y, r]) => [...rightAntler(x, y), r] as Knot)], colour: C.antler },
  { shapes: [EAR, mirror(EAR, AXIS), HEAD], colour: C.fur },
  { shapes: [MUZZLE], colour: C.muzzle },
];

export function drawHevalo(p: string): CharacterArt {
  const outline = faceOutline(p);
  const features = faceFeatures(p);
  const crownAndEars = head(p);
  return {
    id: 'hevalo',
    name: 'Hevalo',
    viewBox: { x: -14, y: -14, w: 540, h: 1556 },
    bust: { x: -15, y: -16, w: 540, h: 540 },
    // Antlers to the tops of his legs: the chest and its cream, standing.
    half: { x: -14, y: -14, w: 540, h: 1034 },
    headPivot: { x: AXIS, y: 446 },
    body: body(p),
    chest: body(p, false),
    neck: { box: NECK_BOX, sill: NECK_SILL, body: neck(p) },
    head: crownAndEars,
    eyes: { open: eyesOpen(), half: whites() + pupil('left') + pupil('right') + lidsHalf(p), closed: eyesClosed(p), happy: eyesHappy(p), wink: eyesWink(p), wide: eyesWide() },
    mouths: deerMouths(p),
    overlay: nose(p),
    // His brows are his lids, so the head has none to leave out.
    brows: { bare: crownAndEars, states: deerBrows(p) },
    rig: {
      face: outline + features,
      faceLayers: { outline, features, shape: curve(HEAD) },
      crown: crown(p),
      antlers: {
        left: { art: antler(p, 'left'), pivot: ANTLER_FOOT_LEFT },
        right: { art: antler(p, 'right'), pivot: ANTLER_FOOT_RIGHT },
      },
      ears: {
        left: { art: ear(p, 'left'), pivot: EAR_PIVOT_LEFT },
        right: { art: ear(p, 'right'), pivot: EAR_PIVOT_RIGHT },
      },
      look: {
        whites: whites(),
        left: {
          art: pupil('left'),
          rest: { x: EYE_AXIS - PUPIL.apart, y: PUPIL.y },
          centre: { x: EYE_AXIS - EYE_WHITE.apart, y: EYE_WHITE.y },
        },
        right: {
          art: pupil('right'),
          rest: { x: EYE_AXIS + PUPIL.apart, y: PUPIL.y },
          centre: { x: EYE_AXIS + EYE_WHITE.apart, y: EYE_WHITE.y },
        },
        // As far as a pupil goes and stays inside its white, with a little white left round it.
        reach: { x: EYE_WHITE.rx - PUPIL.rx - 8, y: EYE_WHITE.ry - PUPIL.ry - 9 },
        half: lidsHalf(p),
      },
      sniff: { x: AXIS, y: 392 },
    },
  };
}
