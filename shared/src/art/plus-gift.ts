/**
 * Hevalo+ given as a gift, painted as the other gifts are (gift-art.ts): the member's gold rosette struck as a medallion
 * (plus-medal.ts). A month is the medallion standing on its edge, tied at the top with a teal satin bow; a year is the
 * same medallion larger, set round with twelve beads of turquoise and coral, one for each month, resting upright on a
 * red velvet cushion with gold piping and tassels. Each lives as the gifts do (gift-loop.ts): light runs across the
 * gold, a sparkle comes and goes, the ribbon or the tassels sway, and the round's first frame is the still picture.
 */
import { layer } from './gift-canvas.js';
import { GiftCanvas } from './gift-canvas.js';
import { GIFT_LOOP_SCALE, giftLoop, giftLoopSweepLayers, type GiftLoop, type GiftLoopBeat, type GiftLoopBox, type GiftLoopPlan } from './gift-loop.js';
import { PLUS_GOLD, lobeTip, paintMedal, type MedalPlace } from './plus-medal.js';
import { checkSize, prefixFor, seeded, type Pt } from './svg.js';
import {
  along,
  band,
  brush,
  ellipse,
  floor,
  lerp,
  outline,
  paint,
  polygon,
  rest,
  roundish,
  scaleAbout,
  side,
  streaks,
  touch,
  tremble,
  within,
  type Rnd,
  type Tone,
} from './gift-paint.js';

/** The two Hevalo+ gifts: a month and a year of membership. */
export const PLUS_GIFT_TERMS = ['month', 'year'] as const;
export type PlusGiftTerm = (typeof PLUS_GIFT_TERMS)[number];

export function isPlusGiftTerm(term: string): term is PlusGiftTerm {
  return (PLUS_GIFT_TERMS as readonly string[]).includes(term);
}

/** What each picture shows: its label until an app passes a translated one. */
const LABELS: Readonly<Record<PlusGiftTerm, string>> = {
  month: 'Hevalo+ for a month: the gold rosette tied with a teal bow',
  year: 'Hevalo+ for a year: the gold rosette set with twelve beads on a velvet cushion',
};

/** The teal satin of the month's bow. */
const SATIN: Tone = { base: '#0c8f8b', light: '#41c9bf', shade: '#05595a' };
const SATIN_DEEP = '#033f40';
/** The year's cushion: red velvet, its piping and tassels in gold. */
const VELVET: Tone = { base: '#a3202f', light: '#cf4a52', shade: '#6c1220' };
const TURQUOISE: Tone = { base: '#27b3a5', light: '#93e6d9', shade: '#137068' };
const CORAL: Tone = { base: '#df5c45', light: '#ffab92', shade: '#99301f' };

/** Where each medallion stands. */
const MONTH_MEDAL: MedalPlace = { cx: 57, cy: 64, r: 33, squash: 0.9, depth: 0.12 };
const YEAR_MEDAL: MedalPlace = { cx: 60, cy: 51, r: 30, squash: 0.9, depth: 0.12 };
/** Where the month's bow is knotted, over the ring at the medallion's top. */
const KNOT: Pt = [57, 22];

// ─────────────────────────────────────────────────────────────── the rounds

/** A sparkle coming out at `at`, turning a little as it brightens, and gone again well before the round ends. */
function twinkle(box: GiftLoopBox, origin: Pt, at: number, ms: number, peak = 1): GiftLoopPlan {
  const beats: GiftLoopBeat[] = [
    [at, { o: 0, sx: 0.4, sy: 0.4, rot: -14 }, 'linear'],
    [at + 380, { o: peak, sx: 1, sy: 1, rot: 0 }, 'out'],
    [at + 560, { o: peak }, 'linear'],
    [at + 1200, { o: 0, sx: 0.5, sy: 0.5, rot: 16 }, 'inOut'],
    [ms, { sx: 0.4, sy: 0.4, rot: -14 }, 'linear'],
  ];
  return { box, origin, from: { o: 0, sx: 0.4, sy: 0.4, rot: -14 }, beats };
}

