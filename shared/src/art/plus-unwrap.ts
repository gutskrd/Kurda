/**
 * Receiving Hevalo+ as a gift: the gold version of the gift's moment (gift-moment.ts, gift-box-motion.ts). In place of a
 * wrapped box there is a card bound in deep teal with gold foil, its two leaves held shut by the member's rosette
 * (plus-medal.ts) pressed on as a seal. The seal is pressed, the leaves swing open on a warm light, the rosette lifts
 * and turns in it (for a year, ringed by twelve stars, one for each month), then flies down to settle beside the
 * person's name, at the size the name's seal is worn. Built as layers over one 120-unit stage, back to front, each with
 * the point it turns about, and played as tracks of keys like the gift box's, so both apps move them by transform and
 * opacity alone. Where the name stands is the app's to say (`PlusUnwrapSettle`). Under Reduce Motion nothing here plays:
 * the open card and the settled seal are shown, and the words fade in.
 */
import { BURST } from '../celebration.js';
import { GIFT_REDUCED_MOTION_MS } from '../gifts.js';
import type { GiftMomentLook } from '../gift-moment.js';
import type { HapticEvent } from '../haptics.js';
import { giftLoop, giftLoopPoseAt, type GiftLoopBeat, type GiftLoopKey, type GiftLoopPose } from './gift-loop.js';
import { band, brush, ellipse, outline, paint, polygon, runs, side, touch, tremble, within, type Rnd } from './gift-paint.js';
import { paintMedal, type MedalPlace } from './plus-medal.js';
import type { PlusGiftTerm } from './plus-gift.js';
import { CANVAS, Drawing, prefixFor, seeded, type Pt } from './svg.js';

/** The layers, back to front. */
export const PLUS_UNWRAP_PARTS = ['inside', 'light', 'doorLeft', 'doorRight', 'sealShadow', 'sparks', 'wreath', 'seal'] as const;
export type PlusUnwrapPart = (typeof PLUS_UNWRAP_PARTS)[number];

/** A layer's box on the stage, in its units. */
export interface PlusUnwrapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlusUnwrapLayer {
  id: PlusUnwrapPart;
  box: PlusUnwrapBox;
  /** defs and shapes, without the `<svg>` round them, drawn in stage units */
  markup: string;
}

export interface PlusUnwrapDrawing {
  term: PlusGiftTerm;
  view: PlusUnwrapBox;
  /** Where each part turns and scales: a leaf on its hinge, the seal and the light on the card's middle. */
  pivots: Readonly<Record<PlusUnwrapPart, Pt>>;
  layers: Readonly<Record<PlusUnwrapPart, PlusUnwrapLayer>>;
}

export const PLUS_UNWRAP_VIEW: PlusUnwrapBox = { x: 0, y: 0, w: CANVAS, h: CANVAS };

/** The card: its edges on the stage, and where its leaves meet. */
const CARD = { x0: 24, x1: 96, y0: 12, y1: 108, mid: 60 } as const;
/** The seal on the card, and where it rises to in the light before it flies. */
const SEAL: MedalPlace = { cx: 60, cy: 60, r: 16 };
const RISE = { y: -14, scale: 1.35 } as const;

const COVER = { base: '#0f4d4b', light: '#1f6b66', shade: '#082f2e', deep: '#041c1c' } as const;
const FOIL = { base: '#e7b84a', light: '#ffe08a', shade: '#a8740f' } as const;
const PAPER = { base: '#f8e6bb', light: '#fff6dc', shade: '#e2c48a' } as const;

const rectPts = (x0: number, y0: number, x1: number, y1: number, step = 3): Pt[] => runs([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], step);

/** A small lozenge of foil, as a woven motif is. */
const lozenge = ([x, y]: Pt, w: number, h: number): string => polygon([[x - w, y], [x, y - h], [x + w, y], [x, y + h]]);

