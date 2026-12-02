/**
 * Xezîne, the gift vault (vault.ts), drawn as the door to it: a carved walnut door of two leaves under a sandstone arch,
 * as an old house in Amed or Mêrdîn has, studded and strapped in brass, on a stone step. For someone who could join
 * Hevalo+ it hangs shut on a brass padlock with the member's gold rosette (plus-medal.ts) on its face; for a member a
 * brass latch holds it, which lifts as the leaves swing in on a warm room of shelves, a hanging lamp and a heap of Zêr.
 * Painted in the gifts' gouache (gift-paint.ts): flat colour with one step of light and one of shade, no gradients.
 *
 * Built as layers over one 120-unit stage, back to front, each with the point it turns about, and played as tracks of
 * keys like the gold unwrap's (plus-unwrap.ts), so both apps move them by transform and opacity alone. Under Reduce
 * Motion nothing plays: the open door is shown and fades in. Selling ends in the coins' moment (`vaultCoinsPlay`): Zêr
 * flying into the balance as it counts up.
 */
import { GIFT_REDUCED_MOTION_MS } from '../gifts.js';
import type { HapticEvent } from '../haptics.js';
import { giftLoop, giftLoopPoseAt, giftLoopPulse, type GiftLoopBeat, type GiftLoopKey, type GiftLoopPose } from './gift-loop.js';
import { brush, ellipse, outline, paint, polygon, roundish, runs, side, streaks, touch, tremble, within, type Rnd } from './gift-paint.js';
import { paintMedal } from './plus-medal.js';
import { CANVAS, Drawing, checkSize, prefixFor, seeded, type Pt } from './svg.js';

/** The layers, back to front. */
export const VAULT_DOOR_PARTS = ['shadow', 'inside', 'leafLeft', 'leafRight', 'frame', 'spill', 'latch', 'lock', 'sparkle'] as const;
export type VaultDoorPart = (typeof VAULT_DOOR_PARTS)[number];

/** How the door is seen: hung on the padlock for someone who could join, held by the latch, or standing open. */
export const VAULT_DOOR_STATES = ['locked', 'shut', 'open'] as const;
export type VaultDoorState = (typeof VAULT_DOOR_STATES)[number];

/** A layer's box on the stage, in its units. */
export interface VaultDoorBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VaultDoorLayer {
  id: VaultDoorPart;
  box: VaultDoorBox;
  /** defs and shapes, without the `<svg>` round them, drawn in stage units */
  markup: string;
}

export interface VaultDoorDrawing {
  view: VaultDoorBox;
  /** Where each part turns and scales: a leaf on its hinge, the latch on its pin. */
  pivots: Readonly<Record<VaultDoorPart, Pt>>;
  layers: Readonly<Record<VaultDoorPart, VaultDoorLayer>>;
}

export const VAULT_DOOR_VIEW: VaultDoorBox = { x: 0, y: 0, w: CANVAS, h: CANVAS };

/** The arch: its middle, the opening's radius and the stone's outer one, where it springs, and the sill and step. */
const ARCH = { cx: 60, cy: 50, r: 33, outer: 44, sill: 108, step: 115 } as const;
const X0 = ARCH.cx - ARCH.r;
const X1 = ARCH.cx + ARCH.r;
/** How narrow a leaf looks swung in against its jamb, as a share of its width shut. */
export const VAULT_DOOR_OPEN_SX = 0.22;

const STONE = { base: '#d9ba8c', light: '#efd8ae', shade: '#b8946a', deep: '#8a6744', joint: '#a8845b' } as const;
const WALNUT = { base: '#6e3f22', light: '#8f5732', shade: '#4d2914', deep: '#2e1609', carve: '#3a1d0c', grain: '#5b321a' } as const;
const BRASS = { base: '#d8a33b', light: '#ffe08a', shade: '#9d6a16', deep: '#674210' } as const;
/** The room inside, from its dark corners to the lamp's light. */
const ROOM = { dark: '#341709', far: '#6e3414', warm: '#b05e22', lit: '#e09a3e', glow: '#f8cd7a', hot: '#fff1c9' } as const;
const COIN = { base: '#f2bb2c', light: '#ffe58e', shade: '#c78512' } as const;
const SHELF = { top: '#c9843d', front: '#7a4321' } as const;

/** Points round an arc of the arch's circle at radius `r`, from `a0` to `a1` degrees (0 is right, 90 down). */
function arc(r: number, a0: number, a1: number, count = 12): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= count; i++) {
    const a = ((a0 + ((a1 - a0) * i) / count) * Math.PI) / 180;
    out.push([ARCH.cx + Math.cos(a) * r, ARCH.cy + Math.sin(a) * r]);
  }
  return out;
}