/** A gentle swing to either side about `origin` and back, once a round, starting at rest. */
function sway(box: GiftLoopBox, origin: Pt, deg: number, phase = 0): GiftLoopPlan {
  return { box, origin, samples: 48, motion: (t) => ({ rot: deg * (Math.sin(Math.PI * 2 * (t + phase)) - Math.sin(Math.PI * 2 * phase)) }) };
}

/** The bands of light that cross a medallion's face, left to right: where each lies, as [x, y] of its middle. */
function shineSpots(m: MedalPlace): Pt[] {
  return [-0.62, -0.32, 0, 0.32, 0.62].map((u): Pt => [m.cx + u * m.r * (m.squash ?? 1), m.cy - u * m.r * 0.18]);
}
/** A shine's box: the whole face and a margin, so its band, kept to the face, never meets the box's edge. */
const faceBox = (m: MedalPlace): GiftLoopBox => {
  const rx = m.r * (m.squash ?? 1) * 1.1;
  const ry = m.r * 1.1;
  const x = Math.floor(m.cx - rx - 2);
  const y = Math.floor(m.cy - ry - 2);
  return [x, y, Math.ceil(m.cx + rx + 2) - x, Math.ceil(m.cy + ry + 2) - y];
};
const SHINES = ['shine1', 'shine2', 'shine3', 'shine4', 'shine5'] as const;

const MONTH_MS = 4800;
const YEAR_MS = 5400;

/** The month: light runs over the gold, the bow's tails stir, and a sparkle comes out over its shoulder. */
const MONTH_LOOP = giftLoop(MONTH_MS, {
  ...giftLoopSweepLayers(SHINES, SHINES.map(() => faceBox(MONTH_MEDAL)), 500, 1500),
  tails: sway([30, 17, 56, 36], KNOT, 2.4),
  bow: { box: [30, 7, 54, 25] },
  spark: twinkle([80, 22, 14, 14], [87, 29], 2500, MONTH_MS),
});

/** Where the year's tassels hang from: the cushion's two near corners. */
const TASSELS: readonly Pt[] = [[14.6, 96], [105.4, 96]];
const TASSEL_BOX: Readonly<Record<'left' | 'right', GiftLoopBox>> = { left: [7, 93, 14, 19], right: [99, 93, 14, 19] };

/** Where the year's sparkles come out: over three of its beads. */
const YEAR_GLINTS: readonly Pt[] = [lobeTip(YEAR_MEDAL, 10, 0.9), lobeTip(YEAR_MEDAL, 2, 0.9), lobeTip(YEAR_MEDAL, 0, 0.9)];
const glintBox = ([x, y]: Pt): GiftLoopBox => [Math.round(x) - 7, Math.round(y) - 7, 14, 14];

/** The year: light runs over the gold, the tassels swing, and sparkles come out over its beads in turn. */
const YEAR_LOOP = giftLoop(YEAR_MS, {
  cushion: { box: [10, 72, 100, 42] },
  medal: { box: [28, 14, 66, 74] },
  ...giftLoopSweepLayers(SHINES, SHINES.map(() => faceBox(YEAR_MEDAL)), 700, 1600),
  tasselLeft: sway(TASSEL_BOX.left, TASSELS[0]!, 4, 0),
  tasselRight: sway(TASSEL_BOX.right, TASSELS[1]!, 4, 0.3),
  glint1: twinkle(glintBox(YEAR_GLINTS[0]!), YEAR_GLINTS[0]!, 2700, YEAR_MS),
  glint2: twinkle(glintBox(YEAR_GLINTS[1]!), YEAR_GLINTS[1]!, 3300, YEAR_MS, 0.9),
  glint3: twinkle(glintBox(YEAR_GLINTS[2]!), YEAR_GLINTS[2]!, 4000, YEAR_MS, 0.85),
});