/** One leaf of the cover: `side` -1 the left, 1 the right, hinged on its outer edge. */
function door(dr: Drawing, rnd: Rnd, toward: -1 | 1, grand: boolean): void {
  const outer = toward === -1 ? CARD.x0 : CARD.x1;
  const [x0, x1] = toward === -1 ? [outer, CARD.mid] : [CARD.mid, outer];
  const leaf = tremble(rectPts(x0, CARD.y0, x1, CARD.y1), rnd, 0.12);
  paint(dr, outline(leaf.map(([x, y]): Pt => [x + 0.8, y + 1.6])), COVER.deep);
  paint(dr, polygon(leaf), COVER.base);
  // light along the top and the outer edge; the leaf darkens toward the seam, where the other leaf meets it
  side(dr, leaf, 0, 1.4, COVER.light);
  within(dr, polygon(leaf), () => {
    paint(dr, polygon([[CARD.mid - toward * 5, CARD.y0], [CARD.mid, CARD.y0], [CARD.mid, CARD.y1], [CARD.mid - toward * 5, CARD.y1]]), COVER.shade, 0.7);
    // gold foil: a double border, a woven row top and bottom, and a lozenge at each corner
    const inset = (d: number): Pt[] => rectPts(Math.min(x0, x1) + d, CARD.y0 + d, Math.max(x0, x1) - d, CARD.y1 - d, 2);
    band(dr, inset(3.2), inset(3.9), FOIL.base);
    band(dr, inset(5.4), inset(5.8), FOIL.shade);
    let rows = '';
    const left = Math.min(x0, x1) + 8;
    const right = Math.max(x0, x1) - 8;
    for (const y of [CARD.y0 + 9.6, CARD.y1 - 9.6]) {
      for (let x = left; x <= right + 0.01; x += (right - left) / 5) rows += lozenge([x, y], 1.8, 1.4);
    }
    paint(dr, rows, FOIL.base);
    const corner = toward === -1 ? CARD.x0 + 9 : CARD.x1 - 9;
    let hooks = '';
    for (const y of [CARD.y0 + 20, CARD.y1 - 20]) hooks += lozenge([corner, y], 2.4, 3.2) + lozenge([corner, y], 1, 1.4);
    paint(dr, hooks, FOIL.light);
    if (grand) {
      // a year's cover carries a column of small stars down its outer side, one for each month on that leaf
      let d = '';
      for (let i = 0; i < 6; i++) {
        const y = CARD.y0 + 28 + i * 8.8;
        d += touch(corner, y, 3.2, 0.6, 0) + touch(corner, y, 3.2, 0.6, 90);
      }
      paint(dr, d, FOIL.light, 0.9);
    }
    paint(dr, brush([[Math.min(x0, x1) + 2, CARD.y0 + 2.4], [Math.max(x0, x1) - 2, CARD.y0 + 2.2]], 0.9, rnd, { start: 0.5, end: 0.5, peak: 0.5 }), FOIL.light, 0.6);
  });
}

/** The card's inside: warm paper with a foil border and woven rows, lit from its middle. */
function inside(dr: Drawing, rnd: Rnd): void {
  const page = tremble(rectPts(CARD.x0, CARD.y0, CARD.x1, CARD.y1), rnd, 0.12);
  paint(dr, polygon(page), PAPER.shade);
  within(dr, polygon(page), () => {
    paint(dr, ellipse(CARD.mid, 58, 34, 50), PAPER.base);
    paint(dr, ellipse(CARD.mid, 56, 22, 32), PAPER.light);
    const inset = (d: number): Pt[] => rectPts(CARD.x0 + d, CARD.y0 + d, CARD.x1 - d, CARD.y1 - d, 2);
    band(dr, inset(3.4), inset(4.2), FOIL.base);
    let rows = '';
    for (const y of [CARD.y0 + 10, CARD.y1 - 10]) for (let x = CARD.x0 + 10; x <= CARD.x1 - 9.9; x += 6.2) rows += lozenge([x, y], 1.8, 1.4);
    paint(dr, rows, FOIL.shade, 0.85);
  });
}

/** The light that comes out between the leaves as they part. */
function light(dr: Drawing): void {
  paint(dr, ellipse(CARD.mid, 60, 12, 46), '#fff0c4', 0.55);
  paint(dr, ellipse(CARD.mid, 60, 6, 40), '#fff8e2', 0.85);
  paint(dr, ellipse(CARD.mid, 60, 2.4, 34), '#ffffff');
}