/** The doorway's outline at radius `r`, down to `bottom`: its two straight sides and the round head. */
const doorway = (r: number, bottom: number): Pt[] => [[ARCH.cx - r, bottom], ...arc(r, 180, 360, 24), [ARCH.cx + r, bottom]];

/** A point of the left leaf mirrored to the right one. */
const mirrorX = ([x, y]: Pt): Pt => [CANVAS - x, y];

/** A leaf's point drawn swung in by `sx` about its hinge, the jamb on the side it hangs from. */
const swing = (toward: -1 | 1, sx: number) => ([x, y]: Pt): Pt => {
  const hinge = toward === -1 ? X0 : X1;
  return [hinge + (x - hinge) * sx, y];
};

/** A rectangle's corners, as a cut edge's run of points. */
const rect = (x0: number, y0: number, x1: number, y1: number, step = 3): Pt[] => runs([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], step);

/** An eight-pointed star of two squares, the carver's favourite on a door panel, as its two squares' corners. */
function starPts([cx, cy]: Pt, r: number): Pt[][] {
  return [0, 45].map((turn) =>
    [0, 1, 2, 3].map((i): Pt => {
      const a = ((turn + i * 90) * Math.PI) / 180;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }),
  );
}
const star = (c: Pt, r: number, at: (p: Pt) => Pt = (p) => p): string => starPts(c, r).map((sq) => polygon(sq.map(at))).join('');

/** A lozenge, as the kilim's motif is cut into a panel. */
const lozenge = ([cx, cy]: Pt, w: number, h: number, at: (p: Pt) => Pt = (p) => p): string =>
  polygon(([[cx - w, cy], [cx, cy - h], [cx + w, cy], [cx, cy + h]] as Pt[]).map(at));

// ─────────────────────────────────────────────────────────────── the parts

/** The floor's shadow under the step, and the step's under the door. */
function shadow(dr: Drawing, rnd: Rnd): void {
  paint(dr, outline(roundish(60, ARCH.step + 0.4, 52, 3, rnd, { wobble: 0.03, tremor: 0.3 })), '#2a2140', 0.16);
}

/** The room behind the door: warm dark, lit from a lamp hanging in the head of the arch, shelves of gifts and a heap of Zêr. */
function inside(dr: Drawing, rnd: Rnd): void {
  const room = doorway(ARCH.r, ARCH.sill);
  paint(dr, polygon(room), ROOM.dark);
  within(dr, polygon(room), () => {
    // the back wall, warm where the lamp reaches it, and the floor darker under the hoard
    paint(dr, polygon(doorway(ARCH.r - 3, ARCH.sill)), ROOM.far);
    paint(dr, ellipse(60, 38, 24, 22), ROOM.warm);
    paint(dr, ellipse(60, 34, 13, 12), ROOM.lit, 0.9);
    paint(dr, ellipse(60, 31, 6, 6), ROOM.glow, 0.9);
    paint(dr, polygon([[X0, 98], [X1, 98], [X1, ARCH.sill], [X0, ARCH.sill]]), ROOM.dark, 0.55);
    // the lamp: its chain, its brass cage and the flame
    paint(dr, brush([[60, 16], [60, 24]], 0.7, rnd, { start: 1, end: 1, peak: 0.5, count: 4 }), BRASS.deep);
    paint(dr, polygon([[56.5, 25], [63.5, 25], [65, 30], [62.5, 35], [57.5, 35], [55, 30]]), BRASS.shade);
    paint(dr, polygon([[57.5, 26.5], [62.5, 26.5], [63.4, 30], [61.6, 33.6], [58.4, 33.6], [56.6, 30]]), ROOM.hot);
    paint(dr, ellipse(60, 30.2, 1.6, 2.4), '#ffffff');
    paint(dr, polygon([[57, 24], [63, 24], [62, 25.4], [58, 25.4]]), BRASS.base);
    for (const y of [61, 83]) shelf(dr, y);
    upperShelf(dr, rnd);
    lowerShelf(dr, rnd);
    hoard(dr, rnd);
  });
}

/** A shelf across the back wall, its lit top and its front. */
function shelf(dr: Drawing, y: number): void {
  paint(dr, polygon([[31, y - 1.4], [89, y - 1.4], [90, y], [30, y]]), SHELF.top);
  paint(dr, polygon([[30, y], [90, y], [90, y + 2.4], [30, y + 2.4]]), SHELF.front);
}

