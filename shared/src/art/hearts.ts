/**
 * The lesson's hearts and the potions that fill them again, drawn alike by both apps. Each heart is a small glass heart
 * full of pomegranate juice; a wrong answer cracks it in two along a zigzag and it spills, leaving the clear glass
 * socket, and a potion of the same juice fills them again: a round flask, corked, with a cord braided red and cream like
 * a kilim at its neck and a paper tag on a string. Both are built as layers with stable ids, back to front, because the
 * renderers move them;
 * `lessonHeartSvg` and `potionSvg` are the whole pictures. They are painted, not inked: no dark outlines, light from
 * the upper left, glass told by its glints, its lit rim and the dark its thickness bends the light into, and the juice
 * glowing a little from within.
 */
import { CANVAS, escapeXml, linearAt, n, n2, n3, prefixFor, radialAt, type Pt, type Stop } from './svg.js';

/** The lesson heart's layers, back to front: the empty glass, the full heart, its two broken halves, the chips, the shine. */
export const LESSON_HEART_PARTS = ['socket', 'heart', 'left', 'right', 'shards', 'shine'] as const;
export type LessonHeartPart = (typeof LESSON_HEART_PARTS)[number];

/** A potion's layers, back to front. */
export const POTION_PARTS = ['glow', 'back', 'liquid', 'front', 'cork', 'tag', 'bubbles'] as const;
export type PotionPart = (typeof POTION_PARTS)[number];

export type LessonHeartState = 'full' | 'empty';

/** A box in the drawing's units. */
export interface HeartArtBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One layer: its markup (defs and shapes, no `<svg>`) and the box round everything it draws. */
export interface HeartArtLayer<P extends string = string> {
  id: P;
  box: HeartArtBox;
  markup: string;
}

export interface LessonHeartDrawing {
  /** The canvas every layer is drawn in. */
  view: HeartArtBox;
  /** Where each part turns and scales: the heart's middle, and each half's lower tip, which it tips over as it falls. */
  pivots: Readonly<Record<LessonHeartPart, Pt>>;
  layers: Readonly<Record<LessonHeartPart, HeartArtLayer<LessonHeartPart>>>;
}

export interface PotionDrawing {
  /** How full the flask is drawn, 0 to 1. */
  level: number;
  view: HeartArtBox;
  /** Where each part turns and scales: the belly, the flask's foot, the cork's seat, the knot the tag hangs from. */
  pivots: Readonly<Record<PotionPart, Pt>>;
  layers: Readonly<Record<PotionPart, HeartArtLayer<PotionPart>>>;
}

export interface LessonHeartOptions {
  /** Display width in pixels; below `LESSON_HEART_SMALL` the fine detail goes, below `LESSON_HEART_TINY` most of the rest. */
  size?: number;
  idPrefix?: string;
}

export interface LessonHeartSvgOptions extends LessonHeartOptions {
  state: LessonHeartState;
  /** The accessible label. */
  title?: string;
}

export interface PotionOptions {
  /** Display width in pixels; below `POTION_SMALL` the fine detail goes, below `POTION_TINY` most of the rest. */
  size?: number;
  /** How full the flask is, 0 (drunk) to 1 (full, the default); a renderer steps through levels as it is drunk. */
  level?: number;
  idPrefix?: string;
}

export interface PotionSvgOptions extends PotionOptions {
  /** The accessible label. */
  title?: string;
}

export const HEART_ART_VIEW: HeartArtBox = { x: 0, y: 0, w: CANVAS, h: CANVAS };
/** The lesson bar shows hearts at 20–32 pixels and the out-of-hearts sheet at 96–160, so the steps fall between. */
export const LESSON_HEART_SMALL = 80;
export const LESSON_HEART_TINY = 40;
/** Potions show at 40–64 pixels in the bar, the bag and the shop, and at 140–200 in the sheet. */
export const POTION_SMALL = 100;
export const POTION_TINY = 52;

// ─────────────────────────────────────────────────────────────── colours

/**
 * Every colour the hearts and potions are drawn in. The juice is pomegranate red, from its glowing heart down to its
 * depth; the glass is a faintly rosy clear; the cork, the paper and the two yarns of the cord are warm and plain, so the
 * red stays the one strong colour.
 */
export const HEART_COLOURS = {
  juice: { high: '#ffbfc9', glow: '#ff5a72', light: '#e5364f', face: '#c8243f', shade: '#8f1630', deep: '#5a0c1e' },
  glass: { high: '#ffffff', light: '#fdf1f4', face: '#e6d3da', shade: '#a98c98', deep: '#5e4653' },
  cork: { light: '#ebbd88', face: '#c9915a', shade: '#97653b', deep: '#603e23' },
  paper: { light: '#fff8e8', face: '#f3e2bf', shade: '#d8bf92', deep: '#a6875b' },
  cord: { red: '#c8243f', redLight: '#ec5a70', redShade: '#8f1630', cream: '#f7e9cc', creamShade: '#d3b98f' },
  shine: { white: '#ffffff', warm: '#fff3d9' },
} as const;
const J = HEART_COLOURS.juice;
const G = HEART_COLOURS.glass;
const K = HEART_COLOURS.cork;
const P = HEART_COLOURS.paper;
const R = HEART_COLOURS.cord;
const S = HEART_COLOURS.shine;

// ─────────────────────────────────────────────────────────────── drawing kit

/** How much is drawn: 0 the tiny picture, 1 the small one, 2 the whole. */
type Detail = 0 | 1 | 2;