/** Flecks of gold thrown out round the middle as the light breaks. */
function sparks(dr: Drawing, rnd: Rnd): void {
  let gold = '';
  let pale = '';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rnd() * 0.3;
    const r = 30 + rnd() * 14;
    const [x, y] = [CARD.mid + Math.cos(a) * r, 52 + Math.sin(a) * r * 0.9];
    const deg = (a * 180) / Math.PI;
    if (i % 3 === 0) pale += touch(x, y, 3.6, 0.9, deg);
    else gold += touch(x, y, 4.4, 1.1, deg);
  }
  paint(dr, gold, '#ffd766');
  paint(dr, pale, '#fff4d0');
}

/**
 * Twelve stars round the risen seal, one for each month of a year: each cut in deep gold with a bright one laid on it,
 * so it shows over the lit paper and over the night beyond the card alike.
 */
function wreath(dr: Drawing): void {
  let edge = '';
  let d = '';
  let eyes = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const [x, y] = [SEAL.cx + Math.cos(a) * 34, SEAL.cy + RISE.y + Math.sin(a) * 34];
    edge += touch(x, y, 8, 2.2, 0) + touch(x, y, 8, 2.2, 90);
    d += touch(x, y, 6.4, 1.2, 0) + touch(x, y, 6.4, 1.2, 90);
    eyes += ellipse(x, y, 0.8, 0.8);
  }
  paint(dr, edge, FOIL.shade);
  paint(dr, d, '#ffd766');
  paint(dr, eyes, '#ffffff');
}

/** Each layer's box, wide enough for its paint and a margin. */
const BOXES: Readonly<Record<PlusUnwrapPart, PlusUnwrapBox>> = {
  inside: { x: 22, y: 10, w: 76, h: 100 },
  light: { x: 46, y: 12, w: 28, h: 96 },
  doorLeft: { x: 22, y: 10, w: 40, h: 100 },
  doorRight: { x: 58, y: 10, w: 40, h: 100 },
  sealShadow: { x: 40, y: 42, w: 42, h: 40 },
  sparks: { x: 10, y: 2, w: 100, h: 98 },
  wreath: { x: 18, y: 1, w: 84, h: 84 },
  seal: { x: 40, y: 40, w: 40, h: 40 },
};

export const PLUS_UNWRAP_PIVOTS: Readonly<Record<PlusUnwrapPart, Pt>> = {
  inside: [CARD.mid, 60],
  light: [CARD.mid, 60],
  doorLeft: [CARD.x0, 60],
  doorRight: [CARD.x1, 60],
  sealShadow: [SEAL.cx, SEAL.cy],
  sparks: [CARD.mid, 52],
  wreath: [SEAL.cx, SEAL.cy + RISE.y],
  seal: [SEAL.cx, SEAL.cy],
};

/** The unwrap's layers for a month or a year; a year's cover carries stars, and its seal rises ringed by twelve more. */
export function plusUnwrapDrawing(term: PlusGiftTerm, opts: { idPrefix?: string } = {}): PlusUnwrapDrawing {
  const prefix = prefixFor(opts.idPrefix, 'plus-unwrap', term);
  const grand = term === 'year';
  const paints: Readonly<Record<PlusUnwrapPart, (dr: Drawing, rnd: Rnd) => void>> = {
    inside,
    light: (dr) => light(dr),
    doorLeft: (dr, rnd) => door(dr, rnd, -1, grand),
    doorRight: (dr, rnd) => door(dr, rnd, 1, grand),
    sealShadow: (dr) => paint(dr, ellipse(SEAL.cx + 1.4, SEAL.cy + 2.6, SEAL.r * 1.1, SEAL.r * 1.1), '#020d0d', 0.42),
    sparks,
    wreath: (dr) => (grand ? wreath(dr) : undefined),
    seal: (dr, rnd) => void paintMedal(dr, rnd, SEAL),
  };
  const layers = {} as Record<PlusUnwrapPart, PlusUnwrapLayer>;
  for (const id of PLUS_UNWRAP_PARTS) {
    const dr = new Drawing(`${prefix}${id}`);
    paints[id](dr, seeded(`plus-unwrap|${term}|${id}`));
    const { defs, body } = dr.parts();
    layers[id] = { id, box: BOXES[id], markup: defs + body };
  }
  return { term, view: PLUS_UNWRAP_VIEW, pivots: PLUS_UNWRAP_PIVOTS, layers };
}