/** The upper shelf: a teal jug, a rose in a glass, a small samovar and a wrapped gift. */
function upperShelf(dr: Drawing, rnd: Rnd): void {
  const y = 59.6;
  // the jug
  const jug = roundish(39, y - 5, 4.2, 5, rnd, { wobble: 0.02, tremor: 0.1, count: 16 });
  paint(dr, outline(jug), '#2b7d78');
  paint(dr, polygon([[37.6, y - 12.5], [40.4, y - 12.5], [40.8, y - 9], [37.2, y - 9]]), '#2b7d78');
  side(dr, jug, -1, -0.8, '#1b5753');
  paint(dr, touch(37.4, y - 6.5, 3.4, 0.8, 100), '#7fc6bd', 0.85);
  // the rose in its glass
  paint(dr, polygon([[47.4, y - 7], [50.6, y - 7], [50.2, y], [47.8, y]]), '#f4dcc0', 0.7);
  paint(dr, brush([[49, y - 7], [49.2, y - 11]], 0.6, rnd, { start: 1, end: 1, peak: 0.5, count: 4 }), '#4f7d3a');
  paint(dr, outline(roundish(49.2, y - 12.6, 2.4, 2.1, rnd, { wobble: 0.04, tremor: 0.1, count: 12 })), '#c4283f');
  paint(dr, touch(48.6, y - 13.2, 2, 0.6, 20), '#f06a7e');
  // the samovar, in brass
  paint(dr, polygon([[66, y], [74, y], [73, y - 2], [67, y - 2]]), BRASS.shade);
  paint(dr, outline(roundish(70, y - 7, 3.8, 5, rnd, { wobble: 0.02, tremor: 0.08, count: 16 })), BRASS.base);
  paint(dr, polygon([[68.6, y - 12], [71.4, y - 12], [71, y - 14], [69, y - 14]]), BRASS.shade);
  paint(dr, touch(68.4, y - 8.4, 3.2, 0.7, 95), BRASS.light, 0.9);
  // the wrapped gift: a box and its ribbon
  paint(dr, polygon([[78, y - 6], [86, y - 6], [86, y], [78, y]]), '#8c3fa6');
  paint(dr, polygon([[81.3, y - 6], [82.7, y - 6], [82.7, y], [81.3, y]]), '#ffd24a');
  paint(dr, ellipse(80.6, y - 7, 1.7, 1.1) + ellipse(83.4, y - 7, 1.7, 1.1), '#ffd24a');
}

/** The lower shelf: a rolled kilim, a stack of Zêr and a little carved box. */
function lowerShelf(dr: Drawing, rnd: Rnd): void {
  const y = 81.6;
  // the kilim, rolled: madder with cream bands
  paint(dr, polygon([[34, y - 5.4], [48, y - 5.4], [48, y], [34, y]]), '#a9343c');
  for (const x of [37, 41, 45]) paint(dr, polygon([[x, y - 5.4], [x + 1.2, y - 5.4], [x + 1.2, y], [x, y]]), '#f1ddb0');
  paint(dr, ellipse(48, y - 2.7, 1.5, 2.7), '#7c2128');
  // the stack of coins
  let edge = '';
  let face = '';
  for (let i = 0; i < 5; i++) {
    const cy = y - 1.2 - i * 1.6;
    edge += ellipse(58, cy + 0.6, 3.6, 1.2);
    face += ellipse(58, cy, 3.6, 1.2);
  }
  paint(dr, edge, COIN.shade);
  paint(dr, face, COIN.base);
  paint(dr, ellipse(57.4, y - 7.8, 2, 0.6), COIN.light);
  // the carved box
  paint(dr, polygon([[68, y - 6], [84, y - 6], [84, y], [68, y]]), WALNUT.light);
  paint(dr, polygon([[68, y - 6], [84, y - 6], [84, y - 4.6], [68, y - 4.6]]), WALNUT.base);
  paint(dr, star([76, y - 2.4], 1.6), BRASS.base);
  paint(dr, streaks(rnd, [68, y - 4.4, 84, y], 4, 0, 3, 0.4), WALNUT.shade, 0.5);
}

/** The heap of Zêr on the floor, lit from above. */
function hoard(dr: Drawing, rnd: Rnd): void {
  const heap = roundish(60, ARCH.sill - 2.2, 17, 5.8, rnd, { wobble: 0.05, tremor: 0.3, count: 20 });
  const top = heap.map(([x, y]): Pt => [x, Math.min(y, ARCH.sill - 1)]);
  paint(dr, outline(top), COIN.shade);
  paint(dr, outline(roundish(59, ARCH.sill - 4, 13, 4, rnd, { wobble: 0.05, tremor: 0.2, count: 18 })), COIN.base);
  let coins = '';
  let lit = '';
  for (let i = 0; i < 9; i++) {
    const x = 46 + i * 3.4 + (rnd() - 0.5);
    const y = ARCH.sill - 3.4 - Math.sin((i / 8) * Math.PI) * 3.6 + (rnd() - 0.5);
    coins += ellipse(x, y, 2.4, 1);
    lit += ellipse(x - 0.5, y - 0.3, 1, 0.4);
  }
  paint(dr, coins, COIN.base);
  paint(dr, lit, COIN.light);
}