/** Each Hevalo+ gift's round, as the gifts' rounds are written. */
export const PLUS_GIFT_LOOPS: Readonly<Record<PlusGiftTerm, GiftLoop>> = { month: MONTH_LOOP, year: YEAR_LOOP };

// ─────────────────────────────────────────────────────────────── painting

/** A four-pointed sparkle of light: two long strokes crossed and two short ones between, and a bright eye. */
function sparkle(dr: GiftCanvas, [x, y]: Pt, reach: number, colour = '#fff4cf'): void {
  paint(dr, touch(x, y, reach * 2, reach * 0.24, 0) + touch(x, y, reach * 2, reach * 0.24, 90), colour);
  paint(dr, touch(x, y, reach * 1.1, reach * 0.16, 45) + touch(x, y, reach * 1.1, reach * 0.16, -45), colour, 0.65);
  paint(dr, ellipse(x, y, reach * 0.28, reach * 0.28), '#ffffff');
}

/** A shine: a soft diagonal band of light laid on the medallion's face, kept to it. */
function shine(dr: GiftCanvas, face: readonly Pt[], [x, y]: Pt, r: number): void {
  within(dr, outline(face), () => {
    paint(dr, touch(x, y, r * 2.6, r * 0.16, -62), PLUS_GOLD.glint, 0.55);
    paint(dr, touch(x + r * 0.12, y - r * 0.05, r * 2.2, r * 0.06, -62), '#ffffff', 0.8);
  });
}

/** A strip of ribbon along a curve through `pts`, `width` across, its far end cut in a swallow's tail. */
function strip(pts: readonly Pt[], width: number, notch: number): Pt[] {
  const line = along(pts, 12);
  const left: Pt[] = [];
  const right: Pt[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const w = (width / 2) * (1 - 0.12 * (i / (line.length - 1)));
    left.push([p[0] + nx * w, p[1] + ny * w]);
    right.push([p[0] - nx * w, p[1] - ny * w]);
  });
  const end = line[line.length - 1]!;
  const before = line[line.length - 2]!;
  const l = Math.hypot(end[0] - before[0], end[1] - before[1]) || 1;
  const cut: Pt = [end[0] - ((end[0] - before[0]) / l) * notch, end[1] - ((end[1] - before[1]) / l) * notch];
  return [...left, cut, ...right.reverse()];
}

/** One loop of a bow from the knot toward `tip`: a satin loop pinched at the knot, its hollow showing the ribbon's inside. */
function bowLoop(dr: GiftCanvas, rnd: Rnd, knot: Pt, tip: Pt, width: number): void {
  const shape = (grow: number, toward: number): Pt[] => {
    const [dx, dy] = [tip[0] - knot[0], tip[1] - knot[1]];
    const len = Math.hypot(dx, dy);
    const [ux, uy] = [dx / len, dy / len];
    const [nx, ny] = [-uy, ux];
    const c = lerp(knot, tip, 0.5 + toward);
    const out: Pt[] = [];
    for (let i = 0; i < 28; i++) {
      const th = (i / 28) * Math.PI * 2;
      const u = Math.cos(th);
      const v = Math.sin(th) * (0.3 + 0.7 * Math.pow((u + 1) / 2, 0.55));
      out.push([c[0] + ux * u * (len / 2) * grow + nx * v * (width / 2) * grow, c[1] + uy * u * (len / 2) * grow + ny * v * (width / 2) * grow]);
    }
    return tremble(out, rnd, 0.12);
  };
  const outer = shape(1, 0);
  paint(dr, outline(outer), SATIN.base);
  side(dr, outer, -0.9, -1.2, SATIN.shade);
  side(dr, outer, 0.7, 0.8, SATIN.light, { grow: 0.98 });
  const hollow = shape(0.56, 0.12);
  paint(dr, outline(hollow), SATIN_DEEP);
  side(dr, hollow, 0.6, 0.7, SATIN.shade);
}