/** A layer being built: its own ids, defs and shapes. */
class Layer {
  private readonly defs: string[] = [];
  private readonly body: string[] = [];
  private count = 0;
  constructor(private readonly prefix: string) {}
  id(name: string): string {
    this.count += 1;
    return `${this.prefix}${name}${this.count}`;
  }
  def(markup: string): void {
    this.defs.push(markup);
  }
  add(markup: string): void {
    this.body.push(markup);
  }
  clip(d: string): string {
    const id = this.id('c');
    this.def(`<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    return id;
  }
  /** Shapes drawn inside `d` only. */
  within(d: string, draw: () => void): void {
    this.add(`<g clip-path="url(#${this.clip(d)})">`);
    draw();
    this.add('</g>');
  }
  /** A fill running from `a` to `b` on the canvas. */
  linear(stops: readonly Stop[], a: Pt, b: Pt): string {
    const id = this.id('g');
    this.def(linearAt(id, stops, a[0], a[1], b[0], b[1]));
    return `url(#${id})`;
  }
  /** A fill spreading from `c` out to `r`. */
  radial(stops: readonly Stop[], c: Pt, r: number): string {
    const id = this.id('r');
    this.def(radialAt(id, stops, c[0], c[1], r));
    return `url(#${id})`;
  }
  markup(): string {
    return (this.defs.length > 0 ? `<defs>${this.defs.join('')}</defs>` : '') + this.body.join('');
  }
}

const p = ([x, y]: Pt): string => `${n(x)} ${n(y)}`;
const poly = (pts: readonly Pt[]): string => `M${pts.map(p).join('L')}Z`;
const line = (pts: readonly Pt[]): string => `M${pts.map(p).join('L')}`;
const alpha = (a: number, what = 'fill'): string => (a >= 1 ? '' : ` ${what}-opacity="${n2(a)}"`);
const fill = (d: string, colour: string, a = 1, more = ''): string => `<path d="${d}" fill="${colour}"${alpha(a)}${more}/>`;
const stroke = (d: string, colour: string, width: number, a = 1): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${alpha(a, 'stroke')}/>`;
const add = ([x, y]: Pt, dx: number, dy: number): Pt => [x + dx, y + dy];
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** One cubic piece of an outline: its two handles and where it ends. */
type Seg = readonly [Pt, Pt, Pt];
/** An outline of cubic pieces from a starting point. */
interface Outline {
  from: Pt;
  segs: readonly Seg[];
}

const straight = (a: Pt, b: Pt): Seg => [lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b];
const cubics = (segs: readonly Seg[]): string => segs.map(([a, b, c]) => `C${p(a)} ${p(b)} ${p(c)}`).join('');
const open = (o: Outline): string => `M${p(o.from)}${cubics(o.segs)}`;
/** A path from the first point through cubic pieces, each given as its two handles and its end. */
const curve = (from: Pt, ...rest: readonly Pt[]): string => {
  const segs: Seg[] = [];
  for (let i = 0; i + 2 < rest.length; i += 3) segs.push([rest[i]!, rest[i + 1]!, rest[i + 2]!]);
  return `M${p(from)}${cubics(segs)}`;
};
const circle = ([x, y]: Pt, r: number, colour: string, a = 1): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${colour}"${alpha(a)}/>`;
const closed = (o: Outline): string => `${open(o)}Z`;
const mapOutline = (o: Outline, f: (q: Pt) => Pt): Outline => ({ from: f(o.from), segs: o.segs.map(([a, b, c]) => [f(a), f(b), f(c)] as const) });
const scaleAbout = (o: Outline, [cx, cy]: Pt, s: number): Outline => mapOutline(o, ([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);

/** An outline drawn down its right half and closed by that half mirrored back up the left, about x = `cx`. */
function mirrored(right: Outline, cx: number): Outline {
  const pts: Pt[] = [right.from, ...right.segs.flat()];
  const back = pts.reverse().map(([x, y]): Pt => [2 * cx - x, y]);
  const segs: Seg[] = [...right.segs];
  for (let i = 1; i + 2 < back.length; i += 3) segs.push([back[i]!, back[i + 1]!, back[i + 2]!]);
  return { from: right.from, segs };
}

/** An arc of the ellipse about `c` from angle `a0` to `a1` (degrees, clockwise from three o'clock), as cubic pieces. */
function arc(c: Pt, rx: number, ry: number, a0: number, a1: number): Seg[] {
  const pieces = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90));
  const step = (a1 - a0) / pieces;
  const k = (4 / 3) * Math.tan(rad(step) / 4);
  const at = (a: number): Pt => [c[0] + rx * Math.cos(rad(a)), c[1] + ry * Math.sin(rad(a))];
  const tangent = (a: number): Pt => [-rx * Math.sin(rad(a)), ry * Math.cos(rad(a))];
  const segs: Seg[] = [];
  for (let i = 0; i < pieces; i++) {
    const [s, e] = [a0 + step * i, a0 + step * (i + 1)];
    const [ps, pe, ts, te] = [at(s), at(e), tangent(s), tangent(e)];
    segs.push([add(ps, ts[0] * k, ts[1] * k), add(pe, -te[0] * k, -te[1] * k), pe]);
  }
  return segs;
}
const arcPoint = (c: Pt, rx: number, ry: number, a: number): Pt => [c[0] + rx * Math.cos(rad(a)), c[1] + ry * Math.sin(rad(a))];
const ellipse = (c: Pt, rx: number, ry: number): Outline => ({ from: arcPoint(c, rx, ry, 0), segs: arc(c, rx, ry, 0, 360) });

/** Points along an outline, for measuring it. */
function samples(o: Outline, per = 14): Pt[] {
  const pts: Pt[] = [o.from];
  let a = o.from;
  for (const [b, c, d] of o.segs) {
    for (let i = 1; i <= per; i++) {
      const t = i / per;
      const u = 1 - t;
      pts.push([
        u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
        u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
      ]);
    }
    a = d;
  }
  return pts;
}

/** The box round some points, grown by `pad`. */
function boxOf(pts: readonly Pt[], pad: number): HeartArtBox {
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const x = Math.floor((Math.min(...xs) - pad) * 10) / 10;
  const y = Math.floor((Math.min(...ys) - pad) * 10) / 10;
  return { x, y, w: Math.ceil((Math.max(...xs) + pad - x) * 10) / 10, h: Math.ceil((Math.max(...ys) + pad - y) * 10) / 10 };
}

/** A four-pointed star, `r` from its middle to a point. */
function sparkle([x, y]: Pt, r: number): string {
  const w = r * 0.24;
  const q = (cx: number, cy: number, ex: number, ey: number): string => `Q${n(x + cx)} ${n(y + cy)} ${n(x + ex)} ${n(y + ey)}`;
  return `M${n(x)} ${n(y - r)}${q(w, -w, r, 0)}${q(w, w, 0, r)}${q(-w, w, -r, 0)}${q(-w, -w, 0, -r)}Z`;
}

/** A row of half-waves at height `y` from `x0` to `x1`, closed below past the canvas: what lies under a liquid's surface. */
function underWave(x0: number, x1: number, y: number, amp: number, phase = 0): string {
  return `${waveLine(x0, x1, y, amp, phase)}L${n(x1)} ${CANVAS + 4}L${n(x0)} ${CANVAS + 4}Z`;
}
/** The surface itself, as a line. */
function waveLine(x0: number, x1: number, y: number, amp: number, phase = 0): string {
  const step = 11;
  let d = `M${n(x0)} ${n(y)}`;
  let up = phase % 2 === 0;
  for (let x = x0; x < x1 - 0.01; x += step) {
    const e = Math.min(x + step, x1);
    d += `Q${n((x + e) / 2)} ${n(y + (up ? -2 : 2) * amp * ((e - x) / step))} ${n(e)} ${n(y)}`;
    up = !up;
  }
  return d;
}

// ─────────────────────────────────────────────────────────────── the lesson heart

/** The heart's middle, and the right half of its outline from the cleft between its lobes down to its tip. */
const MID: Pt = [60, 62];
const HEART_RIGHT: Outline = {
  from: [60, 33],
  segs: [
    [[65, 21], [77, 14], [88.5, 15]],
    [[103, 16.2], [112.5, 28], [112, 43]],
    [[111.4, 60], [99, 73], [86, 84.5]],
    [[75, 94], [65, 100.5], [60, 107]],
  ],
};
const HEART = mirrored(HEART_RIGHT, 60);
const HEART_D = closed(HEART);
const HEART_BOX = boxOf(samples(HEART), 1);
/** The juice inside the glass, a wall's width in from it. */
const JUICE = scaleAbout(HEART, [60, 64], 0.885);
const JUICE_D = closed(JUICE);
/** How high the juice stands in a full heart: a sliver of clear glass shows in the tops of the lobes. */
const BRIM = 27.5;
/** The crack a wrong answer leaves, from the cleft down to the tip. */
const CRACK: readonly Pt[] = [
  [60, 33],
  [55.5, 44],
  [64, 53.5],
  [55, 63],
  [63.5, 73.5],
  [56.5, 84],
  [62, 95],
  [60, 107],
];
const HALF_LEFT: readonly Pt[] = [[0, 0], [60, 0], ...CRACK, [60, CANVAS], [0, CANVAS]];
const HALF_RIGHT: readonly Pt[] = [[60, 0], [CANVAS, 0], [CANVAS, CANVAS], [60, CANVAS], ...[...CRACK].reverse()];

/** The gloss along the left lobe's upper curve, where the light from the upper left falls on the glass. */
const LOBE_GLINT = `M17.5 52C13 40 18.5 25 32 19.5C35.5 18.3 37.5 19.6 35 21.8C26 27 21.4 37.6 23.4 50C24 53.8 19.2 55.6 17.5 52Z`;
const LOBE_GLINT_TINY = `M15.5 53C10 40 16.5 22.5 33 17C38.5 15.5 40.5 19.5 36.5 22.2C27.5 28 23.5 38 25.4 50.5C26.2 55.2 18 58 15.5 53Z`;

/** The lit rim, brightest toward the light and again where light leaves the glass at the lower right. */
function rimLight(l: Layer, d: string, width: number, strength: number): void {
  const paint = l.linear(
    [
      [0, G.high, 0.95 * strength],
      [0.38, G.light, 0.3 * strength],
      [0.66, G.light, 0.08 * strength],
      [1, J.high, 0.75 * strength],
    ],
    [22, 16],
    [98, 100],
  );
  l.add(`<path d="${d}" fill="none" stroke="${paint}" stroke-width="${n(width)}" stroke-linejoin="round"/>`);
}

/** The empty glass: clear and dim, faint in its middle and darker toward its edges, lit along its rim. */
function socketLayer(l: Layer, detail: Detail): HeartArtBox {
  l.add(fill(HEART_D, l.radial([[0, G.light, 0.3], [0.5, G.face, 0.55], [0.8, G.shade, 0.85], [1, G.deep, 0.8]], [52, 50], 62)));
  if (detail > 0) {
    // the dark the glass's thickness bends the light into, along its lower right
    l.within(HEART_D, () => l.add(stroke(JUICE_D, l.linear([[0, G.deep, 0], [0.6, G.deep, 0.1], [1, G.deep, 0.4]], [40, 40], [92, 96]), 7)));
    l.add(fill(JUICE_D, l.linear([[0, G.high, 0.25], [0.5, G.high, 0], [1, G.light, 0.15]], [30, 20], [90, 100])));
  }
  rimLight(l, HEART_D, detail === 0 ? 4.4 : detail === 1 ? 3 : 2.2, 0.9);
  l.add(fill(detail === 0 ? LOBE_GLINT_TINY : LOBE_GLINT, G.high, detail === 0 ? 0.85 : 0.7));
  if (detail > 0) l.add(`<ellipse cx="88" cy="24.5" rx="5" ry="2.4" transform="rotate(18 88 24.5)" fill="${G.high}" fill-opacity="0.45"/>`);
  if (detail === 2) {
    l.add(`<ellipse cx="33" cy="33" rx="3.6" ry="2.6" transform="rotate(-40 33 33)" fill="${G.high}" fill-opacity="0.8"/>`);
    l.add(`<circle cx="96.5" cy="29" r="1.5" fill="${G.high}" fill-opacity="0.6"/>`);
  }
  return HEART_BOX;
}

/** The full heart: glass brimming with pomegranate juice that glows from within, glossy toward the light. */
function paintHeart(l: Layer, detail: Detail): void {
  if (detail === 0) {
    // At twenty pixels the heart is one glowing red shape with a gloss and a lit edge.
    l.add(fill(HEART_D, l.linear([[0, J.light], [0.42, J.face], [1, J.shade]], [28, 18], [84, 104])));
    l.add(fill(HEART_D, l.radial([[0, J.glow, 0.85], [0.55, J.glow, 0.25], [1, J.glow, 0]], [63, 74], 34)));
    rimLight(l, HEART_D, 4.4, 0.8);
    l.add(fill(LOBE_GLINT_TINY, G.high, 0.9));
    l.add(`<circle cx="87" cy="25" r="4" fill="${G.high}" fill-opacity="0.55"/>`);
    return;
  }
  const below = underWave(4, 116, BRIM, 1.1, 1);
  // The glass above the juice: clear, a little rosy.
  l.add(fill(HEART_D, l.radial([[0, G.light, 0.3], [0.6, G.face, 0.45], [1, G.shade, 0.75]], [50, 40], 60)));
  l.within(below, () => {
    // Where juice stands behind it the glass's thickness reads dark red, the juice deepening to its edges.
    l.add(fill(HEART_D, l.linear([[0, J.face], [0.45, J.shade], [1, J.deep]], [22, 22], [98, 104])));
    l.add(fill(JUICE_D, l.radial([[0, J.glow], [0.28, J.light], [0.6, J.face], [0.92, J.shade]], [60, 72], 50)));
    l.within(JUICE_D, () => {
      // the glass's edge bending the light: a dark band inside the juice's own edge, deepest at the lower right
      l.add(stroke(JUICE_D, l.linear([[0, J.deep, 0], [0.45, J.deep, 0.3], [1, J.deep, 0.8]], [28, 28], [92, 100]), detail === 2 ? 8 : 9));
      // light through the juice gathering at its lower right, where it leaves the glass
      const caustic = `M100 58C98 72 84 86 66 98`;
      l.add(stroke(caustic, l.linear([[0, J.glow, 0], [0.45, J.glow, 0.9], [1, J.glow, 0]], [100, 58], [66, 98]), 7));
      l.add(stroke(caustic, l.linear([[0, J.high, 0], [0.5, J.high, 0.8], [1, J.high, 0]], [100, 58], [66, 98]), 2));
      if (detail === 2) {
        // a slow swirl in the juice, a broad soft streak of light turning through it
        const swirl = 'M24 54C38 44 54 48 64 57C74 66 86 64 96 52';
        l.add(stroke(swirl, J.high, 8, 0.1));
        l.add(stroke(swirl, J.high, 2.2, 0.2));
        const beads: readonly (readonly [Pt, number])[] = [
          [[70, 44], 1.6],
          [[76, 52], 1.1],
          [[48, 84], 1.3],
        ];
        for (const [at, r] of beads) l.add(circle(at, r, J.high, 0.55));
      }
    });
  });
  // The juice's surface: a lit line where it meets the glass, and the lighter top seen just below it.
  l.within(JUICE_D, () => {
    l.add(stroke(waveLine(4, 116, BRIM + 2.2, 1.1, 1), J.light, 3.2, 0.7));
    l.add(stroke(waveLine(4, 116, BRIM, 1.1, 1), J.high, detail === 2 ? 1.2 : 1.6, 0.85));
  });
  rimLight(l, HEART_D, detail === 1 ? 3 : 2.2, 1);
  l.add(fill(LOBE_GLINT, G.high, 0.9));
  // a window of light on the gloss, and the smaller glint on the right lobe
  l.add(`<ellipse cx="33" cy="33" rx="3.6" ry="2.6" transform="rotate(-40 33 33)" fill="${G.high}"/>`);
  l.add(`<ellipse cx="88" cy="24.5" rx="5.4" ry="2.5" transform="rotate(18 88 24.5)" fill="${G.high}" fill-opacity="0.7"/>`);
  if (detail === 2) l.add(`<circle cx="96.5" cy="29" r="1.5" fill="${G.high}" fill-opacity="0.8"/>`);
}

function heartLayer(l: Layer, detail: Detail): HeartArtBox {
  paintHeart(l, detail);
  return HEART_BOX;
}

/** One half of the cracked heart: the full heart cut along the crack. */
function halfLayer(l: Layer, detail: Detail, half: readonly Pt[]): HeartArtBox {
  const cut = poly(half);
  l.within(cut, () => {
    paintHeart(l, detail);
    const crack = line(CRACK);
    // the juice dark where the glass broke, and the broken edge catching the light
    l.add(stroke(crack, J.deep, detail === 0 ? 5 : 3.4, 0.6));
    l.add(stroke(crack, G.high, detail === 0 ? 3 : 1.8, 0.9));
  });
  const heart = samples(HEART).filter(([x]) => (half === HALF_LEFT ? x <= 64.5 : x >= 54.5));
  return boxOf([...heart, ...CRACK], 1.5);
}

/** The glass chips and drops of juice thrown out as the heart breaks, round its middle. */
function shardsLayer(l: Layer, detail: Detail): HeartArtBox {
  const pts: Pt[] = [];
  const chips: readonly (readonly [Pt, number, number])[] = [
    [[40, 30], 6, 20],
    [[84, 28], 5, -35],
    [[24, 70], 5.4, 60],
    [[97, 66], 4.6, 10],
    [[46, 100], 4.2, -20],
    [[78, 103], 3.8, 45],
  ];
  const shown = detail === 0 ? chips.slice(0, 4) : chips;
  for (const [[x, y], s, turn] of shown) {
    const k = (detail === 0 ? 1.4 : 1) * s;
    const at = (deg: number, r: number): Pt => [x + Math.cos(rad(deg + turn)) * r * k, y + Math.sin(rad(deg + turn)) * r * k];
    const chip = [at(-90, 1), at(10, 0.8), at(120, 0.95), at(200, 0.55)];
    l.add(fill(poly(chip), G.face, 0.85));
    l.add(fill(poly([chip[0]!, chip[1]!, [x, y]]), G.high, 0.9));
    if (detail === 2) l.add(fill(poly([chip[2]!, chip[3]!, [x, y]]), J.light, 0.55));
    pts.push(...chip);
  }
  const drops: readonly (readonly [Pt, number])[] = [
    [[50, 58], 3.6],
    [[72, 50], 3],
    [[62, 82], 3.2],
    [[32, 92], 2.6],
    [[90, 88], 2.8],
  ];
  for (const [[x, y], r] of detail === 0 ? drops.slice(0, 3) : drops) {
    const k = detail === 0 ? 1.4 : 1;
    const q = r * k;
    // a drop falling, its tail drawn up behind it
    const d = (dx: number, dy: number): Pt => [x + q * dx, y + q * dy];
    const right = [d(0.4, -1.2), d(1, -0.6), d(1, 0), d(1, 0.6), d(0.55, 1), d(0, 1)];
    const left = [d(-0.55, 1), d(-1, 0.6), d(-1, 0), d(-1, -0.6), d(-0.4, -1.2), d(0, -2.2)];
    const drop = `${curve(d(0, -2.2), ...right, ...left)}Z`;
    l.add(fill(drop, l.linear([[0, J.light], [1, J.shade]], [x - q, y - q], [x + q, y + q])));
    l.add(`<circle cx="${n(x - q * 0.35)}" cy="${n(y - q * 0.2)}" r="${n(q * 0.32)}" fill="${J.high}" fill-opacity="0.9"/>`);
    pts.push([x - q, y - q * 2.2], [x + q, y + q]);
  }
  return boxOf(pts, 1);
}

/** The heart filled again: a warm bloom, a few soft rays of light fading out, and sparkles; no edge, so it reads on any ground. */
function shineLayer(l: Layer, detail: Detail): HeartArtBox {
  const reach = 57;
  l.add(circle(MID, reach, l.radial([[0, S.warm, 0.85], [0.35, J.high, 0.5], [0.72, J.glow, 0.12], [1, J.glow, 0]], MID, reach)));
  if (detail > 0) {
    const rays: string[] = [];
    for (let i = 0; i < 8; i++) {
      const deg = i * 45 + 22.5;
      const root = (d: number): Pt => [MID[0] + Math.cos(rad(deg + d)) * 28, MID[1] + Math.sin(rad(deg + d)) * 28];
      const tip: Pt = [MID[0] + Math.cos(rad(deg)) * (i % 2 === 0 ? 55 : 46), MID[1] + Math.sin(rad(deg)) * (i % 2 === 0 ? 55 : 46)];
      rays.push(poly([root(-5), tip, root(5)]));
    }
    l.add(fill(rays.join(''), l.radial([[0, S.white, 0.95], [0.55, S.warm, 0.55], [1, S.warm, 0]], MID, 56)));
  }
  const stars: readonly (readonly [Pt, number])[] = [
    [[22, 24], 6],
    [[100, 30], 4.6],
    [[98, 96], 5.4],
    [[18, 90], 3.8],
  ];
  const shown = detail === 0 ? stars.slice(0, 2) : stars;
  if (detail === 2) for (const [[x, y], r] of shown) l.add(`<circle cx="${x}" cy="${y}" r="${n(r * 0.7)}" fill="${S.warm}" fill-opacity="0.5"/>`);
  l.add(fill(shown.map(([c, r]) => sparkle(c, r * (detail === 0 ? 1.3 : 1))).join(''), S.white));
  return { x: MID[0] - reach, y: MID[1] - reach, w: reach * 2, h: reach * 2 };
}

const heartDetail = (size: number): Detail => (size < LESSON_HEART_TINY ? 0 : size < LESSON_HEART_SMALL ? 1 : 2);

/** The lesson heart as layers a renderer stacks and moves; `size` is its display width. */
export function lessonHeartDrawing(opts: LessonHeartOptions = {}): LessonHeartDrawing {
  const size = checkedSize(opts.size, 28);
  const detail = heartDetail(size);
  const prefix = prefixFor(opts.idPrefix, 'lessonheart', detail);
  const draw: Record<LessonHeartPart, (l: Layer) => HeartArtBox> = {
    socket: (l) => socketLayer(l, detail),
    heart: (l) => heartLayer(l, detail),
    left: (l) => halfLayer(l, detail, HALF_LEFT),
    right: (l) => halfLayer(l, detail, HALF_RIGHT),
    shards: (l) => shardsLayer(l, detail),
    shine: (l) => shineLayer(l, detail),
  };
  const layers = Object.fromEntries(LESSON_HEART_PARTS.map((id) => [id, layer(id, prefix, draw[id])])) as Record<LessonHeartPart, HeartArtLayer<LessonHeartPart>>;
  const pivots: Record<LessonHeartPart, Pt> = { socket: MID, heart: MID, left: [58, 103], right: [62, 103], shards: MID, shine: MID };
  return { view: HEART_ART_VIEW, pivots, layers };
}

/** One lesson heart in one picture: the empty socket, or the socket with its full heart in it. */
export function lessonHeartSvg(opts: LessonHeartSvgOptions): string {
  const { state } = opts;
  if (state !== 'full' && state !== 'empty') throw new RangeError(`art: no lesson heart in state ${String(state)}`);
  const drawing = lessonHeartDrawing(opts);
  const size = checkedSize(opts.size, 28);
  const shown: readonly LessonHeartPart[] = state === 'full' ? ['socket', 'heart'] : ['socket'];
  const t = `${prefixFor(opts.idPrefix, 'lessonheart', heartDetail(size))}t`;
  return picture(size, t, opts.title ?? (state === 'full' ? 'Heart' : 'Empty heart'), shown.map((id) => drawing.layers[id]));
}

// ─────────────────────────────────────────────────────────────── the potion

/** The flask: its glass outside and inside, upright, and how it stands on the canvas. */
interface Flask {
  outer: Outline;
  inner: Outline;
  /** From the upright drawing to the canvas: the flask leans a little, its neck to the right. */
  at: (q: Pt) => Pt;
  /** The belly's middle, upright, and how far its glass reaches from there. */
  belly: Pt;
  reach: number;
  /** Upright heights: the surface when full, the lip's top and foot, the cork's top. */
  full: number;
  lipTop: number;
  lipFoot: number;
  corkTop: number;
  /** Half widths: the neck's glass outside, the lip's, the cork's at its seat and at its top. */
  neck: number;
  lip: number;
  cork: number;
  corkTopHalf: number;
  /** The heights the cord is wound round the neck at. */
  wraps: readonly number[];
  /** The inside on the canvas, as points, for measuring how much juice stands in it. */
  inside: readonly Pt[];
}

/** Leans the upright drawing by `deg` about `c` and moves it by `shift`. */
const lean =
  (c: Pt, deg: number, shift: Pt) =>
  ([x, y]: Pt): Pt => {
    const [dx, dy] = [x - c[0], y - c[1]];
    const [cs, sn] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
    return [c[0] + dx * cs - dy * sn + shift[0], c[1] + dx * sn + dy * cs + shift[1]];
  };

/** The round flask's belly: its middle, upright, and its radius. */
const BALL: Pt = [60, 77];
const BALL_R = 33.5;

/** The round flask's right half, `t` in from the glass's outside: a straight neck, a soft shoulder, a round belly. */
function roundRight(t: number, top: number): Outline {
  const c = BALL;
  const r = BALL_R - t;
  const half = 8.5 - t;
  const neckFoot = 39 + t * 0.6;
  const a = -70;
  const join = arcPoint(c, r, r, a);
  const dir: Pt = [-Math.sin(rad(a)), Math.cos(rad(a))];
  return {
    from: [60 + half, top],
    segs: [straight([60 + half, top], [60 + half, neckFoot]), [[60 + half, neckFoot + 3], add(join, -dir[0] * 3, -dir[1] * 3), join], ...arc(c, r, r, a, 90)],
  };
}

/** The glass's wall, in the drawing's units. */
const WALL = 2.6;

function makeFlask(): Flask {
  const lipTop = 23;
  const lipFoot = lipTop + 6;
  const at = lean(BALL, 14, [-5, -1]);
  const outer = mirrored(roundRight(0, lipFoot), 60);
  const inner = mirrored(roundRight(WALL, lipFoot), 60);
  return {
    outer,
    inner,
    at,
    belly: BALL,
    reach: 36,
    full: 53,
    lipTop,
    lipFoot,
    corkTop: lipTop - 15,
    neck: 8.5,
    lip: 11,
    cork: 7.4,
    corkTopHalf: 8.6,
    wraps: [32.4, 35.6, 38.6],
    inside: samples(mapOutline(inner, at)),
  };
}

const FLASK = makeFlask();

/** The area of the part of a shape lying below the height `y` on the canvas. */
function areaBelow(shape: readonly Pt[], y: number): number {
  const kept: Pt[] = [];
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!;
    const b = shape[(i + 1) % shape.length]!;
    const ina = a[1] >= y;
    const inb = b[1] >= y;
    if (ina) kept.push(a);
    if (ina !== inb) kept.push([a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]);
  }
  let twice = 0;
  for (let i = 0; i < kept.length; i++) {
    const a = kept[i]!;
    const b = kept[(i + 1) % kept.length]!;
    twice += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(twice) / 2;
}

/** Where the inside spans across at the height `y` on the canvas: its leftmost and rightmost points there. */
function spanAt(shape: readonly Pt[], y: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < shape.length; i++) {
    const a = shape[i]!;
    const b = shape[(i + 1) % shape.length]!;
    if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) continue;
    const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return [lo, hi];
}

const lowest = (shape: readonly Pt[]): Pt => shape.reduce((low, q) => (q[1] > low[1] ? q : low));

/** The surface's height on the canvas at `level`: it falls by what is drunk, not by height, so a steady sip looks steady. */
function surfaceAt(f: Flask, level: number): number {
  const top = f.at([60, f.full])[1];
  const bottom = lowest(f.inside)[1];
  const want = areaBelow(f.inside, top) * level;
  let [hi, lo] = [top, bottom];
  for (let i = 0; i < 40; i++) {
    const m = (hi + lo) / 2;
    if (areaBelow(f.inside, m) > want) hi = m;
    else lo = m;
  }
  return Math.round(((hi + lo) / 2) * 10) / 10;
}

const outerD = (f: Flask): string => closed(mapOutline(f.outer, f.at));
const innerD = (f: Flask): string => closed(mapOutline(f.inner, f.at));
const flaskBox = (f: Flask, pad: number): HeartArtBox => boxOf(samples(mapOutline(f.outer, f.at)), pad);
/** A world point of the belly: the glow's middle, and where the glass's light is set from. */
const bellyAt = (f: Flask): Pt => f.at(f.belly);

/** The soft red light the juice gives off behind the flask, dimming as it is drunk. */
function glowLayer(l: Layer, f: Flask, detail: Detail, level: number): HeartArtBox {
  const c = bellyAt(f);
  const r = Math.min(54, c[0], c[1], CANVAS - c[0], CANVAS - c[1]);
  const k = (detail === 0 ? 0.8 : 1) * (0.15 + 0.85 * level);
  l.add(circle(c, r, l.radial([[0, J.glow, 0.6 * k], [0.5, J.face, 0.26 * k], [0.78, J.face, 0.07 * k], [1, J.face, 0]], c, r)));
  return boxOf([add(c, -r, -r), add(c, r, r)], 0);
}

/** The glass seen through itself: its body faintly rosy, darker toward its edges, the far wall catching a little light. */
function backLayer(l: Layer, f: Flask, detail: Detail): HeartArtBox {
  const c = bellyAt(f);
  const outer = outerD(f);
  l.add(fill(outer, l.radial([[0, G.light, 0.2], [0.6, G.face, 0.32], [1, G.shade, 0.62]], add(c, -6, -8), f.reach + 6)));
  const far = innerD(f);
  l.within(far, () => {
    // the dark the glass's thickness bends the light into, just inside its edge and deepest away from the light
    const edge = l.linear([[0, G.shade, 0.12], [0.5, G.shade, 0.35], [1, G.deep, 0.5]], add(c, -f.reach, -f.reach), add(c, f.reach, f.reach));
    l.add(`<path d="${far}" fill="none" stroke="${edge}" stroke-width="${detail === 0 ? 9 : 6}"/>`);
    // the far wall's inside, lit low on the right by light coming through the near wall
    const lit = l.linear([[0, G.high, 0], [0.6, G.high, 0], [1, G.high, 0.5]], add(c, -f.reach, -f.reach), add(c, f.reach * 0.7, f.reach));
    if (detail > 0) l.add(stroke(far, lit, 2.4));
  });
  return flaskBox(f, 1);
}

/** The juice: glowing from within, deepening to its edges, a lit surface rocking gently at its level. */
function liquidLayer(l: Layer, f: Flask, detail: Detail, level: number): HeartArtBox {
  const inside = innerD(f);
  const foot = lowest(f.inside);
  if (level === 0) {
    // Drunk: only a film of juice left in the bottom of the glass.
    const film = foot[1] - 2.4;
    const [x0, x1] = spanAt(f.inside, film);
    l.within(inside, () => l.add(fill(underWave(x0 - 2, x1 + 2, film, 0.3), J.face, 0.75)));
    return boxOf([[x0, film - 1], [x1, foot[1]]], 1);
  }
  const s = surfaceAt(f, level);
  const [x0, x1] = spanAt(f.inside, s);
  // The surface runs right across the flask, for the inside widens below it; the inside's clip trims it to the glass.
  const [left, right] = [Math.min(...f.inside.map((q) => q[0])) - 3, Math.max(...f.inside.map((q) => q[0])) + 3];
  const depth = foot[1] - s;
  const amp = Math.min(1.3, depth / 6);
  const body = underWave(left, right, s, amp);
  const c: Pt = [(x0 + x1) / 2, s + depth * 0.68];
  l.within(inside, () => {
    l.within(body, () => {
      l.add(fill(body, l.radial([[0, J.glow], [0.2, J.light], [0.5, J.face], [0.86, J.shade], [1, J.deep]], c, Math.max(depth, (x1 - x0) / 2) * 1.05)));
      // the glass's edge bending the light: a dark band round the juice, deepest at the lower right
      const [from, to] = [add(bellyAt(f), -f.reach, -f.reach), add(bellyAt(f), f.reach, f.reach)];
      l.add(stroke(inside, l.linear([[0, J.deep, 0.2], [0.5, J.deep, 0.45], [1, J.deep, 0.8]], from, to), detail === 0 ? 10 : 9));
      if (detail > 0) {
        // light gathered where it leaves the juice, low on the right
        const glowAt = add(foot, f.reach * 0.38, -Math.min(depth, f.reach) * 0.32);
        const [rx, ry] = [f.reach * 0.42, Math.min(depth, 22) * 0.5];
        l.add(`<ellipse cx="${n(glowAt[0])}" cy="${n(glowAt[1])}" rx="${n(rx)}" ry="${n(ry)}" fill="${l.radial([[0, J.glow, 0.8], [1, J.glow, 0]], glowAt, rx)}"/>`);
      }
      if (detail === 2 && depth > 16) {
        // a slow swirl in the juice
        const y = s + depth * 0.4;
        const [x0, x1] = spanAt(f.inside, y);
        const w = x1 - x0;
        const at = (u: number, dy: number): Pt => [x0 + w * u, y + dy];
        const swirl = curve(at(0.1, 0), at(0.3, -7), at(0.5, 2), at(0.62, 5), at(0.74, 8), at(0.86, 3), at(0.94, -3));
        l.add(stroke(swirl, J.high, 8, 0.1));
        const low = curve(at(0.2, depth * 0.34), at(0.36, depth * 0.47), at(0.56, depth * 0.44), at(0.72, depth * 0.3));
        l.add(stroke(low, J.shade, 8, 0.22));
      }
      // the surface: its top seen a little from above, lighter, and the bright line where it meets the glass
      l.add(stroke(waveLine(left, right, s + 2.2, amp), J.light, detail === 0 ? 4 : 3.4, 0.75));
    });
    l.add(stroke(waveLine(left, right, s, amp), J.high, detail === 0 ? 2 : detail === 1 ? 1.5 : 1.1, 0.9));
  });
  return boxOf([...f.inside.filter((q) => q[1] >= s), [x0, s - amp - 1], [x1, s - amp - 1]], 1);
}

/** The glass over the juice: its lit rim, the gloss toward the light, the lip, and the braided cord round the neck. */
function frontLayer(l: Layer, f: Flask, detail: Detail): HeartArtBox {
  const outer = outerD(f);
  const c = bellyAt(f);
  // the glass's own thickness round the inside, lit where the light comes in and again where it leaves
  const [from, to] = [add(c, -f.reach, -f.reach), add(c, f.reach * 0.8, f.reach)];
  const wall = l.linear([[0, G.high, 0.75], [0.4, G.light, 0.25], [0.7, G.light, 0.12], [1, J.high, 0.5]], from, to);
  l.add(`<path d="${outer}${innerD(f)}" fill="${wall}" fill-rule="evenodd"/>`);
  rimLight(l, outer, detail === 0 ? 3.6 : detail === 1 ? 2.4 : 1.7, 1);
  // The round belly's gloss is where the light falls on a ball, whichever way the flask leans.
  const r = BALL_R;
  const glint = closed({
    from: arcPoint(c, r - 3.2, r - 3.2, 196),
    segs: [...arc(c, r - 3.2, r - 3.2, 196, 252), ...arc(add(c, 4.4, 4.4), r - 6.4, r - 6.4, 252, 196)],
  });
  l.add(fill(glint, l.linear([[0, G.high, 0.35], [0.5, G.high, 0.95], [1, G.high, 0.6]], arcPoint(c, r, r, 196), arcPoint(c, r, r, 252))));
  l.add(fill(roundedQuad(add(c, -11.5, -18.5), 5.4, 4.6, -18), G.high, 0.92));
  if (detail > 0) l.add(`<circle cx="${n(c[0] - 5.5)}" cy="${n(c[1] - 22.5)}" r="1.6" fill="${G.high}" fill-opacity="0.9"/>`);
  // light leaving the glass low on the right
  l.add(stroke(`M${p(arcPoint(c, r - 2.4, r - 2.4, 20))}${cubics(arc(c, r - 2.4, r - 2.4, 20, 78))}`, G.high, detail === 0 ? 2.6 : 1.6, 0.55));
  neckAndLip(l, f, detail);
  cordLayer(l, f, detail);
  return flaskBox(f, 2);
}

/** A soft square of light, the window the light comes through mirrored in the glass. */
function roundedQuad(c: Pt, w: number, h: number, deg: number): string {
  const turn = lean([0, 0], deg, [0, 0]);
  const r = Math.min(w, h) * 0.35;
  const corners: readonly Pt[] = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];
  const pts: string[] = [];
  corners.forEach(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % 4]!;
    const [px, py] = corners[(i + 3) % 4]!;
    const toPrev = lerp([x, y], [px, py], r / Math.hypot(px - x, py - y));
    const toNext = lerp([x, y], [nx, ny], r / Math.hypot(nx - x, ny - y));
    const [a, b, e] = [turn(toPrev), turn([x, y]), turn(toNext)];
    pts.push(`${i === 0 ? 'M' : 'L'}${p(add(a, c[0], c[1]))}Q${p(add(b, c[0], c[1]))} ${p(add(e, c[0], c[1]))}`);
  });
  return `${pts.join('')}Z`;
}