/**
 * One leaf, `toward` -1 the left and 1 the right, swung in by `sx` (1 shut): walnut with a light down its outer edge and
 * shade at the seam, an arched panel and two square ones carved with a star and a lozenge, brass studs along the rails
 * and two strap hinges.
 */
function leaf(dr: Drawing, rnd: Rnd, toward: -1 | 1, sx = 1): void {
  const m = toward === -1 ? (p: Pt): Pt => p : mirrorX;
  const at = (p: Pt): Pt => swing(toward, sx)(m(p));
  const all = (pts: readonly Pt[]): Pt[] => pts.map(at);
  /** A round thing on the leaf, narrowed with it. */
  const dot = (p: Pt, r: number): string => ellipse(...at(p), r * sx, r);
  const leafPts = all([[X0, ARCH.sill], ...arc(ARCH.r, 180, 270, 14), [ARCH.cx, ARCH.sill]]);
  paint(dr, polygon(leafPts), WALNUT.base);
  within(dr, polygon(leafPts), () => {
    const [g0, g1] = [at([X0, 20]), at([60, ARCH.sill])];
    paint(dr, streaks(rnd, [Math.min(g0[0], g1[0]), 20, Math.max(g0[0], g1[0]), ARCH.sill], 22, 90, 9, 0.7 * sx), WALNUT.grain, 0.55);
    // the seam side of each leaf in shade, the hinge side catching the light
    paint(dr, polygon(all([[58.4, 14], [60, 14], [60, ARCH.sill], [58.4, ARCH.sill]])), WALNUT.deep, 0.7);
    paint(dr, polygon(all([[X0, 30], [X0 + 2, 30], [X0 + 2, ARCH.sill], [X0, ARCH.sill]])), WALNUT.light, 0.8);
    // the panels: each a field sunk in a bevelled edge, the bevel in shade and its lower side lit
    const panels: Pt[][] = [[[32, 56], ...arc(28, 180, 262, 10), [56.1, 56]], rect(32, 60, 56, 80), rect(32, 84, 56, 104)];
    for (const p of panels) {
      paint(dr, polygon(all(tremble(p, rnd, 0.15))), WALNUT.shade);
      const inner = all(tremble(insetOf(p, 1.6), rnd, 0.1));
      paint(dr, polygon(inner), WALNUT.base);
      side(dr, inner, -0.9 * sx, -0.9, WALNUT.light, { opacity: 0.7 });
    }
    // the carving: a star in the head and the middle panel, a lozenge with an eye in the lower one
    paint(dr, star([46, 40], 4, at) + star([44, 70], 5.4, at) + lozenge([44, 94], 6, 7.4, at), WALNUT.carve);
    paint(dr, dot([44, 70], 1.8) + lozenge([44, 94], 3, 3.7, at), WALNUT.base);
    paint(dr, lozenge([44, 94], 1.1, 1.4, at), WALNUT.carve);
    // two strap hinges from the jamb, each ending in a spear, with their nails
    for (const y of [46, 92]) {
      paint(dr, polygon(all([[X0, y - 1.7], [40, y - 1.7], [43.5, y], [40, y + 1.7], [X0, y + 1.7]])), BRASS.shade);
      paint(dr, polygon(all([[X0, y - 1.7], [40, y - 1.7], [42.6, y - 0.4], [X0, y - 0.4]])), BRASS.base);
      paint(dr, dot([31, y], 0.7) + dot([36, y], 0.7), BRASS.light);
    }
    // the studs along the rails and the foot
    let studs = '';
    let glints = '';
    for (const y of [58, 82, 106]) {
      for (let x = 33.5; x < 57; x += 4.4) {
        studs += dot([x, y], 1.1);
        glints += dot([x - 0.3, y - 0.35], 0.45);
      }
    }
    paint(dr, studs, BRASS.shade);
    paint(dr, glints, BRASS.light);
  });
}

/** A run of corners pulled in by `d` toward their middle, for the field inside a panel's sunk edge. */
function insetOf(pts: readonly Pt[], d: number): Pt[] {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const [hw, hh] = [(Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...ys) - Math.min(...ys)) / 2];
  return pts.map(([x, y]): Pt => [cx + (x - cx) * ((hw - d) / hw), cy + (y - cy) * ((hh - d) / hh)]);
}