// ─────────────────────────────────────────────────────────────── the play

/** Where the seal comes to rest: the point beside the name, in stage units, and the size it is worn at there, as a share. */
export interface PlusUnwrapSettle {
  to: Pt;
  scale: number;
}

/** Below the card, a little right of the middle, at the size a name's seal is worn next to a title. */
export const PLUS_UNWRAP_SETTLE: PlusUnwrapSettle = { to: [84, 126], scale: 0.32 };

export interface PlusUnwrapPlay {
  term: PlusGiftTerm;
  ms: number;
  tracks: Readonly<Record<PlusUnwrapPart, readonly GiftLoopKey[]>>;
  /** when the light breaks out: the moment the stage's rays come up */
  burstMs: number;
  /** when the seal lands beside the name: the name's line shows from here, and the words after it */
  settleMs: number;
  /** when the phone may buzz, and how */
  haptics: ReadonlyArray<{ ms: number; event: HapticEvent }>;
}

/** Each term's timing: when the seal is pressed, the leaves are open, the seal has risen, sets off and lands. */
const TIMING: Readonly<Record<PlusGiftTerm, { pressed: number; open: number; risen: number; fly: number; land: number; ms: number }>> = {
  month: { pressed: 160, open: 760, risen: 1000, fly: 1300, land: 1900, ms: 2400 },
  year: { pressed: 160, open: 820, risen: 1100, fly: 1800, land: 2400, ms: 3000 },
};

/** How long the moment plays: a month's, and a year's, which stays longer in its light. */
export const PLUS_UNWRAP_MS: Readonly<Record<PlusGiftTerm, number>> = { month: TIMING.month.ms, year: TIMING.year.ms };

/** Under Reduce Motion: no move, the open card and the settled seal, and this fade. */
export const PLUS_UNWRAP_REDUCED_MS = GIFT_REDUCED_MOTION_MS;

/** The stage's light for a Hevalo+ gift: the grand gift's rays and sparkles, in the seal's gold rather than the gift's colour. */
export const PLUS_UNWRAP_LOOK: GiftMomentLook = { glow: 0.85, halo: 2.4, rays: 24, reach: 1, rayStrength: 0.55, sparkles: 14, turnMs: 80_000, burst: BURST.tier, sky: false };
export const PLUS_UNWRAP_GLOW = '#f6bd2f';
/** Once the seal has landed the rays sink to this strength, so the name and the words over them read calmly. */
export const PLUS_UNWRAP_RAYS_REST = 0.35;

/**
 * The unwrap for `term`, the seal settling at `settle`: pressed down and springing back, the leaves swinging open on
 * their hinges as the light breaks between them, the seal rising and turning in the light, then flying down to the name,
 * a little past its size and back, while the card goes. It ends with only the seal, where the name is.
 */