/** The neck's gloss and the glass lip at its top, a short thick ring the cork is pushed into. */
function neckAndLip(l: Layer, f: Flask, detail: Detail): void {
  const at = f.at;
  const shoulder = f.wraps[f.wraps.length - 1]! + 3;
  // a streak of light down the neck's left side, and its right side in shade
  l.add(stroke(line([at([60 - f.neck + 2, f.lipFoot + 1]), at([60 - f.neck + 2, shoulder])]), G.high, detail === 0 ? 2.4 : 1.4, 0.8));
  // The lip's outline: its left side, round its front at the foot, up its right side and back over its top.
  const ring: Outline = {
    from: [60 - f.lip, f.lipTop],
    segs: [
      straight([60 - f.lip, f.lipTop], [60 - f.lip, f.lipFoot - 1.6]),
      ...arc([60, f.lipFoot - 1.6], f.lip, 1.9, 180, 0),
      straight([60 + f.lip, f.lipFoot - 1.6], [60 + f.lip, f.lipTop]),
      ...arc([60, f.lipTop], f.lip, 2.2, 0, -180),
    ],
  };
  const ringD = closed(mapOutline(ring, at));
  l.add(fill(ringD, G.face, 0.4));
  const across: readonly [Pt, Pt] = [at([60 - f.lip, f.lipTop + 3]), at([60 + f.lip, f.lipTop + 3])];
  l.add(fill(ringD, l.linear([[0, G.high, 0.7], [0.22, G.light, 0.2], [0.6, G.shade, 0.3], [0.88, G.deep, 0.5], [1, G.shade, 0.4]], ...across)));
  // the ring's top, the mouth's rim, lit toward the light
  const rim = { from: arcPoint([60, f.lipTop], f.lip, 2.2, 180), segs: arc([60, f.lipTop], f.lip, 2.2, 180, 360) };
  l.add(fill(closed(mapOutline(rim, at)), l.linear([[0, G.high, 0.95], [1, G.face, 0.6]], at([60 - f.lip, f.lipTop]), at([60 + f.lip, f.lipTop]))));
  if (detail > 0) {
    const foot = { from: arcPoint([60, f.lipFoot - 1.6], f.lip - 0.8, 1.6, 160), segs: arc([60, f.lipFoot - 1.6], f.lip - 0.8, 1.6, 160, 20) };
    l.add(stroke(open(mapOutline(foot, at)), G.high, 1, 0.55));
    l.add(stroke(line([at([60 - f.lip + 1.8, f.lipTop + 1.8]), at([60 - f.lip + 1.8, f.lipFoot - 1.2])]), G.high, 1.3, 0.85));
  }
}