/** The sandstone round the door: the arch of cut stones with its keystone, the jambs, the reveal and the step. */
function frame(dr: Drawing, rnd: Rnd): void {
  const outer = tremble(doorway(ARCH.outer, ARCH.sill), rnd, 0.25);
  const opening = doorway(ARCH.r, ARCH.sill);
  dr.add(`<path d="${polygon(outer)}${polygon(opening)}" fill="${STONE.base}" fill-rule="evenodd"/>`);
  within(dr, `${polygon(outer)}${polygon(opening)}`, () => {
    side(dr, outer, -1.4, -1.2, STONE.shade, { grow: 1.0 });
    side(dr, outer, 1.2, 1.4, STONE.light);
    paint(dr, streaks(rnd, [14, 4, 106, ARCH.sill], 30, -20, 4, 0.8), STONE.shade, 0.35);
    // the joints between the arch's stones, and the courses of the jambs
    let joints = '';
    for (let i = 1; i < 9; i++) {
      const a = ((180 + i * 20) * Math.PI) / 180;
      const p0: Pt = [ARCH.cx + Math.cos(a) * ARCH.r, ARCH.cy + Math.sin(a) * ARCH.r];
      const p1: Pt = [ARCH.cx + Math.cos(a) * ARCH.outer, ARCH.cy + Math.sin(a) * ARCH.outer];
      joints += brush([p0, p1], 0.7, rnd, { start: 0.8, end: 0.6, peak: 0.5, count: 4 });
    }
    for (const y of [64, 80, 96]) {
      joints += brush([[ARCH.cx - ARCH.outer, y], [X0, y]], 0.7, rnd, { start: 0.8, end: 0.6, peak: 0.5, count: 4 });
      joints += brush([[X1, y], [ARCH.cx + ARCH.outer, y]], 0.7, rnd, { start: 0.8, end: 0.6, peak: 0.5, count: 4 });
    }
    joints += brush([[ARCH.cx - ARCH.outer, ARCH.cy], [X0, ARCH.cy]], 0.7, rnd, { start: 0.8, end: 0.6, peak: 0.5, count: 4 });
    joints += brush([[X1, ARCH.cy], [ARCH.cx + ARCH.outer, ARCH.cy]], 0.7, rnd, { start: 0.8, end: 0.6, peak: 0.5, count: 4 });
    paint(dr, joints, STONE.joint);
  });
  // the reveal: the stone's thickness inside the opening, in its own shade
  dr.add(`<path d="${polygon(opening)}${polygon(doorway(ARCH.r - 2, ARCH.sill))}" fill="${STONE.deep}" fill-rule="evenodd"/>`);
  // the keystone, standing proud, carved with a star
  const key = tremble([...arc(ARCH.r - 1, 259, 281, 4), ...arc(ARCH.outer + 2, 281, 259, 4)], rnd, 0.15);
  paint(dr, polygon(key), STONE.light);
  side(dr, key, -0.8, -0.8, STONE.shade);
  paint(dr, star([ARCH.cx, ARCH.cy - (ARCH.r + ARCH.outer) / 2 + 0.6], 3.2), STONE.deep);
  paint(dr, ellipse(ARCH.cx, ARCH.cy - (ARCH.r + ARCH.outer) / 2 + 0.6, 1.1, 1.1), STONE.light);
  // the step
  const step = tremble(rect(12, ARCH.sill, 108, ARCH.step, 4), rnd, 0.2);
  paint(dr, polygon(step), STONE.shade);
  paint(dr, polygon(tremble(rect(12, ARCH.sill, 108, ARCH.sill + 2.2, 4), rnd, 0.15)), STONE.light);
}

/** The lamp's light spilling out over the sill and the step once the door stands open. */
function spill(dr: Drawing): void {
  paint(dr, polygon([[X0 + 4, ARCH.sill], [X1 - 4, ARCH.sill], [104, ARCH.step + 2], [16, ARCH.step + 2]]), '#ffd987', 0.38);
  paint(dr, polygon([[46, ARCH.sill], [74, ARCH.sill], [84, ARCH.step + 1], [36, ARCH.step + 1]]), ROOM.hot, 0.45);
}

/** The member's latch: a brass bar across the seam, on a pin at its left end, with a grip at its right. */
function latch(dr: Drawing, rnd: Rnd): void {
  paint(dr, ellipse(LATCH_PIN[0], LATCH_PIN[1], 2.6, 2.6), BRASS.deep);
  const bar = tremble(rect(LATCH_PIN[0], 72.6, 71, 76.4, 2), rnd, 0.1);
  paint(dr, polygon(bar), BRASS.base);
  side(dr, bar, 0, -0.9, BRASS.shade);
  paint(dr, polygon(rect(LATCH_PIN[0] + 1, 72.8, 70, 73.6, 3)), BRASS.light, 0.85);
  paint(dr, ellipse(71.6, 74.5, 2.8, 2.8), BRASS.base);
  paint(dr, ellipse(71, 73.8, 1, 1), BRASS.light);
  paint(dr, ellipse(LATCH_PIN[0], LATCH_PIN[1], 1.2, 1.2), BRASS.light);
  // the keeper the bar drops into, on the right leaf
  paint(dr, polygon([[64, 71], [66.4, 71], [66.4, 78], [64, 78]]), BRASS.shade);
}