/** The month: the medallion on its edge, a ring at its top, and a teal satin bow tied through it. */
function paintMonth(dr: GiftCanvas, rnd: Rnd): void {
  const m = MONTH_MEDAL;
  floor(dr, rnd, m.cx + 9, m.cy + m.r * 1.07 + 1.6, 34, 4.4);
  rest(dr, rnd, m.cx + 5, m.cy + m.r * 1.07 + 1.2, 27, 3.4);
  // the ring the ribbon is drawn through, standing up from the top lobe
  const ringAt: Pt = [m.cx, m.cy - m.r * 1.07 - 2.4];
  const ring = roundish(ringAt[0], ringAt[1], 3.4, 3.8, rnd, { wobble: 0.01, tremor: 0.05, count: 24 });
  band(dr, ring, scaleAbout(ring, ringAt[0], ringAt[1], 0.52), PLUS_GOLD.edge);
  band(dr, ring.map(([x, y]): Pt => [x - 0.4, y - 0.3]), scaleAbout(ring, ringAt[0] - 0.2, ringAt[1] - 0.2, 0.62), PLUS_GOLD.rim);
  const face = paintMedal(dr, rnd, m);
  shineSpots(m).forEach((spot, i) => layer(dr, SHINES[i]!, () => shine(dr, face, spot, m.r)));
  layer(dr, 'tails', () => {
    const tails: Array<[Pt[], number]> = [
      [[KNOT, [50, 27], [43, 34], [39, 41]], 1],
      [[KNOT, [64, 27.6], [71, 35], [75, 42.5]], -1],
    ];
    for (const [path, s] of tails) {
      const tail = tremble(strip(path, 6.2, 2.6), rnd, 0.1);
      paint(dr, outline(tail), SATIN.base);
      side(dr, tail, 0, -1.3, SATIN.shade);
      within(dr, outline(tail), () => paint(dr, brush(path.slice(1).map(([x, y]): Pt => [x - s * 0.3, y - 1]), 1.4, rnd, { start: 0.4, end: 0.1 }), SATIN.light, 0.85));
    }
  });
  layer(dr, 'bow', () => {
    bowLoop(dr, rnd, KNOT, [36, 14.5], 15);
    bowLoop(dr, rnd, KNOT, [78, 13.5], 15);
    const knot = roundish(KNOT[0], KNOT[1], 4.4, 3.8, rnd, { wobble: 0.03, tremor: 0.1, count: 18 });
    paint(dr, outline(knot), SATIN.base);
    side(dr, knot, -0.8, -0.9, SATIN.shade);
    side(dr, knot, 0.7, 0.6, SATIN.light);
    paint(dr, brush([[KNOT[0] - 1.6, KNOT[1] - 2.2], [KNOT[0] - 0.4, KNOT[1]], [KNOT[0] - 1.2, KNOT[1] + 2.4]], 0.7, rnd), SATIN_DEEP, 0.6);
  });
  layer(dr, 'spark', () => sparkle(dr, [87, 29], 5));
}