export function plusUnwrapPlay(term: PlusGiftTerm, settle: PlusUnwrapSettle = PLUS_UNWRAP_SETTLE): PlusUnwrapPlay {
  const t = TIMING[term];
  if (!t) throw new RangeError(`art: no Hevalo+ unwrap for ${String(term)}`);
  const [tx, ty] = settle.to;
  if (![tx, ty, settle.scale].every(Number.isFinite) || settle.scale <= 0) throw new RangeError('art: a Hevalo+ seal must settle at a point, at a size');
  const dx = tx - SEAL.cx;
  const dy = ty - SEAL.cy;
  const s = settle.scale;
  const goes = t.fly + 260;
  const hidden: Partial<GiftLoopPose> = { o: 0 };
  const leaf: GiftLoopBeat[] = [
    [t.pressed + 100, {}],
    [t.open - 80, { sx: 0.12 }, 'inOut'],
    [t.open, { sx: 0.02, o: 0 }, 'in'],
  ];
  const plans = {
    inside: {
      box: [0, 0, 1, 1] as const,
      from: hidden,
      beats: [
        [t.pressed + 60, {}],
        [t.pressed + 220, { o: 1 }, 'out'],
        [t.fly, {}],
        [goes, { o: 0, sx: 0.92, sy: 0.92 }, 'in'],
      ] as GiftLoopBeat[],
    },
    light: {
      box: [0, 0, 1, 1] as const,
      from: { o: 0, sx: 0.08, sy: 0.9 },
      beats: [
        [t.pressed, {}],
        [t.pressed + 120, { o: 0.9, sx: 0.14 }, 'out'],
        [t.open - 60, { o: 1, sx: 1.6, sy: 1.08 }, 'out'],
        [t.risen, { o: 0.75, sx: 1.2, sy: 1 }],
        [t.fly, {}],
        [goes, { o: 0, sx: 0.8 }, 'in'],
      ] as GiftLoopBeat[],
    },
    doorLeft: { box: [0, 0, 1, 1] as const, beats: leaf },
    doorRight: { box: [0, 0, 1, 1] as const, beats: leaf },
    sealShadow: {
      box: [0, 0, 1, 1] as const,
      beats: [
        [t.pressed, { sx: 1.06, sy: 1.06 }, 'out'],
        [t.pressed + 160, { sx: 1, sy: 1 }],
        [t.open - 100, { o: 0, sx: 1.3, sy: 1.3 }, 'out'],
      ] as GiftLoopBeat[],
    },
    sparks: {
      box: [0, 0, 1, 1] as const,
      from: { o: 0, sx: 0.5, sy: 0.5 },
      beats: [
        [t.open - 180, {}],
        [t.open + 80, { o: 1, sx: 1.08, sy: 1.08 }, 'out'],
        [t.open + 620, { o: 0, sx: 1.45, sy: 1.45, y: -4 }, 'in'],
      ] as GiftLoopBeat[],
    },
    wreath: {
      box: [0, 0, 1, 1] as const,
      from: { o: 0, sx: 0.6, sy: 0.6, rot: -40 },
      beats:
        term === 'year'
          ? ([
              [t.open, {}],
              [t.risen + 220, { o: 1, sx: 1, sy: 1, rot: 0 }, 'out'],
              [t.fly - 80, { rot: 12 }, 'linear'],
              [t.fly + 200, { o: 0, sx: 1.25, sy: 1.25, rot: 20 }, 'in'],
            ] as GiftLoopBeat[])
          : [],
    },
    seal: {
      box: [0, 0, 1, 1] as const,
      beats: [
        [Math.round(t.pressed * 0.5), { sx: 1.1, sy: 0.9 }, 'out'],
        [t.pressed, { sx: 0.9, sy: 0.9 }],
        [t.pressed + 110, { sx: 1.05, sy: 1.05 }, 'out'],
        [t.pressed + 200, { sx: 1, sy: 1 }],
        [t.open - 200, { y: RISE.y * 0.5, sx: 1.18, sy: 1.18, rot: -8 }, 'out'],
        [t.risen, { y: RISE.y, sx: RISE.scale, sy: RISE.scale, rot: 0 }],
        // the seal catches its breath in the light, then leans into its flight and settles upright
        [t.fly, { sx: RISE.scale * 1.03, sy: RISE.scale * 1.03 }],
        [t.land - 140, { x: dx, y: dy, sx: s * 1.28, sy: s * 1.28, rot: 10 }, 'inOut'],
        [t.land, { sx: s, sy: s, rot: 0 }, 'out'],
      ] as GiftLoopBeat[],
    },
  };
  const loop = giftLoop(t.ms, plans);
  const tracks = Object.fromEntries(loop.layers.map((l) => [l.name, l.keys])) as Record<PlusUnwrapPart, readonly GiftLoopKey[]>;
  return {
    term,
    ms: t.ms,
    tracks,
    burstMs: t.open - 120,
    settleMs: t.land,
    haptics: [
      { ms: t.pressed, event: 'tap' },
      { ms: t.open - 120, event: 'correct' },
      { ms: t.land, event: 'celebrate' },
    ],
  };
}

/** Each part's pose at `ms` into a play: what a still frame of it, or a test, reads. */
export function plusUnwrapPoseAt(play: PlusUnwrapPlay, part: PlusUnwrapPart, ms: number): GiftLoopPose {
  return giftLoopPoseAt(play.tracks[part], Math.max(0, Math.min(1, ms / play.ms)));
}