/**
 * The cord wound round the neck: two yarns, pomegranate red and undyed cream, braided as a kilim's edge is, with a knot
 * on the right that the tag's string hangs from. Small, the braid is told by wraps of each colour in turn.
 */
function cordLayer(l: Layer, f: Flask, detail: Detail): void {
  const at = f.at;
  const half = f.neck + 0.7;
  const width = detail === 0 ? 3.6 : 3.1;
  f.wraps.forEach((y, i) => {
    const bow = 1.8;
    const a: Pt = [60 - half, y - 0.4];
    const b: Pt = [60 + half, y - 0.4];
    const d = `M${p(at(a))}Q${p(at([60, y + bow]))} ${p(at(b))}`;
    const red = detail === 2 || i % 2 === 0;
    l.add(stroke(d, red ? R.red : R.cream, width));
    const top = `M${p(at([60 - half + 1, y - 1.2]))}Q${p(at([60, y + bow - 1]))} ${p(at([60 + half - 1, y - 1.2]))}`;
    l.add(stroke(top, red ? R.redLight : S.white, width * 0.32, 0.7));
    if (detail === 2) {
      // the cream yarn twisted round the red one, slanted one way on this wrap and the other way on the next, as a braid
      const plies: string[] = [];
      const slant = i % 2 === 0 ? 1 : -1;
      for (let k = 0; k < 7; k++) {
        const t = (k + 0.5) / 7;
        const x = 60 - half + 2 * half * t;
        const yy = y - 0.4 + 4 * (1 - t) * t * (bow + 0.4);
        const q = (dx: number, dy: number): Pt => at([x + dx, yy + dy]);
        plies.push(poly([q(-0.9 * slant - 0.6, -1.45), q(-0.9 * slant + 0.6, -1.45), q(0.9 * slant + 0.6, 1.45), q(0.9 * slant - 0.6, 1.45)]));
      }
      l.add(fill(plies.join(''), R.cream));
      l.add(stroke(`M${p(at([60 - half + 0.6, y + 0.9]))}Q${p(at([60, y + bow + 1.4]))} ${p(at([60 + half - 0.6, y + 0.9]))}`, R.redShade, 0.9, 0.45));
    }
    // the wrap's underside in shade where it turns away round the neck
    l.add(stroke(line([at([60 + half - 0.6, y - 0.6]), at([60 + half + 0.2, y - 0.2])]), R.redShade, width * 0.8, 0.5));
  });
  // the knot, and its two short ends
  const k = knotOf(f);
  if (detail > 0) {
    l.add(stroke(`M${p(k)}q1.2 3.4 0.4 6.4`, R.cream, 1.6));
    l.add(stroke(`M${p(k)}q2.6 2.2 3.4 5.4`, R.red, 1.6));
  }
  l.add(`<circle cx="${n(k[0])}" cy="${n(k[1])}" r="${detail === 0 ? 2.8 : 2.3}" fill="${R.red}"/>`);
  l.add(`<circle cx="${n(k[0] - 0.7)}" cy="${n(k[1] - 0.8)}" r="${detail === 0 ? 1.1 : 0.9}" fill="${R.cream}" fill-opacity="0.9"/>`);
}