/** Where the latch turns: its pin on the left leaf. */
const LATCH_PIN: Pt = [49.6, 74.5];

/** The padlock for someone who could join Hevalo+: a hasp across the seam and a brass lock bearing the member's rosette. */
function lock(dr: Drawing, rnd: Rnd): void {
  const hasp = tremble(rect(51, 69.5, 69, 74.5, 2), rnd, 0.1);
  paint(dr, polygon(hasp), BRASS.shade);
  paint(dr, polygon(tremble(rect(51, 69.5, 69, 72.6, 2), rnd, 0.1)), BRASS.base);
  paint(dr, [53, 67].map((x) => ellipse(x, 72, 0.8, 0.8)).join(''), BRASS.light);
  // the staple and the shackle through it
  dr.add(`<path d="M56.6 83V78.4a3.4 3.4 0 0 1 6.8 0V83" fill="none" stroke="${BRASS.deep}" stroke-width="2.2" stroke-linecap="round"/>`);
  dr.add(`<path d="M57.2 82.6V78.6a2.8 2.8 0 0 1 3.2-2.8" fill="none" stroke="${BRASS.light}" stroke-width="0.7" stroke-linecap="round"/>`);
  const body = tremble(roundish(60, 89, 8.2, 7.6, rnd, { wobble: 0.01, tremor: 0.05, count: 28 }).map(([x, y]): Pt => [x, Math.max(y, 82.2)]), rnd, 0.05);
  paint(dr, outline(body), BRASS.deep);
  const face = body.map(([x, y]): Pt => [60 + (x - 60) * 0.9, 88.6 + (y - 89) * 0.88]);
  paint(dr, outline(face), BRASS.base);
  side(dr, face, 0.8, 0.8, BRASS.light, { opacity: 0.8 });
  side(dr, face, -0.8, -1, BRASS.shade);
  paintMedal(dr, rnd, { cx: 60, cy: 89, r: 5.2 }, { fine: false });
}

/** Glints over the hoard and the shelves once the light is in. */
function sparkle(dr: Drawing): void {
  let gold = '';
  let pale = '';
  const at: readonly Pt[] = [[44, 97], [75, 98], [60, 92], [36, 52], [84, 74], [52, 40], [70, 46]];
  at.forEach(([x, y], i) => {
    const s = i % 2 === 0 ? 4.4 : 3.2;
    const d = touch(x, y, s, s * 0.22, 0) + touch(x, y, s, s * 0.22, 90);
    if (i % 3 === 0) pale += d;
    else gold += d;
  });
  paint(dr, gold, '#ffd766');
  paint(dr, pale, '#fff6d8');
}

/** Each layer's box, wide enough for its paint and a margin. */
const BOXES: Readonly<Record<VaultDoorPart, VaultDoorBox>> = {
  shadow: { x: 4, y: 108, w: 112, h: 12 },
  inside: { x: 25, y: 15, w: 70, h: 95 },
  leafLeft: { x: 25, y: 15, w: 37, h: 95 },
  leafRight: { x: 58, y: 15, w: 37, h: 95 },
  frame: { x: 10, y: 3, w: 100, h: 114 },
  spill: { x: 14, y: 106, w: 92, h: 13 },
  latch: { x: 45, y: 69, w: 30, h: 11 },
  lock: { x: 49, y: 68, w: 22, h: 30 },
  sparkle: { x: 30, y: 36, w: 60, h: 66 },
};

export const VAULT_DOOR_PIVOTS: Readonly<Record<VaultDoorPart, Pt>> = {
  shadow: [60, ARCH.step],
  inside: [60, 62],
  leafLeft: [X0, 62],
  leafRight: [X1, 62],
  frame: [60, 60],
  spill: [60, ARCH.sill],
  latch: LATCH_PIN,
  lock: [60, 76],
  sparkle: [60, 70],
};

const PAINTS: Readonly<Record<VaultDoorPart, (dr: Drawing, rnd: Rnd) => void>> = {
  shadow,
  inside,
  leafLeft: (dr, rnd) => leaf(dr, rnd, -1),
  leafRight: (dr, rnd) => leaf(dr, rnd, 1),
  frame,
  spill: (dr) => spill(dr),
  latch,
  lock,
  sparkle: (dr) => sparkle(dr),
};