/** The year: a cushion of red velvet piped in gold, and on it the medallion set with twelve beads. */
function paintYear(dr: GiftCanvas, rnd: Rnd): void {
  const m = YEAR_MEDAL;
  // the cushion: square and stuffed, seen from a little above, its corners pinched where the tassels are sewn, its
  // edges swelling between them, and its front side deepest in the middle
  const bl: Pt = [25, 77];
  const br: Pt = [95, 77];
  const fr: Pt = [106, 95];
  const fl: Pt = [14, 95];
  const swell = (a: Pt, b: Pt, by: number, n = 12): Pt[] => {
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy);
    const [nx, ny] = [dy / l, -dx / l];
    return Array.from({ length: n }, (_, i): Pt => {
      const t = i / n;
      const bulge = by * Math.sin(Math.PI * t);
      return [a[0] + dx * t + nx * bulge, a[1] + dy * t + ny * bulge];
    });
  };
  const cushionTop = tremble([...swell(bl, br, 2.6), ...swell(br, fr, 3.4, 8), ...swell(fr, fl, 3.4, 16), ...swell(fl, bl, 3.4, 8)], rnd, 0.2);
  const frontEdge = swell(fr, fl, 3.4, 16);
  const under = [...frontEdge, fl, ...swell([fl[0] + 0.6, fl[1] + 2.6], [fr[0] - 0.6, fr[1] + 2.6], 9.4, 16), fr].map(([x, y]): Pt => [x, y]);
  const front = tremble(under, rnd, 0.2);
  floor(dr, rnd, 63, 106, 50, 5);
  // the cushion and the medallion stand still in layers of their own, under the light that moves over them
  layer(dr, 'cushion', () => {
    paint(dr, outline(front), VELVET.shade);
    within(dr, outline(front), () => {
      // the swollen front catches a band of light along its middle, under a woven band of gold lozenges
      paint(dr, brush([[20, 99.5], [60, 104.6], [100, 99.5]], 3.4, rnd, { start: 0.3, end: 0.3, peak: 0.5, count: 18 }), VELVET.base, 0.9);
      let lozenges = '';
      for (let i = 0; i < 12; i++) {
        const x = 22.5 + i * 6.8;
        const y = 101.4 + 3.2 * Math.sin((Math.PI * (x - 14)) / 92);
        lozenges += polygon([[x - 2, y], [x, y - 1.5], [x + 2, y], [x, y + 1.5]]);
      }
      paint(dr, lozenges, '#e7b955', 0.9);
    });
    paint(dr, outline(cushionTop), VELVET.base);
    side(dr, cushionTop, -2.2, -2.8, VELVET.shade, { grow: 0.99 });
    side(dr, cushionTop, 2, 2.4, VELVET.light, { grow: 0.96 });
    within(dr, outline(cushionTop), () => {
      paint(dr, streaks(rnd, [16, 76, 104, 98], 36, 4, 8, 0.9), VELVET.light, 0.22);
      // the stuffing rounds the top up toward its middle
      paint(dr, outline(roundish(54, 84, 26, 5.4, rnd)), VELVET.light, 0.35);
    });
    // the gold piping along the front seam, its lit side up
    paint(dr, brush(frontEdge.slice(1, -1), 1.5, rnd, { start: 0.8, end: 0.8, peak: 0.5, count: 24 }), PLUS_GOLD.shade);
    paint(dr, brush(frontEdge.slice(1, -1).map(([x, y]): Pt => [x, y - 0.4]), 0.6, rnd, { start: 0.6, end: 0.6, peak: 0.5, count: 24 }), PLUS_GOLD.light);
    // where the medallion presses into the velvet
    paint(dr, outline(roundish(m.cx + 3, m.cy + m.r * 1.03, 17, 3.4, rnd)), VELVET.shade, 0.9);
    paint(dr, outline(roundish(m.cx + 2, m.cy + m.r * 1.05, 10, 1.8, rnd)), '#3e0912', 0.5);
  });
  let face: Pt[] = [];
  layer(dr, 'medal', () => {
    face = paintMedal(dr, rnd, m);
    // twelve beads, one on each lobe, turquoise and coral by turns
    for (let i = 0; i < 12; i++) {
      const [x, y] = lobeTip(m, i, 0.905);
      const tone = i % 2 === 0 ? TURQUOISE : CORAL;
      const r = m.r * 0.068;
      paint(dr, ellipse(x + 0.35, y + 0.45, r, r), PLUS_GOLD.deep);
      paint(dr, ellipse(x, y, r, r), tone.base);
      paint(dr, ellipse(x + r * 0.25, y + r * 0.3, r * 0.6, r * 0.55), tone.shade, 0.6);
      paint(dr, ellipse(x - r * 0.32, y - r * 0.34, r * 0.34, r * 0.3), tone.light);
    }
  });
  shineSpots(m).forEach((spot, i) => layer(dr, SHINES[i]!, () => shine(dr, face, spot, m.r)));
  // the tassels at the two near corners, each hung from a gold knot
  (['tasselLeft', 'tasselRight'] as const).forEach((name, i) => {
    const [x, y] = TASSELS[i]!;
    const dir = i === 0 ? -1 : 1;
    layer(dr, name, () => {
      paint(dr, ellipse(x, y + 0.2, 1.5, 1.3), PLUS_GOLD.edge);
      paint(dr, brush([[x, y], [x + dir * 0.4, y + 2.4], [x + dir * 0.3, y + 4.4]], 1, rnd, { start: 1, end: 1 }), PLUS_GOLD.edge);
      const head = roundish(x + dir * 0.3, y + 5.4, 2.3, 2.1, rnd, { count: 14, tremor: 0.05 });
      paint(dr, outline(head), PLUS_GOLD.rim);
      side(dr, head, 0.5, 0.5, PLUS_GOLD.light);
      let threads = '';
      for (let k = 0; k < 7; k++) {
        const ox = (k - 3) * 0.66;
        threads += brush([[x + dir * 0.3 + ox * 0.6, y + 6.8], [x + dir * 0.3 + ox, y + 9.6], [x + dir * 0.3 + ox * 1.15, y + 12.6]], 0.9, rnd, { start: 1, end: 0.5, peak: 0.3, count: 6 });
      }
      paint(dr, threads, PLUS_GOLD.shade);
      paint(dr, brush([[x + dir * 0.3 - 1, y + 7.4], [x + dir * 0.3 - 1.1, y + 11]], 0.7, rnd), PLUS_GOLD.light, 0.8);
    });
  });
  YEAR_GLINTS.forEach((p, i) => layer(dr, `glint${i + 1}`, () => sparkle(dr, p, 4.6)));
}