/** Where the tag's string is tied: the cord's knot, on the neck's right side. */
const knotOf = (f: Flask): Pt => f.at([60 + f.neck + 1.4, f.wraps[1]!]);

/** The cork: a little tapered, pitted, its top lit, pushed into the lip's mouth. */
function corkLayer(l: Layer, f: Flask, detail: Detail): HeartArtBox {
  const at = f.at;
  const seat = f.lipTop;
  const shape: Outline = {
    from: [60 + f.cork, seat],
    segs: [
      ...arc([60, seat], f.cork, 1.6, 0, 180),
      straight([60 - f.cork, seat], [60 - f.corkTopHalf, f.corkTop]),
      ...arc([60, f.corkTop], f.corkTopHalf, 2.4, 180, 0),
    ],
  };
  const side = closed(mapOutline(shape, at));
  const mid = (seat + f.corkTop) / 2;
  const across: readonly [Pt, Pt] = [at([60 - f.corkTopHalf, mid]), at([60 + f.corkTopHalf, mid])];
  l.add(fill(side, l.linear([[0, K.face], [0.22, K.light], [0.55, K.face], [0.85, K.shade], [1, K.deep]], ...across)));
  // the lip's shade on the cork where it goes in
  l.add(fill(side, l.linear([[0, K.deep, 0.5], [0.25, K.deep, 0], [1, K.deep, 0]], at([60, seat + 1.6]), at([60, seat - 5]))));
  const top = closed(mapOutline(ellipse([60, f.corkTop], f.corkTopHalf, 2.4), at));
  l.add(fill(top, l.linear([[0, K.light], [1, K.face]], at([60 - f.corkTopHalf, f.corkTop - 2]), at([60 + f.corkTopHalf, f.corkTop + 2]))));
  if (detail > 0) {
    // pits in the cork, and the top's cut edge catching the light
    const pits: readonly (readonly [number, number, number])[] = [
      [-4.6, 4.5, 0.9],
      [2.2, 7.5, 1.1],
      [-1.4, 11, 0.8],
      [4.4, 3, 0.7],
      [-5.2, 9.5, 0.6],
    ];
    for (const [dx, dy, r] of detail === 2 ? pits : pits.slice(0, 2)) {
      const q = at([60 + dx, f.corkTop + dy]);
      l.add(`<ellipse cx="${n(q[0])}" cy="${n(q[1])}" rx="${n(r)}" ry="${n(r * 0.8)}" fill="${K.deep}" fill-opacity="0.45"/>`);
    }
    const q = at([60 - 2.5, f.corkTop - 0.2]);
    l.add(`<ellipse cx="${n(q[0])}" cy="${n(q[1])}" rx="1.3" ry="0.7" fill="${K.shade}" fill-opacity="0.6"/>`);
    const edge = { from: arcPoint([60, f.corkTop], f.corkTopHalf - 0.4, 2, 170), segs: arc([60, f.corkTop], f.corkTopHalf - 0.4, 2, 170, 30) };
    l.add(stroke(open(mapOutline(edge, at)), K.light, 0.9, 0.9));
  }
  return boxOf(samples(mapOutline(shape, at)), 1);
}