/** The door's layers, every one of them, for a page that shows and moves them itself. */
export function vaultDoorDrawing(opts: { idPrefix?: string } = {}): VaultDoorDrawing {
  const prefix = prefixFor(opts.idPrefix, 'vault-door');
  const layers = {} as Record<VaultDoorPart, VaultDoorLayer>;
  for (const id of VAULT_DOOR_PARTS) {
    const dr = new Drawing(`${prefix}${id}`);
    PAINTS[id](dr, seeded(`vault-door|${id}`));
    const { defs, body } = dr.parts();
    layers[id] = { id, box: BOXES[id], markup: defs + body };
  }
  return { view: VAULT_DOOR_VIEW, pivots: VAULT_DOOR_PIVOTS, layers };
}

/** The parts each still picture shows, back to front. */
export const VAULT_DOOR_SHOWN: Readonly<Record<VaultDoorState, readonly VaultDoorPart[]>> = {
  locked: ['shadow', 'leafLeft', 'leafRight', 'frame', 'lock'],
  shut: ['shadow', 'leafLeft', 'leafRight', 'frame', 'latch'],
  open: ['shadow', 'inside', 'leafLeft', 'leafRight', 'frame', 'spill', 'sparkle'],
};

export interface VaultDoorSvgOptions {
  state: VaultDoorState;
  /** Size in pixels; the drawing is square. */
  size?: number;
  /** The accessible label; a page that names the vault beside it passes '' and hides it. */
  title?: string;
  idPrefix?: string;
}

/** The door as one still picture: locked on the member's padlock, held by its latch, or standing open on the room. */
export function vaultDoorSvg(opts: VaultDoorSvgOptions): string {
  const size = checkSize(opts.size, 96);
  if (!VAULT_DOOR_STATES.includes(opts.state)) throw new RangeError(`art: no vault door ${String(opts.state)}`);
  const dr = new Drawing(prefixFor(opts.idPrefix, 'vault-door', opts.state));
  for (const id of VAULT_DOOR_SHOWN[opts.state]) {
    const rnd = seeded(`vault-door|${id}`);
    if (opts.state === 'open' && (id === 'leafLeft' || id === 'leafRight')) leaf(dr, rnd, id === 'leafLeft' ? -1 : 1, VAULT_DOOR_OPEN_SX);
    else PAINTS[id](dr, rnd);
  }
  return dr.svg(size, opts.title ?? 'Xezîne');
}

// ─────────────────────────────────────────────────────────────── the opening

/** When the latch lifts, when the leaves start and finish swinging in, and when the play is over. */
const LIFT = 200;
const SWING = 280;
const OPEN = 1000;
export const VAULT_OPEN_MS = 1400;
/** Under Reduce Motion: the open door, and this fade. */
export const VAULT_OPEN_REDUCED_MS = GIFT_REDUCED_MOTION_MS;

export interface VaultOpenPlay {
  ms: number;
  tracks: Readonly<Record<VaultDoorPart, readonly GiftLoopKey[]>>;
  /** when the phone may buzz, and how: the latch lifting, and the door standing open */
  haptics: ReadonlyArray<{ ms: number; event: HapticEvent }>;
}

const OPEN_PLAN = giftLoop(VAULT_OPEN_MS, {
  shadow: { box: [0, 0, 1, 1] },
  inside: { box: [0, 0, 1, 1] },
  leafLeft: { box: [0, 0, 1, 1], beats: [[SWING, {}], [OPEN, { sx: VAULT_DOOR_OPEN_SX }, 'inOut']] as GiftLoopBeat[] },
  leafRight: { box: [0, 0, 1, 1], beats: [[SWING + 40, {}], [OPEN + 40, { sx: VAULT_DOOR_OPEN_SX }, 'inOut']] as GiftLoopBeat[] },
  frame: { box: [0, 0, 1, 1] },
  spill: { box: [0, 0, 1, 1], from: { o: 0, sx: 0.4 }, beats: [[SWING + 80, {}], [OPEN, { o: 1, sx: 1 }, 'out']] as GiftLoopBeat[] },
  // the latch lifts on its pin, a little past upright, and is gone as the leaves start
  latch: {
    box: [0, 0, 1, 1],
    beats: [
      [60, {}],
      [LIFT, { rot: -78 }, 'out'],
      [LIFT + 60, { rot: -70 }],
      [SWING + 120, { o: 0 }, 'in'],
    ] as GiftLoopBeat[],
  },
  lock: { box: [0, 0, 1, 1], from: { o: 0 } },
  sparkle: { box: [0, 0, 1, 1], from: { o: 0 }, beats: giftLoopPulse(OPEN - 160, 180, 160, 220) },
});