const PAINTERS: Readonly<Record<PlusGiftTerm, (dr: GiftCanvas, rnd: Rnd) => void>> = { month: paintMonth, year: paintYear };

/**
 * Paints a Hevalo+ gift onto a canvas laid out for its round, with its own seed, so the gift pictures (gift-art.ts) draw
 * exactly this picture.
 */
export function paintPlusGift(dr: GiftCanvas, term: PlusGiftTerm): void {
  PAINTERS[term](dr, seeded(`plus-gift|${term}`));
}

function painted(term: PlusGiftTerm, prefix: string): GiftCanvas {
  const dr = new GiftCanvas(prefix, PLUS_GIFT_LOOPS[term]);
  paintPlusGift(dr, term);
  return dr;
}

export interface PlusGiftOptions {
  term: PlusGiftTerm;
  size?: number;
  title?: string;
  idPrefix?: string;
}

/** A Hevalo+ gift's picture on its own transparent square: the first frame of its round. */
export function plusGiftSvg(opts: PlusGiftOptions): string {
  if (!isPlusGiftTerm(opts.term)) throw new RangeError(`art: no Hevalo+ gift for ${String(opts.term)}`);
  const size = checkSize(opts.size, 120);
  return painted(opts.term, prefixFor(opts.idPrefix, 'plus-gift', opts.term)).svg(size, opts.title ?? LABELS[opts.term]);
}

/** A Hevalo+ gift's round cut into its parts, as a gift's are (gift-art.ts `giftLoopParts`). */
export function plusGiftLoopParts(term: PlusGiftTerm, scale = GIFT_LOOP_SCALE): { base: string | null; layers: ReadonlyArray<{ name: string; svg: string }>; painted: readonly string[]; hasBase: boolean } {
  const loop = PLUS_GIFT_LOOPS[term];
  const dr = painted(term, prefixFor(undefined, 'plus-gift', term));
  return {
    base: loop.base === 'own' ? dr.partSvg('base', scale) : null,
    layers: loop.layers.map((l) => ({ name: l.name, svg: dr.partSvg(l.name, scale) })),
    painted: dr.layers(),
    hasBase: dr.hasBase(),
  };
}