/** The paper tag on its string, hanging from the knot, with a small heart or a pomegranate painted on it. */
function tagLayer(l: Layer, f: Flask, detail: Detail): HeartArtBox {
  const knot = knotOf(f);
  const s = detail === 0 ? 1.3 : 1;
  const hole = add(knot, 6.5 * s, 12.5 * s);
  const turn = lean([0, 0], -12, [0, 0]);
  const tg = (x: number, y: number): Pt => add(turn([x * s, y * s]), hole[0], hole[1]);
  // the string: down from the knot in a slack curve to the tag's hole
  l.add(stroke(`M${p(knot)}Q${p(add(lerp(knot, hole, 0.5), -2.6, 1.6))} ${p(hole)}`, R.creamShade, detail === 0 ? 1.5 : 1));
  const [w, h] = [7.2, 18.5];
  const paper = poly([tg(-3, -2.2), tg(3, -2.2), tg(w, 1.6), tg(w, h), tg(-w, h), tg(-w, 1.6)]);
  l.add(fill(paper, l.linear([[0, P.light], [0.5, P.face], [1, P.shade]], tg(-w, 0), tg(w, h))));
  // the paper's edge turned from the light, and the hole
  if (detail > 0) {
    l.add(fill(poly([tg(w - 1.4, 2.4), tg(w, 1.6), tg(w, h), tg(-w, h), tg(-w + 0.6, h - 1.2), tg(w - 1.4, h - 1.2)]), P.shade, 0.6));
    l.add(`<circle cx="${n(hole[0])}" cy="${n(hole[1])}" r="${n(1.1 * s)}" fill="${P.deep}" fill-opacity="0.7"/>`);
  }
  const mark = tg(0, 10);
  const k = (detail === 0 ? 0.11 : 0.085) * (s === 1 ? 1 : 0.95);
  const glyph = mapOutline(HEART, ([x, y]) => add(turn([(x - MID[0]) * k * s, (y - MID[1]) * k * s]), mark[0], mark[1]));
  l.add(fill(closed(glyph), J.face));
  if (detail > 0) l.add(`<circle cx="${n(mark[0] - 1.6)}" cy="${n(mark[1] - 1.3)}" r="0.8" fill="${J.high}" fill-opacity="0.8"/>`);
  return boxOf([knot, tg(-w, -2.2), tg(w, -2.2), tg(w, h), tg(-w, h)], 1.5);
}