const OPEN_TRACKS = Object.fromEntries(OPEN_PLAN.layers.map((l) => [l.name, l.keys])) as Record<VaultDoorPart, readonly GiftLoopKey[]>;

/**
 * The member's door opening as the vault is entered: the latch lifts on its pin, the leaves swing in on their hinges,
 * the left a beat ahead, and the lamp's light spills over the step as the hoard glints once. It ends open, as
 * `vaultDoorSvg({ state: 'open' })` draws it.
 */
export function vaultOpenPlay(): VaultOpenPlay {
  return {
    ms: VAULT_OPEN_MS,
    tracks: OPEN_TRACKS,
    haptics: [
      { ms: LIFT, event: 'tap' },
      { ms: OPEN, event: 'correct' },
    ],
  };
}

/** Each part's pose at `ms` into the opening: what a still frame of it, or a test, reads. */
export function vaultOpenPoseAt(part: VaultDoorPart, ms: number): GiftLoopPose {
  return giftLoopPoseAt(OPEN_TRACKS[part], Math.max(0, Math.min(1, ms / VAULT_OPEN_MS)));
}

// ─────────────────────────────────────────────────────────────── the coins

/** One coin's flight from what was sold to the balance: when it sets off, how long it flies, how high it arcs and turns. */
export interface VaultCoinFlight {
  delayMs: number;
  ms: number;
  /** how high its arc rises, as a share of the way it flies */
  lift: number;
  /** degrees it turns over its flight */
  spin: number;
}

export interface VaultCoinsPlay {
  coins: readonly VaultCoinFlight[];
  /** the balance counts up from the first coin's landing to the last's */
  countFromMs: number;
  countToMs: number;
  ms: number;
  /** a tap as the first coin lands, and the sale felt whole as the last does */
  haptics: ReadonlyArray<{ ms: number; event: HapticEvent }>;
}

/** How many coins fly for a sale of `zer`: more for more, from three to nine, so a small sale still feels like money. */
export function vaultCoinCount(zer: number): number {
  if (!Number.isFinite(zer) || zer <= 0) return 0;
  return Math.max(3, Math.min(9, Math.round(Math.sqrt(zer) / 1.5)));
}

const COIN_FLIGHT_MS = 560;
const COIN_STAGGER_MS = 70;
const COIN_SETTLE_MS = 240;

/**
 * The coins' moment once a sale goes through: Zêr leaves what was sold one coin after another, each arcing to the
 * balance, which counts up as they land. The same every time for the same sale, so both apps play it alike.
 */
export function vaultCoinsPlay(zer: number): VaultCoinsPlay {
  const count = vaultCoinCount(zer);
  const rnd = seeded(`vault-coins|${count}`);
  const coins = Array.from({ length: count }, (_, i): VaultCoinFlight => ({
    delayMs: i * COIN_STAGGER_MS,
    ms: COIN_FLIGHT_MS - Math.round(rnd() * 80),
    lift: Math.round((0.22 + rnd() * 0.16) * 100) / 100,
    spin: Math.round((rnd() - 0.5) * 360),
  }));
  const lands = coins.map((c) => c.delayMs + c.ms);
  const first = lands.length > 0 ? Math.min(...lands) : 0;
  const last = lands.length > 0 ? Math.max(...lands) : 0;
  return {
    coins,
    countFromMs: first,
    countToMs: last,
    ms: last + COIN_SETTLE_MS,
    haptics:
      count > 0
        ? [
            { ms: first, event: 'tap' },
            { ms: last, event: 'celebrate' },
          ]
        : [],
  };
}

/** The balance shown `ms` into the coins' moment: `from` until the first coin lands, easing up to `to` as the last does. */
export function vaultCountAt(play: Pick<VaultCoinsPlay, 'countFromMs' | 'countToMs'>, from: number, to: number, ms: number): number {
  if (ms <= play.countFromMs) return from;
  if (ms >= play.countToMs) return to;
  const t = (ms - play.countFromMs) / Math.max(1, play.countToMs - play.countFromMs);
  const eased = 1 - (1 - t) * (1 - t);
  return Math.round(from + (to - from) * eased);
}

/** Where a coin is along its arc at a share `t` of its flight, from `a` to `b` in any units, its arc rising by `lift`. */
export function vaultCoinAt(a: Pt, b: Pt, lift: number, t: number): Pt {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const u = t;
  const ease = u * u * (3 - 2 * u);
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const rise = Math.sin(Math.PI * u) * lift * dist;
  return [a[0] + (b[0] - a[0]) * ease, a[1] + (b[1] - a[1]) * ease - rise];
}