/** Bubbles and a few small hearts rising through the juice, always under its surface. */
function bubblesLayer(l: Layer, f: Flask, detail: Detail, level: number): HeartArtBox {
  const foot = lowest(f.inside);
  const s = level === 0 ? foot[1] - 4 : surfaceAt(f, level);
  const depth = Math.max(4, foot[1] - s);
  const all: readonly (readonly [number, number, number, boolean])[] = [
    [-0.3, 0.3, 2.2, false],
    [0.12, 0.5, 2.2, true],
    [0.42, 0.24, 1.4, false],
    [-0.12, 0.74, 1.2, false],
    [0.3, 0.66, 1.7, false],
    [-0.46, 0.56, 2.1, false],
    [0.06, 0.88, 1, false],
  ];
  const shown = detail === 0 ? all.filter(([, , r]) => r >= 2.1) : detail === 1 ? all.filter(([, , r]) => r >= 1.4) : all;
  const pts: Pt[] = [foot];
  for (const [u, v, r0] of shown) {
    const y = foot[1] - 3 - (depth - 5) * v;
    const [x0, x1] = spanAt(f.inside, y);
    const r = r0 * (detail === 0 ? 1.4 : 1) * Math.min(1, depth / 14 + 0.4);
    const x = (x0 + x1) / 2 + ((x1 - x0) / 2 - r - 3) * u;
    if (!Number.isFinite(x)) continue;
    const glyph = shown.find((b) => b[0] === u)?.[3] ?? false;
    if (glyph) {
      const k = r / 26;
      l.add(fill(closed(mapOutline(HEART, ([hx, hy]) => [x + (hx - MID[0]) * k, y + (hy - MID[1]) * k])), J.high, 0.55));
    } else {
      l.add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${J.high}" fill-opacity="0.28"/>`);
      if (detail > 0) l.add(`<circle cx="${n(x - r * 0.35)}" cy="${n(y - r * 0.35)}" r="${n(r * 0.35)}" fill="${S.white}" fill-opacity="0.85"/>`);
    }
    pts.push([x - r * 2, y - r * 2], [x + r * 2, y + r * 2]);
  }
  return boxOf(pts, 1);
}

const potionDetail = (size: number): Detail => (size < POTION_TINY ? 0 : size < POTION_SMALL ? 1 : 2);

/** The potion as layers a renderer stacks and moves; `size` is its display width and `level` how full it is. */
export function potionDrawing(opts: PotionOptions = {}): PotionDrawing {
  const size = checkedSize(opts.size, 64);
  const level = checkedLevel(opts.level);
  const detail = potionDetail(size);
  const f = FLASK;
  const prefix = prefixFor(opts.idPrefix, 'potion', detail, n3(level));
  const draw: Record<PotionPart, (l: Layer) => HeartArtBox> = {
    glow: (l) => glowLayer(l, f, detail, level),
    back: (l) => backLayer(l, f, detail),
    liquid: (l) => liquidLayer(l, f, detail, level),
    front: (l) => frontLayer(l, f, detail),
    cork: (l) => corkLayer(l, f, detail),
    tag: (l) => tagLayer(l, f, detail),
    bubbles: (l) => bubblesLayer(l, f, detail, level),
  };
  const layers = Object.fromEntries(POTION_PARTS.map((id) => [id, layer(id, prefix, draw[id])])) as Record<PotionPart, HeartArtLayer<PotionPart>>;
  const foot = add(lowest(samples(mapOutline(f.outer, f.at))), 0, -1);
  const bottom = add(lowest(f.inside), 0, -0.5);
  const pivots: Record<PotionPart, Pt> = {
    glow: bellyAt(f),
    back: foot,
    liquid: bottom,
    front: foot,
    cork: f.at([60, f.lipTop]),
    tag: knotOf(f),
    bubbles: bottom,
  };
  return { level, view: HEART_ART_VIEW, pivots, layers };
}

/** A potion in one picture, every layer in its place. */
export function potionSvg(opts: PotionSvgOptions = {}): string {
  const drawing = potionDrawing(opts);
  const size = checkedSize(opts.size, 64);
  const t = `${prefixFor(opts.idPrefix, 'potion', potionDetail(size), n3(drawing.level))}t`;
  return picture(size, t, opts.title ?? 'Potion', POTION_PARTS.map((id) => drawing.layers[id]));
}

// ─────────────────────────────────────────────────────────────── shared

function checkedSize(size: number | undefined, fallback: number): number {
  const s = size ?? fallback;
  if (!Number.isFinite(s) || s <= 0) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  return s;
}

function checkedLevel(level: number | undefined): number {
  const v = level ?? 1;
  if (!Number.isFinite(v) || v < 0 || v > 1) throw new RangeError(`art: level must be 0–1, got ${String(level)}`);
  return v;
}

/** One layer, drawn with its own ids, each named for its part so a page's ids say what they belong to. */
function layer<P extends string>(id: P, prefix: string, draw: (l: Layer) => HeartArtBox): HeartArtLayer<P> {
  const l = new Layer(`${prefix}${id}`);
  const box = draw(l);
  return { id, box, markup: l.markup() };
}

/** A layer as a standalone picture with its box as viewBox, for renderers that stack layers themselves. */
export function heartArtLayerSvg(l: HeartArtLayer): string {
  const { x, y, w, h } = l.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">${l.markup}</svg>`;
}

/** Layers on the 120 × 120 canvas in one picture, each in a group named by `data-part` so a page can move the groups. */
function picture(size: number, titleId: string, title: string, layers: readonly HeartArtLayer[]): string {
  const groups = layers.map((l) => `<g data-part="${l.id}">${l.markup}</g>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}" role="img" aria-labelledby="${titleId}">` +
    `<title id="${titleId}">${escapeXml(title)}</title>${groups}</svg>`
  );
}
