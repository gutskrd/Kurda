/**
 * The wrapped gift, drawn alike by both apps: a box in three-quarter view with an overhanging lid, tied across the top
 * under a bow (two loops, a knot and two tails), and a soft contact shadow. Each tier is wrapped by hand its own way,
 * richer as it rises: a corrugated card box under paper tape and a shipping label, tied in thin jute with a kraft
 * luggage tag; a kraft paper parcel folded at its ends, tied in twisted jute under a loose bow and sealed in red wax; a
 * travelled parcel in orange kraft with envelope folds and postage stamps, tied in cotton rope; and a white box in red
 * satin under a full bow. A season's gift bears the Newroz flame on its tag, or as a stamp on the travelled parcel; the
 * white box stays plain. It is built as layers with stable ids, back to front,
 * because the renderers move them (gift-box-motion.ts); `giftBoxSvg` is the whole picture for a still. It is painted,
 * not inked: no dark outlines, each plane lit softly from the upper left, and the card, paper and cord given their grain.
 */
import type { GiftTier } from '../gifts.js';
import { HUES } from '../hues.js';
import { GOLD } from './palette.js';
import { CANVAS, escapeXml, linearAt, n, n2, prefixFor, radialAt, seeded, type Pt, type Stop } from './svg.js';

/** The layers, back to front. */
export const GIFT_BOX_PARTS = [
  'shadow',
  'splash',
  'body',
  'ribbon',
  'lidShade',
  'inside',
  'light',
  'lid',
  'tag',
  'tailLeft',
  'tailRight',
  'loopLeft',
  'loopRight',
  'knot',
  'glint',
  'sparks',
] as const;
export type GiftBoxPart = (typeof GIFT_BOX_PARTS)[number];

/** The parts that ride on the lid, so a renderer lifts them off together. */
export const GIFT_BOX_LID_PARTS: readonly GiftBoxPart[] = ['lid', 'tag', 'tailLeft', 'tailRight', 'loopLeft', 'loopRight', 'knot'];

/** A box in the drawing's units. */
export interface GiftBoxBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One layer: its markup (defs and shapes, no `<svg>`) and the box round everything it draws. */
export interface GiftBoxLayer {
  id: GiftBoxPart;
  box: GiftBoxBox;
  markup: string;
}

export interface GiftBoxDrawing {
  tier: GiftTier;
  /** The canvas every layer is drawn in. */
  view: GiftBoxBox;
  /** Where each part turns and scales: the box's foot, the lid's middle, the knot, the tag's hole, the box's mouth. */
  pivots: Readonly<Record<GiftBoxPart, Pt>>;
  layers: Readonly<Record<GiftBoxPart, GiftBoxLayer>>;
}

export interface GiftBoxOptions {
  /** Display width in pixels; below `GIFT_BOX_SMALL` the fine detail goes, below `GIFT_BOX_TINY` most of the rest. */
  size?: number;
  idPrefix?: string;
  /** A season's gift: the Newroz flame on its tag or stamped on the parcel; the white box stays plain. A legendary gift is one unless told otherwise. */
  limited?: boolean;
}

export interface GiftBoxSvgOptions extends GiftBoxOptions {
  tier: GiftTier;
  /** Every layer, for a page that shows and moves them itself; otherwise only what the shut box shows. */
  allLayers?: boolean;
  /** The accessible label. */
  title?: string;
}

export const GIFT_BOX_VIEW: GiftBoxBox = { x: 0, y: 0, w: CANVAS, h: CANVAS };
/** Below this width in pixels the grain, the twist and the stamps' pictures go; below `GIFT_BOX_TINY` the box keeps only its big shapes. */
export const GIFT_BOX_SMALL = 72;
export const GIFT_BOX_TINY = 44;

// ─────────────────────────────────────────────────────────────── the view

/** The box seen from a little above and turned a third of the way, so its front, its right side and its top all show. */
const YAW = (31 * Math.PI) / 180;
const PITCH = (23 * Math.PI) / 180;
const CY = Math.cos(YAW);
const SY = Math.sin(YAW);
const CP = Math.cos(PITCH);
const SP = Math.sin(PITCH);

/** The box's width, depth and height, the lid's height and how far it overhangs, in the drawing's units. */
const W = 60;
const D = 60;
const H = 54;
const LID = 14;
const OVER = 3;
/** Where the middle of the box's footprint lands on the canvas. */
const GROUND: Pt = [60, 86];

/** A point of the box (x across, y up, z toward us from its middle) on the canvas. */
function at(x: number, y: number, z: number): Pt {
  const across = x * CY - z * SY;
  const toward = x * SY + z * CY;
  return [GROUND[0] + across, GROUND[1] - y * CP + toward * SP];
}

/** The planes, each as a map from its own (u across, v up) to the canvas; u starts at its left edge as we see it. */
type Plane = (u: number, v: number) => Pt;
const front = (z: number, x0: number): Plane => (u, v) => at(x0 + u, v, z);
const side = (x: number, z0: number): Plane => (u, v) => at(x, v, z0 - u);
/** The top at height y: u along the front edge, v from the front edge back. */
const top = (y: number, x0: number, z0: number): Plane => (u, v) => at(x0 + u, y, z0 - v);

const BODY_TOP = H - 1;
const SEAM = H - LID;
const BODY_FRONT = front(D / 2, -W / 2);
const BODY_SIDE = side(W / 2, D / 2);
const LW = W + OVER * 2;
const LD = D + OVER * 2;
const LID_FRONT = front(LD / 2, -LW / 2);
const LID_SIDE = side(LW / 2, LD / 2);
const LID_TOP = top(H, -LW / 2, LD / 2);

const p = ([x, y]: Pt): string => `${n(x)} ${n(y)}`;
const poly = (pts: readonly Pt[]): string => `M${pts.map(p).join('L')}Z`;
const line = (pts: readonly Pt[]): string => `M${pts.map(p).join('L')}`;
/** A rectangle of a plane, from (u0, v0) to (u1, v1). */
const rect = (plane: Plane, u0: number, v0: number, u1: number, v1: number): string => poly([plane(u0, v0), plane(u1, v0), plane(u1, v1), plane(u0, v1)]);

/** A frame on a plane centred at (cu, cv) and turned `deg` within it: x along the plane, y up its wall or back across the top. */
function frameOn(plane: Plane, cu: number, cv: number, deg = 0): Plane {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return (x, y) => plane(cu + x * c - y * s, cv + x * s + y * c);
}

/** A frame on the canvas itself, for what hangs facing us: centred at `o`, turned `deg` clockwise, y down. */
function frameAt(o: Pt, deg = 0): Plane {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return (x, y) => [o[0] + x * c - y * s, o[1] + x * s + y * c];
}

/** How far the knot stands above the lid's top where the ties cross. */
const KNOT_LIFT = 3;

// ─────────────────────────────────────────────────────────────── colours

/** A paper or a tie in its planes: the lit top, the face toward us, the side turned away, and its darkest tone. */
export interface GiftBoxTone {
  light: string;
  face: string;
  shade: string;
  deep: string;
}

/**
 * Every colour the box is drawn in, each with the steps a flat plane needs. The satin and the stamp's teal are Hevalo's
 * own hues (hues.ts) and the gold is the badges' sun gold (palette.ts); the card, papers, cords, wax and leather are
 * the warm, quiet tones of things wrapped by hand.
 */
export const GIFT_BOX_COLOURS = {
  card: { light: '#d0a274', face: '#b6875b', shade: '#90653f', deep: '#573a21' },
  tape: { light: '#fbf4e4', face: '#ecdfc4', shade: '#cdbc98', deep: '#988663' },
  twine: { light: '#f3dfb0', face: '#d8b274', shade: '#a98345', deep: '#634824' },
  kraft: { light: '#e7b47c', face: '#cd9357', shade: '#a46e3a', deep: '#66421f' },
  wax: { light: '#dd6a52', face: '#b3322a', shade: '#86201b', deep: '#4b0f0c' },
  parcel: { light: '#ffcb7d', face: '#f4a144', shade: '#d07a29', deep: '#7e410f' },
  rope: { light: '#fffbf2', face: '#f3e5c8', shade: '#d3bd96', deep: '#8c7552' },
  leather: { light: '#bb8352', face: '#935c36', shade: '#6b3f24', deep: '#3a1f10' },
  teal: { light: '#38c7c0', face: HUES.light.teal.base, shade: '#067a7c', deep: HUES.light.teal.deep },
  sky: { light: '#a6d5f6', face: '#62abe2', shade: '#2f76b6', deep: '#163f6b' },
  white: { light: '#ffffff', face: '#f2f1f4', shade: '#d5d7df', deep: '#999dab' },
  satin: { light: '#f4707a', face: HUES.light.red.base, shade: '#a61f2b', deep: HUES.light.red.deep },
  cream: { light: '#fffdf6', face: '#f6eddb', shade: '#ddccab', deep: '#9a8766' },
  gold: { light: GOLD.light, face: GOLD.mid, shade: GOLD.dark, deep: GOLD.deep },
  pomegranate: { light: '#e8566a', face: '#c8243f', shade: '#8f1630', deep: '#5a0c1e' },
  flame: { light: '#ffe36b', face: '#ff8a1f', shade: '#e0441f', deep: '#8a2108' },
  light: { light: '#ffffff', face: '#fff6cc', shade: '#ffd75a', deep: '#ffc43a' },
} as const satisfies Record<string, GiftBoxTone>;
const C = GIFT_BOX_COLOURS;

/** A tone a step into shade, for the walls turned from the light. */
const dim = (t: GiftBoxTone): GiftBoxTone => ({ light: t.face, face: t.shade, shade: t.deep, deep: t.deep });

/** How it is tied: thin jute twine, thicker twisted jute, a cotton rope, or a satin ribbon. */
type Tie = 'twine' | 'jute' | 'rope' | 'satin';
/** What hangs from the tie: a kraft luggage tag, or a wax seal on a twine end, each in its own tone. */
interface Tag {
  kind: 'kraft' | 'seal';
  tone: GiftBoxTone;
}

interface Wrap {
  paper: GiftBoxTone;
  /**
   * What the paper shows: corrugated card under a strip of tape and a shipping label, kraft folded at its ends, a
   * travelled parcel's envelope folds and stamps, or a plain box.
   */
  pattern: 'corrugated' | 'folded' | 'travelled' | 'plain';
  ribbon: GiftBoxTone;
  tie: Tie;
  /** The two plainer boxes carry a tag; the richer two go without, so their bows stand clear. */
  tag?: Tag;
}

/** Each tier's wrapping, richer as it rises. */
export const GIFT_BOX_WRAPS: Readonly<Record<GiftTier, Wrap>> = {
  common: { paper: C.card, pattern: 'corrugated', ribbon: C.twine, tie: 'twine', tag: { kind: 'kraft', tone: C.kraft } },
  rare: { paper: C.kraft, pattern: 'folded', ribbon: C.twine, tie: 'jute', tag: { kind: 'seal', tone: C.wax } },
  legendary: { paper: C.parcel, pattern: 'travelled', ribbon: C.rope, tie: 'rope' },
  grand: { paper: C.white, pattern: 'plain', ribbon: C.satin, tie: 'satin' },
};

// ─────────────────────────────────────────────────────────────── a layer

/** How much is drawn: 0 the tiny box, 1 the small one, 2 the whole. */
type Detail = 0 | 1 | 2;
const detailOf = (size: number): Detail => (size < GIFT_BOX_TINY ? 0 : size < GIFT_BOX_SMALL ? 1 : 2);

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
  /** A fill running from `a` to `b` on the canvas. */
  linear(stops: readonly Stop[], a: Pt, b: Pt): string {
    const id = this.id('g');
    this.def(linearAt(id, stops, a[0], a[1], b[0], b[1]));
    return `url(#${id})`;
  }
  markup(): string {
    return (this.defs.length > 0 ? `<defs>${this.defs.join('')}</defs>` : '') + this.body.join('');
  }
}

interface Brush {
  wrap: Wrap;
  detail: Detail;
  /** A cord's width: thicker as the box gets smaller, so it stays a line. */
  cord: number;
}

const fill = (d: string, colour: string, more = ''): string => `<path d="${d}" fill="${colour}"${more}/>`;
const stroke = (d: string, colour: string, width: number, more = ''): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const op = (o: number): string => ` fill-opacity="${n2(o)}"`;
const sop = (o: number): string => ` stroke-opacity="${n2(o)}"`;

/** A four-pointed star, `r` from its middle to a point. */
function sparkle([x, y]: Pt, r: number): string {
  const w = r * 0.26;
  return `M${n(x)} ${n(y - r)}Q${n(x + w)} ${n(y - w)} ${n(x + r)} ${n(y)}Q${n(x + w)} ${n(y + w)} ${n(x)} ${n(y + r)}Q${n(x - w)} ${n(y + w)} ${n(x - r)} ${n(y)}Q${n(x - w)} ${n(y - w)} ${n(x)} ${n(y - r)}Z`;
}

/** A point `r` from (cx, cy), `deg` degrees clockwise from straight up. */
const spoke = ([cx, cy]: Pt, r: number, deg: number): Pt => [cx + r * Math.sin((deg * Math.PI) / 180), cy - r * Math.cos((deg * Math.PI) / 180)];

const add = ([x, y]: Pt, dx: number, dy: number): Pt => [x + dx, y + dy];
const mid = (a: Pt, b: Pt, t = 0.5): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** A closed shape round a frame's middle: `count` points at radius `r`, each pushed out or in by `wobble(i)`. */
const roundIn = (f: Plane, r: number, count: number, wobble: (i: number) => number = () => 0): Pt[] =>
  Array.from({ length: count }, (_, i) => f(Math.cos((i / count) * Math.PI * 2) * (r + wobble(i)), Math.sin((i / count) * Math.PI * 2) * (r + wobble(i))));

/** A closed shape drawn smoothly round `pts`: a curve from midpoint to midpoint, bent at each point. */
function smooth(pts: readonly Pt[]): string {
  const m = (i: number): Pt => mid(pts[i % pts.length]!, pts[(i + 1) % pts.length]!);
  let d = `M${p(m(pts.length - 1))}`;
  for (let i = 0; i < pts.length; i++) d += `Q${p(pts[i]!)} ${p(m(i))}`;
  return `${d}Z`;
}

/** A path in a frame's own units: each command's letter, then its points, mapped onto the canvas. */
function pathIn(f: Plane, steps: readonly (string | readonly [number, number])[]): string {
  let d = '';
  let afterPoint = false;
  for (const s of steps) {
    d += typeof s === 'string' ? s : `${afterPoint ? ' ' : ''}${p(f(s[0], s[1]))}`;
    afterPoint = typeof s !== 'string';
  }
  return d;
}

/** Light laid over a plane: bright toward the upper left, where the light comes from, falling to shade at its far end. */
function lightOver(l: Layer, d: string, tone: GiftBoxTone, from: Pt, to: Pt, lit: number, dark: number): void {
  l.add(fill(d, l.linear([[0, tone.light, lit], [0.55, tone.light, 0], [1, tone.deep, dark]], from, to)));
}

/**
 * Satin's sheen on a strip of ribbon from `a` to `b` across it: a bright band a third of the way over, and its far
 * edge turned into shade.
 */
function sheen(l: Layer, d: string, tone: GiftBoxTone, a: Pt, b: Pt): void {
  l.add(fill(d, l.linear([[0, tone.light, 0.1], [0.3, tone.light, 0.75], [0.55, tone.light, 0], [1, tone.deep, 0.3]], a, b)));
}

// ─────────────────────────────────────────────────────────────── curves and cords

/** A chain of cubic curves: a start point, then a control, a control and an end for each curve. */
type Chain = readonly Pt[];

function bezierAt(a: Pt, c1: Pt, c2: Pt, d: Pt, t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * d[1],
  ];
}

/** Points along a chain about `step` apart, for what must follow it closely: a cord's light, its twist, a band's edges. */
function sample(chain: Chain, step = 1): Pt[] {
  const out: Pt[] = [chain[0]!];
  for (let i = 1; i + 2 < chain.length; i += 3) {
    const [a, c1, c2, d] = [chain[i - 1]!, chain[i]!, chain[i + 1]!, chain[i + 2]!];
    const len = Math.hypot(c1[0] - a[0], c1[1] - a[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(d[0] - c2[0], d[1] - c2[1]);
    const k = Math.max(2, Math.ceil(len / step));
    for (let j = 1; j <= k; j++) out.push(bezierAt(a, c1, c2, d, j / k));
  }
  return out;
}

/** Points along a straight-sided run no more than `step` apart. */
function dense(pts: readonly Pt[], step = 1.2): Pt[] {
  const out: Pt[] = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const c = pts[i]!;
    const k = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / step));
    for (let j = 1; j <= k; j++) out.push(mid(a, c, j / k));
  }
  return out;
}

/** A chain placed about the knot `k`, its offsets scaled by `s`. */
const placed = (k: Pt, s: number, chain: Chain): Chain => chain.map(([dx, dy]) => [k[0] + dx * s, k[1] + dy * s] as Pt);

/** Where the light comes from on the canvas: the upper left. */
const LIGHT: Pt = [-0.6, -0.8];

/** The unit direction of a run of points at each one. */
function directions(pts: readonly Pt[]): Pt[] {
  return pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)]!;
    const c = pts[Math.min(pts.length - 1, i + 1)]!;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  });
}

/**
 * A cord laid along `pts`: its shade on what it lies on, its round body lit on the side toward the light, and the twist
 * of its strands as marks slanting across it. Small, only the body is drawn, since the rest would blur into it.
 */
function cordAlong(l: Layer, b: Brush, pts: readonly Pt[], tone: GiftBoxTone, ground?: GiftBoxTone, width = b.cord): void {
  const w = width;
  if (b.detail === 0) {
    l.add(stroke(line(pts), tone.face, w));
    return;
  }
  const dir = directions(pts);
  // the light falls on the side of the cord toward it, as far over as the cord lies across the light
  const lit = (k: number): Pt[] =>
    pts.map((q, i) => {
      const [tx, ty] = dir[i]!;
      const toward = -ty * LIGHT[0] + tx * LIGHT[1];
      return [q[0] - ty * toward * k, q[1] + tx * toward * k];
    });
  if (ground) l.add(stroke(line(pts.map((q) => add(q, 0.45, 0.75))), ground.deep, w * 1.15, sop(0.3)));
  l.add(stroke(line(pts), tone.shade, w));
  l.add(stroke(line(lit(w * 0.13)), tone.face, w * 0.7));
  l.add(stroke(line(lit(w * 0.27)), tone.light, w * 0.26, sop(0.8)));
  if (b.detail < 2) return;
  // the strands' twist: a dark mark slanting across the cord every strand's width along it
  const marks: string[] = [];
  const step = Math.max(1.1, w * 0.95);
  let run = step / 2;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const c = pts[i]!;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    while (run <= len) {
      const q = mid(a, c, len === 0 ? 0 : run / len);
      const [tx, ty] = dir[i]!;
      const r = w * 0.42;
      const slant = w * 0.32;
      marks.push(`M${p([q[0] - ty * r - tx * slant, q[1] + tx * r - ty * slant])}L${p([q[0] + ty * r + tx * slant, q[1] - tx * r + ty * slant])}`);
      run += step;
    }
    run -= len;
  }
  if (marks.length) l.add(stroke(marks.join(''), tone.deep, Math.max(0.3, w * 0.16), sop(0.5)));
}

/** A cord's cut end: a few fibres splayed out past it. */
function frayed(l: Layer, b: Brush, pts: readonly Pt[], tone: GiftBoxTone, width = b.cord): void {
  if (b.detail === 0) return;
  const e = pts[pts.length - 1]!;
  const q = pts[Math.max(0, pts.length - 3)]!;
  const len = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1;
  const [tx, ty] = [(e[0] - q[0]) / len, (e[1] - q[1]) / len];
  const fibres = [-0.5, 0, 0.45].map((turn, i) => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const r = width * (1.3 + (i % 2) * 0.5);
    return `M${p(e)}l${n((tx * c - ty * s) * r)} ${n((tx * s + ty * c) * r)}`;
  });
  l.add(stroke(fibres.join(''), tone.face, width * 0.34));
}

// ─────────────────────────────────────────────────────────────── a satin band

/** A stretch of a band all on one side: its two edges, front to back along it, and the side of the ribbon we see. */
interface Run {
  front: boolean;
  a: Pt[];
  b: Pt[];
  centre: Pt[];
}

/**
 * A ribbon swept along `centre`: at each point it spans `across(t)` as seen, so where the ribbon turns over the two
 * edges cross and the other side shows. Split into runs by the side that faces us.
 */
function sweep(centre: readonly Pt[], across: (t: number) => Pt): Run[] {
  const runs: Run[] = [];
  const last = centre.length - 1;
  const dir = directions(centre);
  let run: Run | undefined;
  for (let i = 0; i <= last; i++) {
    const v = across(i / last);
    const c = centre[i]!;
    const [tx, ty] = dir[i]!;
    const facing = tx * v[1] - ty * v[0] >= 0;
    const ea: Pt = [c[0] - v[0] / 2, c[1] - v[1] / 2];
    const eb: Pt = [c[0] + v[0] / 2, c[1] + v[1] / 2];
    if (!run || run.front !== facing) {
      const before = run;
      run = { front: facing, a: [], b: [], centre: [] };
      runs.push(run);
      // each run starts where the last ended, so the ribbon has no gap where it turns
      if (before) {
        run.a.push(before.a.at(-1)!);
        run.b.push(before.b.at(-1)!);
        run.centre.push(before.centre.at(-1)!);
      }
    }
    run.a.push(ea);
    run.b.push(eb);
    run.centre.push(c);
  }
  return runs;
}

const runShape = (r: Run, notch?: Pt): string => poly([...r.a, ...(notch ? [notch] : []), ...[...r.b].reverse()]);

/** A smooth step from 0 to 1 as t goes from `a` to `b`. */
const ease = (t: number, a: number, b: number): number => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

// ─────────────────────────────────────────────────────────────── where things are

/** Where the ties run: one front to back at `x`, one side to side at `z`; a hand ties cord a little off the middle. */
interface Lines {
  x: number;
  z: number;
  /** Half the tie's width as it lies, for what hangs at its edge. */
  half: number;
}
const LINES: Readonly<Record<Tie, Lines>> = {
  twine: { x: -8, z: 7, half: 0.7 },
  jute: { x: -7, z: 5, half: 1 },
  rope: { x: -3, z: 4, half: 1.4 },
  satin: { x: 0, z: 0, half: 5 },
};
const linesOf = (wrap: Wrap): Lines => LINES[wrap.tie];

/** The knot: on the lid's top where the ties cross, raised a little. */
const knotOf = (l: Lines): Pt => add(at(l.x, H, l.z), 0, -KNOT_LIFT);

const MOUTH: Pt = at(0, BODY_TOP, 0);
const LID_MIDDLE: Pt = at(0, H - LID / 2, 0);
/** The point the box stands on, kept still while it squashes and stretches: the front corner's foot, in the middle. */
export const GIFT_BOX_FOOT: Pt = [GROUND[0], at(W / 2, 0, D / 2)[1] - 4];

/** The strip of paper tape on the corrugated box: across the lid's front edge and down the front, right of the twine. */
const TAPE_X = 9;
const TAPE_HALF = 5.6;

// ─────────────────────────────────────────────────────────────── the layers

function shadowLayer(l: Layer): GiftBoxBox {
  const id = l.id('s');
  const [cx, cy] = add(GROUND, 3, 7);
  l.def(
    radialAt(
      id,
      [
        [0, '#000000', 0.34],
        [0.6, '#000000', 0.16],
        [1, '#000000', 0],
      ],
      cx,
      cy,
      50,
    ),
  );
  l.add(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="50" ry="14" fill="url(#${id})"/>`);
  return { x: cx - 50, y: cy - 14, w: 100, h: 28 };
}

/** The gold pieces thrown out where the box lands, round its foot on either side. */
function splashLayer(l: Layer): GiftBoxBox {
  const left = at(-W / 2, 0, D / 2);
  const right = at(W / 2, 0, -D / 2);
  const pieces: readonly (readonly [Pt, number, number, number, number])[] = [
    [left, -9, 4, 2.6, 30],
    [left, -3, 8, 1.9, -20],
    [left, -14, -1, 1.7, 60],
    [right, 8, 4, 2.4, -40],
    [right, 13, -1, 1.7, 20],
    [right, 4, 8, 2.2, 70],
  ];
  const pts: Pt[] = [];
  for (const [base, dx, dy, r, turn] of pieces) {
    const c: Pt = add(base, dx, dy);
    const diamond = [spoke(c, r * 1.5, turn), spoke(c, r, turn + 90), spoke(c, r * 1.5, turn + 180), spoke(c, r, turn + 270)];
    l.add(fill(poly(diamond), C.gold.face));
    l.add(fill(poly([diamond[0]!, diamond[1]!, c]), C.gold.light));
    pts.push(...diamond);
  }
  return boxOf(pts, 1);
}

/** The box's two walls we see, lit and turned away, with what the paper carries. */
function bodyLayer(l: Layer, b: Brush, limited: boolean): GiftBoxBox {
  const { paper } = b.wrap;
  const frontFace = rect(BODY_FRONT, 0, 0, W, BODY_TOP);
  const sideFace = rect(BODY_SIDE, 0, 0, D, BODY_TOP);
  l.add(fill(sideFace, paper.shade));
  l.add(fill(frontFace, paper.face));
  texture(l, b, [
    [BODY_FRONT, W, SEAM, false],
    [BODY_SIDE, D, SEAM, true],
  ]);
  lightOver(l, frontFace, paper, BODY_FRONT(0, SEAM), BODY_FRONT(W * 0.8, 0), b.wrap.pattern === 'plain' ? 0.7 : 0.45, 0.22);
  lightOver(l, sideFace, paper, BODY_SIDE(0, SEAM), BODY_SIDE(D, 0), 0.15, 0.4);
  // the floor's shade creeping up the foot of each wall
  if (b.detail > 0) {
    for (const [plane, len, k] of [
      [BODY_FRONT, W, 0.22],
      [BODY_SIDE, D, 0.3],
    ] as const) {
      l.add(fill(rect(plane, 0, 0, len, 7), l.linear([[0, paper.deep, k], [1, paper.deep, 0]], plane(len / 2, 0), plane(len / 2, 7))));
    }
  }
  if (b.wrap.pattern === 'corrugated') {
    tapeOnBody(l, b);
    label(l, b);
  } else if (b.wrap.pattern === 'folded') {
    foldedEnd(l, b);
  } else if (b.wrap.pattern === 'travelled') {
    envelopeFolds(l, b);
    // A season's parcel carries the Newroz fire where the kilim stamp would be, at every size, since it has no tag.
    if (limited) stamp(l, b, frameOn(BODY_FRONT, 46, 25, 4), 'flame', b.detail === 0 ? 1.3 : 1);
    else if (b.detail > 0) stamp(l, b, frameOn(BODY_FRONT, 46, 25, 4), 'kilim');
  }
  // The near corner is rounded a little by the paper folded round it, and catches the light.
  if (b.detail > 0) l.add(stroke(line([BODY_SIDE(0.3, 1), BODY_SIDE(0.3, SEAM - 1)]), paper.light, 1, sop(b.wrap.pattern === 'plain' ? 0.9 : 0.5)));
  return boxOf([BODY_FRONT(0, 0), BODY_FRONT(0, BODY_TOP), BODY_SIDE(D, BODY_TOP), BODY_SIDE(D, 0), BODY_SIDE(0, 0)], 1);
}

/** A run of a plane's texture: the plane, its length along u, how high it reaches, and whether it is turned from the light. */
type Wall = readonly [Plane, number, number, boolean];

/** The paper's own grain: the card's flutes showing through and the paper's flecks; the white box is smooth. */
function texture(l: Layer, b: Brush, walls: readonly Wall[]): void {
  if (b.detail < 2) return;
  const { paper, pattern } = b.wrap;
  for (const [plane, len, height, turned] of walls) {
    if (pattern === 'corrugated') {
      // the flutes inside the card, faint stripes a few units apart
      const flutes: string[] = [];
      for (let u = 1.6; u < len - 0.5; u += 2.6) flutes.push(line([plane(u, 0.4), plane(u, height - 0.4)]));
      l.add(stroke(flutes.join(''), turned ? paper.deep : paper.shade, 0.9, sop(0.08)));
    }
    if (pattern !== 'plain') {
      const seed = `gift-grain-${pattern}-${len}-${height}-${turned ? 1 : 0}`;
      grain(l, plane, [0.5, 0.5, len - 0.5, height - 0.5], turned ? dim(paper) : paper, Math.round((len * height) / (pattern === 'corrugated' ? 22 : 9)), seed);
    }
  }
}

/** Flecks in the paper, scattered evenly but at random and the same each time: half a shade darker, half lighter. */
function grain(l: Layer, plane: Plane, [u0, v0, u1, v1]: readonly [number, number, number, number], tone: GiftBoxTone, count: number, seed: string): void {
  const rnd = seeded(seed);
  const dark: string[] = [];
  const lit: string[] = [];
  for (let i = 0; i < count; i++) {
    const q = plane(u0 + rnd() * (u1 - u0), v0 + rnd() * (v1 - v0));
    const dx = (rnd() - 0.5) * 1.1;
    const dy = (rnd() - 0.5) * 0.3;
    (i % 3 === 0 ? dark : lit).push(`M${p(q)}l${n(dx)} ${n(dy)}`);
  }
  l.add(stroke(dark.join(''), tone.deep, 0.35, sop(0.16)));
  l.add(stroke(lit.join(''), tone.light, 0.35, sop(0.3)));
}

/** A strip of tape on a plane, centred at u and running from v0 to v1, torn off at the end `tornAt` names. */
function tapeStrip(l: Layer, b: Brush, plane: Plane, u: number, v0: number, v1: number, tornAt: 'v0' | 'v1' | 'none'): void {
  const h = TAPE_HALF;
  const tone = C.tape;
  const edge = (v: number, dir: number): Pt[] => {
    // a torn end: a ragged edge of short teeth
    const pts: Pt[] = [];
    const teeth = b.detail === 2 ? 6 : 3;
    for (let i = 0; i <= teeth; i++) pts.push(plane(u - h + (2 * h * i) / teeth, v + (i % 2 === 0 ? 0 : 0.9 * dir) + (i === 2 ? 0.4 * dir : 0)));
    return pts;
  };
  const bottom = tornAt === 'v0' && b.detail > 0 ? edge(v0, 1) : [plane(u - h, v0), plane(u + h, v0)];
  const topEdge = tornAt === 'v1' && b.detail > 0 ? edge(v1, -1).reverse() : [plane(u + h, v1), plane(u - h, v1)];
  const shape = poly([...bottom, ...topEdge]);
  // the tape is thin paper: the card shows through it a little
  l.add(fill(shape, tone.face, op(0.86)));
  if (b.detail === 0) return;
  l.add(fill(shape, l.linear([[0, tone.light, 0.6], [0.5, tone.light, 0], [1, tone.shade, 0.4]], plane(u - h, v1), plane(u + h, v0))));
  // its edges: the lit one bright, the other a fine shade where it stands off the card
  l.add(stroke(line([plane(u - h + 0.3, v0 + 0.5), plane(u - h + 0.3, v1 - 0.5)]), tone.light, 0.6, sop(0.9)));
  l.add(stroke(line([plane(u + h + 0.2, v0 + 0.5), plane(u + h + 0.2, v1 - 0.5)]), C.card.deep, 0.7, sop(0.22)));
  if (b.detail === 2) {
    // a few creases where it was smoothed down by hand
    const len = v1 - v0;
    if (len > 8) l.add(stroke(line([plane(u - h + 1.5, v0 + len * 0.3), plane(u + 1, v0 + len * 0.62)]), tone.shade, 0.5, sop(0.5)));
  }
}

/** The tape where it runs down the box's front, from under the lid's rim, its end torn. */
function tapeOnBody(l: Layer, b: Brush): void {
  tapeStrip(l, b, BODY_FRONT, TAPE_X + W / 2, SEAM - 15, SEAM + 0.5, 'v0');
}

/** A small cream shipping label on the front, low and to the left: a block and a few drawn lines, never words. */
function label(l: Layer, b: Brush): void {
  const f = frameOn(BODY_FRONT, 10.5, 12.5, -3);
  const card = (x0: number, y0: number, x1: number, y1: number): string => poly([f(x0, y0), f(x1, y0), f(x1, y1), f(x0, y1)]);
  if (b.detail > 0) l.add(fill(card(-6.2, -5.4, 6.6, 4.8), C.card.deep, op(0.22)));
  l.add(fill(card(-6.5, -5, 6.5, 5), C.cream.face));
  if (b.detail === 0) return;
  l.add(fill(card(-6.5, -5, 6.5, 5), l.linear([[0, C.cream.light, 0.9], [1, C.cream.shade, 0.6]], f(-6, 5), f(6, -5))));
  const lines: string[] = [];
  const rows: readonly (readonly [number, number, number])[] =
    b.detail === 2
      ? [
          [-1.8, 3.2, 5.2],
          [-1.8, 1.6, 3.6],
          [-5.2, -0.6, 4.8],
          [-5.2, -2.2, 2.4],
          [-5.2, -3.6, 4],
        ]
      : [
          [-5, -0.8, 4.4],
          [-5, -3.2, 2.8],
        ];
  for (const [x0, y, x1] of rows) lines.push(line([f(x0, y), f(x1, y)]));
  l.add(stroke(lines.join(''), C.cream.deep, b.detail === 2 ? 0.55 : 0.9, sop(0.85)));
  if (b.detail === 2) {
    l.add(fill(card(-5.2, 1, -2.8, 3.8), C.cream.deep, op(0.8)));
    // a crease across it, where it was pressed on
    l.add(stroke(line([f(-6.5, 0.6), f(6.5, 0.6)]), C.cream.shade, 0.35, sop(0.7)));
  }
}

/** The kraft folded at the parcel's end like an envelope's back: the top flap down over the bottom one, creased at the corners. */
function foldedEnd(l: Layer, b: Brush): void {
  if (b.detail === 0) return;
  const paper = dim(C.kraft);
  const apex = BODY_SIDE(D * 0.53, 12);
  const flap = [BODY_SIDE(0.3, BODY_TOP), apex, BODY_SIDE(D - 0.3, BODY_TOP)];
  const under = [BODY_SIDE(0.5, 0.4), BODY_SIDE(D * 0.47, 9.5), BODY_SIDE(D - 0.5, 0.4)];
  // the bottom flap lies under, a little in shade; the top flap over it lifts off the paper, throwing a soft shade
  l.add(fill(poly([...under, BODY_SIDE(D - 0.5, 0), BODY_SIDE(0.5, 0)]), paper.deep, op(0.12)));
  l.add(stroke(line(under), paper.light, 0.5, sop(0.55)));
  l.add(fill(poly(flap), paper.light, op(0.22)));
  l.add(stroke(line([flap[0]!, apex, flap[2]!].map((q) => add(q, 0.3, 1.1))), paper.deep, 1.8, sop(0.22)));
  l.add(stroke(line(flap), paper.light, 0.6, sop(0.85)));
  if (b.detail === 2) {
    // the crease pressed in at the near corner, where the paper was folded round it
    l.add(stroke(line([BODY_FRONT(W - 0.8, 2), BODY_FRONT(W - 4, 6)]), C.kraft.shade, 0.6, sop(0.5)));
  }
}

/** The travelled parcel's paper: folded like an envelope's back on the front, with a flap's edge on the side. */
function envelopeFolds(l: Layer, b: Brush): void {
  if (b.detail === 0) return;
  const { paper } = b.wrap;
  const v = [BODY_FRONT(0.3, SEAM - 0.5), BODY_FRONT(W * 0.44, 15), BODY_FRONT(W - 0.3, SEAM - 0.5)];
  // the upper flap lies over the lower: a little lighter, its edge throwing a soft shade
  l.add(fill(poly([BODY_FRONT(0, SEAM), ...v, BODY_FRONT(W, SEAM)]), paper.light, op(0.18)));
  l.add(stroke(line(v.map((q) => add(q, 0.3, 1))), paper.deep, 1.8, sop(0.2)));
  l.add(stroke(line(v), paper.light, 0.6, sop(0.85)));
  const sideEdge = [BODY_SIDE(0.4, 9), BODY_SIDE(D * 0.55, 23), BODY_SIDE(D - 0.4, 30)];
  l.add(stroke(line(sideEdge.map((q) => add(q, 0.3, 1))), paper.deep, 1.6, sop(0.25)));
  l.add(stroke(line(sideEdge), paper.face, 0.5, sop(0.8)));
  if (b.detail === 2) {
    // a corner's fold on the front's foot
    const corner = [BODY_FRONT(0.3, 11), BODY_FRONT(11, 0.3)];
    l.add(stroke(line(corner.map((q) => add(q, 0.3, 0.9))), paper.deep, 1.3, sop(0.2)));
    l.add(stroke(line(corner), paper.light, 0.5, sop(0.75)));
  }
}

/** The ties down the box's walls, which pull loose as the lid goes. */
function ribbonLayer(l: Layer, b: Brush): GiftBoxBox {
  const lines = linesOf(b.wrap);
  const { ribbon, paper } = b.wrap;
  const fx = lines.x + W / 2;
  const sz = D / 2 - lines.z;
  const pts: Pt[] = [BODY_FRONT(fx - 3, -1), BODY_FRONT(fx + 3, SEAM + 1), BODY_SIDE(sz - 3, -1), BODY_SIDE(sz + 3, SEAM + 1)];
  if (b.wrap.tie !== 'satin') {
    cordAlong(l, b, dense([BODY_SIDE(sz, -0.3), BODY_SIDE(sz, SEAM + 1)]), dim(ribbon), dim(paper));
    cordAlong(l, b, dense([BODY_FRONT(fx, -0.3), BODY_FRONT(fx, SEAM + 1)]), ribbon, paper);
    return boxOf(pts, 2);
  }
  const h = lines.half;
  const strips: readonly [Plane, number, GiftBoxTone][] = [
    [BODY_SIDE, sz, dim(ribbon)],
    [BODY_FRONT, fx, ribbon],
  ];
  for (const [plane, u, tone] of strips) {
    const strip = rect(plane, u - h, 0, u + h, SEAM + 1);
    l.add(fill(strip, tone.face));
    if (b.detail > 0) sheen(l, strip, tone, plane(u - h, SEAM / 2), plane(u + h, SEAM / 2));
    // the satin's lit edge, and the faint shade it lays on the box beside its far edge
    if (b.detail > 0) l.add(stroke(line([plane(u - h + 0.3, 0.5), plane(u - h + 0.3, SEAM)]), tone.light, 0.6, sop(0.8)));
    if (b.detail > 0) l.add(stroke(line([plane(u + h + 0.4, 0.5), plane(u + h + 0.4, SEAM)]), paper.shade, 0.8, sop(0.6)));
  }
  return boxOf(pts, 3);
}

/** The lid's own shade on the walls under its overhang. */
function lidShadeLayer(l: Layer, b: Brush): GiftBoxBox {
  const { paper } = b.wrap;
  const band = 5.5;
  const fade = (a: Pt, c: Pt, k: number): string => l.linear([[0, paper.deep, k], [0.35, paper.deep, k * 0.6], [1, paper.deep, 0]], a, c);
  const k = b.wrap.pattern === 'plain' ? 0.6 : 1;
  l.add(fill(rect(BODY_SIDE, 0, SEAM - band, D, SEAM + 0.5), fade(BODY_SIDE(D / 2, SEAM + 0.5), BODY_SIDE(D / 2, SEAM - band), 0.7 * k)));
  l.add(fill(rect(BODY_FRONT, 0, SEAM - band, W, SEAM + 0.5), fade(BODY_FRONT(W / 2, SEAM + 0.5), BODY_FRONT(W / 2, SEAM - band), 0.5 * k)));
  return boxOf([BODY_FRONT(0, SEAM - band), BODY_SIDE(D, SEAM + 0.5), BODY_SIDE(0, SEAM - band)], 1);
}

/** The open box's mouth: the two far walls inside, seen once the lid is off. */
function insideLayer(l: Layer, b: Brush): GiftBoxBox {
  const { paper } = b.wrap;
  const t = 1.6;
  const rim = [at(-W / 2, BODY_TOP, D / 2), at(W / 2, BODY_TOP, D / 2), at(W / 2, BODY_TOP, -D / 2), at(-W / 2, BODY_TOP, -D / 2)];
  const inner = [at(-W / 2 + t, BODY_TOP, D / 2 - t), at(W / 2 - t, BODY_TOP, D / 2 - t), at(W / 2 - t, BODY_TOP, -D / 2 + t), at(-W / 2 + t, BODY_TOP, -D / 2 + t)];
  l.add(fill(poly(rim), paper.light));
  l.add(fill(poly(inner), paper.deep));
  // The far wall on the left catches what light falls in.
  const lit = [inner[3]!, inner[0]!, add(inner[0]!, 0, 10), add(inner[3]!, 0, 10)];
  l.add(`<g clip-path="url(#${l.clip(poly(inner))})">${fill(poly(lit), paper.shade)}</g>`);
  return boxOf(rim, 1);
}

/** The light pouring out of the open box: its mouth lit, a bloom, and a fan of beams rising. */
function lightLayer(l: Layer): GiftBoxBox {
  const [cx, cy] = MOUTH;
  const glow = l.id('g');
  l.def(
    radialAt(
      glow,
      [
        [0, C.light.face, 0.95],
        [0.45, C.light.shade, 0.55],
        [1, C.light.deep, 0],
      ],
      cx,
      cy - 8,
      46,
    ),
  );
  l.add(`<circle cx="${n(cx)}" cy="${n(cy - 8)}" r="46" fill="url(#${glow})"/>`);
  const t = 1.6;
  l.add(fill(poly([at(-W / 2 + t, BODY_TOP, D / 2 - t), at(W / 2 - t, BODY_TOP, D / 2 - t), at(W / 2 - t, BODY_TOP, -D / 2 + t), at(-W / 2 + t, BODY_TOP, -D / 2 + t)]), C.light.face));
  // Beams: wedges up out of the mouth, every other one shorter, flat and pale.
  const beams: string[] = [];
  for (const [deg, reach, half] of [
    [-58, 40, 5],
    [-30, 52, 6],
    [0, 60, 7],
    [30, 52, 6],
    [58, 40, 5],
  ] as const) {
    const root = add(MOUTH, Math.sin((deg * Math.PI) / 180) * 10, 0);
    beams.push(poly([add(root, -2.5, 0), spoke(root, reach, deg - half), spoke(root, reach, deg + half), add(root, 2.5, 0)]));
  }
  l.add(fill(beams.join(''), C.light.shade, ' fill-opacity="0.4"'));
  l.add(fill(beams.join(''), C.light.face, ' fill-opacity="0.35"'));
  l.add(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="22" ry="8" fill="${C.light.light}" fill-opacity="0.9"/>`);
  return { x: cx - 46, y: cy - 66, w: 92, h: 104 };
}

/** The lid: its top, its rim toward us and the rim turned away, what the paper carries, and the ties over it. */
function lidLayer(l: Layer, b: Brush): GiftBoxBox {
  const { paper, ribbon } = b.wrap;
  const lines = linesOf(b.wrap);
  const plain = b.wrap.pattern === 'plain';
  const topFace = rect(LID_TOP, 0, 0, LW, LD);
  const frontFace = rect(LID_FRONT, 0, SEAM, LW, H);
  const sideFace = rect(LID_SIDE, 0, SEAM, LD, H);
  l.add(fill(sideFace, paper.shade));
  l.add(fill(frontFace, paper.face));
  l.add(fill(topFace, paper.light));
  const rim = (plane: Plane): Plane => (u, v) => plane(u, v + SEAM);
  texture(l, b, [
    [rim(LID_FRONT), LW, LID, false],
    [rim(LID_SIDE), LD, LID, true],
    [LID_TOP, LW, LD, false],
  ]);
  lightOver(l, frontFace, paper, LID_FRONT(0, H), LID_FRONT(LW * 0.4, SEAM), plain ? 0.8 : 0.45, 0.2);
  lightOver(l, sideFace, paper, LID_SIDE(0, H), LID_SIDE(LD, SEAM), 0.15, 0.35);
  // The top: brightest toward the light, darkening a little to its far right corner.
  const far: Stop = plain ? [1, paper.shade, 0.7] : [1, paper.face, 0.45];
  l.add(fill(topFace, l.linear([[0, C.light.light, plain ? 0.6 : 0.3], [0.5, C.light.light, 0], far], LID_TOP(0, LD * 0.6), LID_TOP(LW, LD * 0.2))));
  if (b.wrap.pattern === 'corrugated') {
    tapeStrip(l, b, LID_FRONT, TAPE_X + LW / 2, SEAM, H, 'none');
    tapeStrip(l, b, LID_TOP, TAPE_X + LW / 2, 0, 17, 'v1');
  } else if (b.wrap.pattern === 'folded' && b.detail > 0) {
    // the kraft's overlap across the top, where the sheet's edge was folded under and pressed flat
    const seam = [LID_TOP(0.5, 46), LID_TOP(LW - 0.5, 49)];
    l.add(stroke(line(seam.map((q) => add(q, 0.2, 0.8))), paper.deep, 1.2, sop(0.18)));
    l.add(stroke(line(seam), C.light.light, 0.5, sop(0.6)));
  } else if (b.wrap.pattern === 'travelled' && b.detail > 0) {
    stamp(l, b, frameOn(LID_TOP, 13, 16, -8), 'pomegranate', 1.25);
    stamp(l, b, frameOn(LID_TOP, 52, 42, 6), 'sun', 1.25);
  }
  // the ties over the lid: down its rims and across its top, crossing under the knot
  const fx = lines.x + LW / 2;
  const sz = LD / 2 - lines.z;
  const tu = lines.x + LW / 2;
  const tv = LD / 2 - lines.z;
  if (b.wrap.tie !== 'satin') {
    cordAlong(l, b, dense([LID_SIDE(sz, SEAM - 0.5), LID_SIDE(sz, H - 0.6), LID_TOP(LW - 0.6, tv), LID_TOP(0, tv)]), ribbon, paper);
    cordAlong(l, b, dense([LID_FRONT(fx, SEAM - 0.5), LID_FRONT(fx, H - 0.6), LID_TOP(tu, 0.6), LID_TOP(tu, LD)]), ribbon, paper);
    if (b.detail === 2) pressed(l, b, LID_TOP(tu, 0), LID_TOP(LW, tv));
  } else {
    const h = lines.half;
    const sideStrip = rect(LID_SIDE, sz - h, SEAM, sz + h, H);
    const frontStrip = rect(LID_FRONT, fx - h, SEAM, fx + h, H);
    const alongStrip = rect(LID_TOP, tu - h, 0, tu + h, LD);
    const acrossStrip = rect(LID_TOP, 0, tv - h, LW, tv + h);
    l.add(fill(sideStrip, ribbon.shade));
    l.add(fill(frontStrip, ribbon.face));
    l.add(fill(alongStrip, ribbon.face));
    if (b.detail > 0) sheen(l, alongStrip, ribbon, LID_TOP(tu - h, LD / 2), LID_TOP(tu + h, LD / 2));
    // the strip across lies over the one along, and lays a little shade on it
    if (b.detail > 0) l.add(fill(rect(LID_TOP, tu - h, tv - h - 1.6, tu + h, tv - h), ribbon.deep, op(0.25)));
    l.add(fill(acrossStrip, ribbon.face));
    if (b.detail > 0) {
      sheen(l, frontStrip, ribbon, LID_FRONT(fx - h, SEAM + LID / 2), LID_FRONT(fx + h, SEAM + LID / 2));
      sheen(l, acrossStrip, ribbon, LID_TOP(LW / 2, tv + h), LID_TOP(LW / 2, tv - h));
      sheen(l, sideStrip, dim(ribbon), LID_SIDE(sz - h, SEAM + LID / 2), LID_SIDE(sz + h, SEAM + LID / 2));
      for (const [a, c] of [
        [LID_TOP(tu - h + 0.3, 0.3), LID_TOP(tu - h + 0.3, LD - 0.3)],
        [LID_TOP(0.3, tv + h - 0.3), LID_TOP(LW - 0.3, tv + h - 0.3)],
        [LID_FRONT(fx - h + 0.3, SEAM + 0.3), LID_FRONT(fx - h + 0.3, H - 0.3)],
      ] as const) {
        l.add(stroke(line([a, c]), ribbon.light, 0.6, sop(0.8)));
      }
      // the faint shade each strip lays on the white lid beside its far edge
      l.add(stroke(line([LID_TOP(tu + h + 0.4, 0.3), LID_TOP(tu + h + 0.4, LD - 0.3)]), paper.shade, 0.9, sop(0.7)));
      l.add(stroke(line([LID_TOP(0.3, tv - h - 0.4), LID_TOP(LW - 0.3, tv - h - 0.4)]), paper.shade, 0.9, sop(0.7)));
    }
  }
  const outline = [LID_FRONT(0, SEAM), LID_FRONT(0, H), LID_TOP(0, LD), LID_TOP(LW, LD), LID_SIDE(LD, SEAM), LID_SIDE(0, SEAM)];
  // The lid's edges toward the light are rounded by the paper over them, and catch it; its foot is a soft dark.
  if (b.detail > 0) {
    l.add(stroke(line([LID_FRONT(0.6, H - 0.5), LID_FRONT(LW, H - 0.5), LID_SIDE(LD - 0.6, H - 0.5)]), C.light.light, 1.1, sop(plain ? 0.9 : 0.5)));
    l.add(stroke(line([LID_FRONT(0.4, SEAM + 0.8), LID_FRONT(0.4, H - 0.8)]), paper.light, 0.9, sop(0.6)));
    l.add(stroke(line([LID_FRONT(0.8, SEAM + 0.3), LID_FRONT(LW, SEAM + 0.3), LID_SIDE(LD - 0.6, SEAM + 0.3)]), paper.deep, 0.9, sop(plain ? 0.2 : 0.3)));
  }
  // The bow's soft shade on the lid, cast down and to the right.
  if (b.detail > 0) {
    const [kx, ky] = add(knotOf(lines), 4, 5);
    const id = l.id('s');
    l.def(radialAt(id, [[0, paper.deep, plain ? 0.3 : 0.4], [0.6, paper.deep, plain ? 0.12 : 0.16], [1, paper.deep, 0]], kx, ky, 24));
    l.add(`<ellipse cx="${n(kx)}" cy="${n(ky)}" rx="24" ry="8.5" fill="url(#${id})"/>`);
  }
  return boxOf(outline, 1);
}

/** Where a tight cord bites over the lid's edges, the paper creases in a few fine lines either side of it. */
function pressed(l: Layer, b: Brush, frontEdge: Pt, sideEdge: Pt): void {
  const { paper } = b.wrap;
  const marks: string[] = [];
  for (const [o, dx, dy] of [
    [frontEdge, -1.6, -2.6],
    [frontEdge, 1.8, -2.2],
    [frontEdge, -2.4, -1.2],
    [sideEdge, -1.5, -2.4],
    [sideEdge, 1.2, 2],
  ] as const) {
    marks.push(line([add(o, dx * 0.4, dy * 0.4), add(o, dx * 1.4, dy * 1.4)]));
  }
  l.add(stroke(marks.join(''), paper.shade, 0.45, sop(0.55)));
}

// ─────────────────────────────────────────────────────────────── stamps

type Motif = 'pomegranate' | 'sun' | 'kilim' | 'flame';

/**
 * The stamps' grounds: teal behind a pomegranate, sky behind the mountains and the Newroz sun, red behind a kilim
 * lozenge, and the dusk behind the Newroz fire.
 */
const STAMP_GROUND: Readonly<Record<Motif, GiftBoxTone>> = { pomegranate: C.teal, sun: C.sky, kilim: C.pomegranate, flame: dim(C.sky) };

/**
 * A postage stamp stuck on a plane: perforated paper with its soft shade, its picture in a frame of white, and on the
 * picture one of Hevalo's motifs drawn simply. `frame` is the stamp's own, y up the picture.
 */
function stamp(l: Layer, b: Brush, frame: Plane, motif: Motif, size = 1): void {
  const f: Plane = (x, y) => frame(x * size, y * size);
  const hw = 5.2;
  const hh = 6.2;
  const ground = STAMP_GROUND[motif];
  const paper = C.cream.light;
  const outline = b.detail === 2 ? perforated(hw, hh).map(([x, y]) => f(x, y)) : [f(-hw, -hh), f(hw, -hh), f(hw, hh), f(-hw, hh)];
  l.add(fill(poly(outline.map((q) => add(q, 0.4, 0.7))), b.wrap.paper.deep, op(0.25)));
  l.add(fill(poly(outline), paper));
  const inset = 1.25;
  const picture = poly([f(-hw + inset, -hh + inset), f(hw - inset, -hh + inset), f(hw - inset, hh - inset), f(-hw + inset, hh - inset)]);
  l.add(fill(picture, ground.face));
  if (b.detail === 2) l.add(fill(picture, l.linear([[0, ground.light, 0.6], [1, ground.shade, 0.5]], f(-hw, hh), f(hw, -hh))));
  const shape = (pts: readonly (readonly [number, number])[]): string => poly(pts.map(([x, y]) => f(x, y)));
  if (motif === 'flame') {
    // the fire lit on the mountain top at Newroz; it marks a season's gift, so it is drawn at every size
    if (b.detail < 2) return flameOn(l, b, (x, y) => f(x, 0.2 - y), 3);
    l.add(fill(shape([[-4, -5], [-4, -3.2], [0, -0.4], [4, -3.6], [4, -5]]), C.sky.deep));
    return flameOn(l, b, (x, y) => f(x, 1.7 - y), 2.3);
  }
  if (b.detail < 2) return;
  if (motif === 'pomegranate') {
    const fruit = roundIn((x, y) => f(x, y - 0.6), 2.7, 16);
    l.add(fill(shape([[-1.1, 1.7], [-1.5, 3.4], [-0.5, 2.6], [0, 3.8], [0.5, 2.6], [1.5, 3.4], [1.1, 1.7]]), C.pomegranate.shade));
    l.add(fill(smooth(fruit), C.pomegranate.face));
    l.add(fill(smooth(roundIn((x, y) => f(x - 0.9, y + 0.3), 0.9, 8)), C.pomegranate.light));
    // a leaf off its crown, as the fruit hangs from the branch
    l.add(fill(shape([[0.6, 3.3], [2.4, 4.4], [3.2, 3.4], [1.6, 3]]), C.teal.deep));
  } else if (motif === 'sun') {
    // the Newroz sun rising behind the mountains, its rays round it
    const sun = (x: number, y: number): Pt => f(x + 1.4, y + 0.9);
    const rays: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      rays.push(line([sun(Math.cos(a) * 2.1, Math.sin(a) * 2.1), sun(Math.cos(a) * 3.1, Math.sin(a) * 3.1)]));
    }
    l.add(stroke(rays.join(''), C.gold.light, 0.45));
    l.add(fill(smooth(roundIn(sun, 1.6, 12)), C.gold.face));
    l.add(fill(shape([[-4, -5], [-4, -1.4], [-1.8, 1.6], [0.2, -0.8], [1.6, 0.6], [4, -2.6], [4, -5]]), C.sky.deep));
    l.add(fill(shape([[-1.8, 1.6], [-0.9, 0.4], [-1.5, 0.6], [-2.4, 0.8]]), C.cream.light));
    l.add(fill(shape([[-4, -5], [-4, -3.2], [-2.6, -2], [0.6, -3.6], [4, -2.8], [4, -5]]), C.teal.shade));
  } else {
    // a hooked lozenge as the weavers knot it: a diamond with its eye, a hook off each side point
    l.add(fill(shape([[0, 4.2], [2.9, 0], [0, -4.2], [-2.9, 0]]), C.cream.face));
    l.add(fill(shape([[0, 2.6], [1.8, 0], [0, -2.6], [-1.8, 0]]), C.pomegranate.deep));
    l.add(fill(shape([[0, 1.1], [0.75, 0], [0, -1.1], [-0.75, 0]]), C.gold.light));
    l.add(stroke(line([f(2.9, 0), f(3.8, 0.9), f(3.4, 1.6)]) + line([f(-2.9, 0), f(-3.8, -0.9), f(-3.4, -1.6)]), C.cream.face, 0.6));
    l.add(stroke(line([f(0, 4.2), f(0, 4.8)]) + line([f(0, -4.2), f(0, -4.8)]), C.cream.face, 0.6));
  }
}

/** A stamp's perforated edge in its own frame: the paper bitten in a half round every step along each side. */
function perforated(hw: number, hh: number): Pt[] {
  const pts: Pt[] = [];
  const corners: readonly Pt[] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  for (let s = 0; s < 4; s++) {
    const a = corners[s]!;
    const c = corners[(s + 1) % 4]!;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const teeth = Math.round(len / 1.5);
    const [tx, ty] = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
    // inward is a quarter turn from along the side
    const [ix, iy] = [-ty, tx];
    for (let i = 0; i < teeth; i++) {
      const t0 = (i + 0.3) / teeth;
      const t1 = (i + 0.7) / teeth;
      const tm = (i + 0.5) / teeth;
      pts.push(mid(a, c, i / teeth), mid(a, c, t0), add(mid(a, c, tm), ix * 0.45, iy * 0.45), mid(a, c, t1));
    }
  }
  return pts;
}

// ─────────────────────────────────────────────────────────────── the bows

/**
 * A cord bow about its knot, in the canvas's units: each loop and tail a chain out of the knot. Tied by hand, so no two
 * sides alike: the loops differ in size and droop, and one tail always hangs longer.
 */
interface CordBow {
  scale: number;
  /** The loops that lie down on the paper, and so lay a tight shade on it; the others stand up off the lid. */
  lying: readonly ('loopLeft' | 'loopRight')[];
  loopLeft: Chain;
  loopRight: Chain;
  tailLeft: Chain;
  tailRight: Chain;
}

const CORD_BOWS: Readonly<Record<Exclude<Tie, 'satin'>, CordBow>> = {
  // a small plain bow in thin twine, a little lopsided
  twine: {
    scale: 1.05,
    lying: [],
    loopLeft: [[-0.5, 0], [-4, -3], [-12, -7.2], [-14.8, -5.2], [-17.4, -3.2], [-13, 0.4], [-1, 0.9]],
    loopRight: [[0.5, -0.2], [3, -3.6], [8, -9.6], [10.6, -8.6], [13.2, -7.6], [9.8, -1.8], [1, 0.8]],
    tailLeft: [[-0.4, 0.8], [-2.6, 3.6], [-5, 6.2], [-7.4, 8.2], [-9, 9.6], [-9.6, 11.2], [-10.8, 13]],
    tailRight: [[0.6, 0.8], [2.4, 4.2], [3.2, 8], [3, 11.6], [2.9, 14.6], [4, 16.8], [5.2, 19.6]],
  },
  // a loose bow in twisted jute: one loop up and to the right, the other lying down on the paper, a short tail and a long one
  jute: {
    scale: 1,
    lying: ['loopLeft'],
    loopLeft: [[-0.6, 0.4], [-5, 1], [-13.5, 1.8], [-16.4, 5.4], [-18.4, 8.4], [-14, 10.6], [-9.4, 7.6], [-6, 5.2], [-2.6, 2.6], [-0.4, 0.8]],
    loopRight: [[0.4, -0.4], [2.4, -6], [8.4, -16.4], [14, -16.8], [19, -17.2], [18.2, -10.6], [12.6, -6.6], [8.4, -3.8], [4, -1.4], [0.6, 0]],
    tailLeft: [[-0.4, -0.4], [-3.6, -2.4], [-7.6, -3.4], [-10.4, -4.2], [-12.4, -4.8], [-13.4, -6], [-14.6, -7.4]],
    tailRight: [[0.4, 0.8], [2.6, 5.4], [5.4, 9.6], [5.6, 15.2], [5.8, 20], [3.6, 23.2], [2.8, 27.6]],
  },
  // a fuller bow in cotton rope, its loops round and its tails hanging over the lid's edge
  rope: {
    scale: 1,
    lying: [],
    loopLeft: [[-0.6, 0], [-3.6, -5], [-12.6, -11.6], [-18.4, -9.4], [-23, -7.6], [-19.6, -0.6], [-1.2, 1.2]],
    loopRight: [[0.6, -0.2], [4, -8.6], [14.6, -16.2], [20.6, -12.6], [25, -9.8], [18.6, -1], [1.2, 1.2]],
    tailLeft: [[-0.6, 1], [-3.6, 5], [-7.4, 9.4], [-9.4, 13.6], [-10.6, 16.4], [-10.4, 19.6], [-11.6, 22.6]],
    tailRight: [[0.6, 1], [3.4, 5.2], [7.4, 10.6], [8.4, 15.4], [9.4, 20.2], [8.4, 24], [10.2, 28.4]],
  },
};

/** A cord loop: the cord out of the knot, round, and back in; its shade on the paper only if it lies on the lid. */
function cordLoop(l: Layer, b: Brush, k: Pt, side: 'loopLeft' | 'loopRight'): GiftBoxBox {
  const bow = CORD_BOWS[b.wrap.tie as Exclude<Tie, 'satin'>];
  const pts = sample(placed(k, bow.scale, bow[side]), 0.8);
  cordAlong(l, b, pts, b.wrap.ribbon, bow.lying.includes(side) ? b.wrap.paper : undefined);
  return boxOf(pts, 3);
}

/** A cord tail: out from under the knot, lying on the lid and over its edge, its end frayed. */
function cordTail(l: Layer, b: Brush, k: Pt, chain: Chain): GiftBoxBox {
  const pts = sample(placed(k, CORD_BOWS[b.wrap.tie as Exclude<Tie, 'satin'>].scale, chain), 0.8);
  cordAlong(l, b, pts, b.wrap.ribbon, b.wrap.paper);
  frayed(l, b, pts, b.wrap.ribbon);
  return boxOf(pts, 4);
}

/** The cord's knot: a short twist of cord wrapped once round the loops' necks. */
function cordKnot(l: Layer, b: Brush, k: Pt): GiftBoxBox {
  const s = b.wrap.tie === 'rope' ? 1.2 : b.wrap.tie === 'jute' ? 1 : 0.75;
  const wrap = sample(placed(k, s, [[-2.6, 0.6], [-1.8, -2], [1.4, -2.6], [2.6, -0.4]]), 0.5);
  const under = sample(placed(k, s, [[-2.2, -1.4], [-0.8, 1.4], [1.2, 2], [2.4, 0.8]]), 0.5);
  cordAlong(l, b, under, b.wrap.ribbon, b.wrap.paper, b.cord * 1.05);
  cordAlong(l, b, wrap, b.wrap.ribbon, undefined, b.cord * 1.2);
  return boxOf([add(k, -4 * s, -4 * s), add(k, 4 * s, 4 * s)], 1);
}

/** A satin loop: the ribbon's path out of the knot along its top and back along its underside, and the width it shows. */
interface SatinLoop {
  chain: Chain;
  /** The ribbon's width as seen: the loop's axis, foreshortened by how far it leans toward us. */
  axis: Pt;
}

/** A satin tail: its path from the knot, the ribbon's width as seen lying flat and standing on edge, and how it turns. */
interface SatinTail {
  chain: Chain;
  flat: Pt;
  /** Where it falls over an edge, from how far along to how far, and the way its width lies as it hangs there. */
  fall?: readonly [number, number, Pt];
  edge: Pt;
  /** Stations along it: how far along, its turn about its own length in degrees, and its width as a share of the whole. */
  turns: readonly (readonly [number, number, number])[];
  /** How deep its end hangs into the shade of the side it falls over. */
  shadeEnd: number;
}

/**
 * The full satin bow, tied by hand: two big loops in front, the right one a little taller, two smaller ones standing
 * behind them, and two long tails cut in a V, the left falling over the lid's front edge and the right, longer, over its
 * side. Each tail comes out from under the knot on its back, turns over once, and lies front up.
 */
const SATIN_BOW: { loopLeft: readonly SatinLoop[]; loopRight: readonly SatinLoop[]; tailLeft: SatinTail; tailRight: SatinTail } = {
  loopLeft: [
    {
      axis: [5.4, -1.8],
      chain: [
        [-0.6, -1], [-2, -7.5], [-5.2, -17], [-9.6, -18.6], [-13.8, -20],
        [-15.4, -14.4], [-12.4, -10.4], [-9.4, -6.6], [-4.4, -2.8], [-0.6, -0.8],
      ],
    },
    {
      axis: [4, -5.8],
      chain: [
        [-1.4, -0.4], [-5.4, -7.8], [-13.4, -17.8], [-20.6, -17.6], [-27.4, -17.4],
        [-30.2, -10.4], [-26.4, -5.8], [-22.2, -0.8], [-10.4, 1], [-1.4, 0.9],
      ],
    },
  ],
  loopRight: [
    {
      axis: [-5.2, -2.2],
      chain: [
        [0.6, -1], [2.6, -7.8], [6.8, -16], [11.2, -16.6], [15.4, -17.2],
        [16.2, -11.6], [12.6, -8.2], [9.4, -5.4], [4.6, -2.6], [0.6, -0.8],
      ],
    },
    {
      axis: [-3.6, -6],
      chain: [
        [1.4, -0.4], [5.6, -9.6], [14.6, -21.4], [21.8, -20.4], [27.8, -19.6],
        [29, -11.6], [25.2, -6.8], [21, -1.4], [10.4, 0.8], [1.4, 0.9],
      ],
    },
  ],
  tailLeft: {
    chain: [[-1, 1.8], [-5, 4.6], [-11, 7.4], [-16.4, 9.8], [-21.4, 12.2], [-25.4, 14.8], [-27.4, 18.6], [-28.8, 22], [-29, 26], [-30, 29.6]],
    flat: [-7.7, -1.8],
    edge: [0, -6],
    turns: [[0, 200, 0.35], [0.12, 185, 0.8], [0.24, 150, 1], [0.36, 80, 1], [0.48, 20, 1], [0.6, 0, 1], [1, -6, 1]],
    shadeEnd: 0,
  },
  tailRight: {
    chain: [
      [1, 1.8], [4.4, 5], [9.6, 8], [13.6, 10.6], [17, 12.8], [19.4, 15.2],
      [20.6, 18.4], [21.6, 21.4], [21.4, 25.6], [21.8, 29.6], [22.2, 33.2], [21.4, 36.4], [22.6, 39.6],
    ],
    flat: [-8.4, 1.2],
    fall: [0.36, 0.5, [-4.6, 3]],
    edge: [0, -6],
    turns: [[0, 170, 0.35], [0.1, 180, 0.8], [0.22, 220, 1], [0.34, 290, 1], [0.46, 350, 1], [0.6, 365, 1], [1, 360, 1]],
    shadeEnd: 0.45,
  },
};

/** A tail's width as seen at `t` along it: turned about its length between its flat and its edge, eased between stations. */
function tailAcross(tail: SatinTail, t: number): Pt {
  const turns = tail.turns;
  let [deg, share] = [turns[turns.length - 1]![1], turns[turns.length - 1]![2]];
  for (let i = 1; i < turns.length; i++) {
    const [t1, d1, s1] = turns[i]!;
    const [t0, d0, s0] = turns[i - 1]!;
    if (t <= t1) {
      const k = ease(t, t0, t1);
      [deg, share] = [d0 + (d1 - d0) * k, s0 + (s1 - s0) * k];
      break;
    }
  }
  const c = Math.cos((deg * Math.PI) / 180) * share;
  const s = Math.sin((deg * Math.PI) / 180) * share;
  const k = tail.fall ? ease(t, tail.fall[0], tail.fall[1]) : 0;
  const flat = tail.fall ? mid(tail.flat, tail.fall[2], k) : tail.flat;
  return [(flat[0] * c + tail.edge[0] * s) * SATIN_SCALE, (flat[1] * c + tail.edge[1] * s) * SATIN_SCALE];
}

/** How large the satin bow is drawn about its knot. */
const SATIN_SCALE = 1.04;

/**
 * One satin loop as a band swept round its path: its outside lit across its width with a streak of sheen along it, the
 * inside in shade where we look into the loop, pinched into gathers where it goes into the knot.
 */
function satinLoop(l: Layer, b: Brush, k: Pt, loop: SatinLoop, behind: boolean): Pt[] {
  const { ribbon } = b.wrap;
  const centre = sample(placed(k, SATIN_SCALE, loop.chain), b.detail === 0 ? 2 : 0.7);
  // the outside shows along the loop's top, where it leaves the knot, whichever way its axis was written
  const dir = directions(centre)[Math.floor(centre.length * 0.2)]!;
  const sign = dir[0] * loop.axis[1] - dir[1] * loop.axis[0] >= 0 ? 1 : -1;
  const s = SATIN_SCALE * (behind ? 0.85 : 1) * sign;
  // gathered into the knot at both ends, the ribbon's full width out in the loop
  const pinch = (t: number): number => 0.25 + 0.75 * Math.min(ease(t, 0, 0.32), 1 - ease(t, 0.7, 1));
  const runs = sweep(centre, (t) => [loop.axis[0] * s * pinch(t), loop.axis[1] * s * pinch(t)]);
  const tip = centre[Math.floor(centre.length * 0.45)]!;
  for (const r of runs.filter((x) => !x.front)) {
    const d = runShape(r);
    l.add(fill(d, behind ? ribbon.deep : ribbon.shade));
    if (b.detail > 0) l.add(fill(d, l.linear([[0, ribbon.face, behind ? 0 : 0.35], [1, ribbon.deep, 0.85]], tip, k)));
  }
  for (const r of runs.filter((x) => x.front)) {
    const d = runShape(r);
    l.add(fill(d, behind ? ribbon.shade : ribbon.face));
    if (b.detail === 0) continue;
    l.add(fill(d, l.linear([[0, ribbon.light, behind ? 0.25 : 0.6], [0.5, ribbon.light, 0], [1, ribbon.deep, 0.6]], add(tip, -3, -3), k)));
    if (behind || r.centre.length < 6) continue;
    // the sheen: a soft streak along the ribbon a third of the way across it, short of the knot
    const from = Math.floor(r.centre.length * 0.15);
    const to = Math.ceil(r.centre.length * 0.85);
    const streak = r.a.slice(from, to).map((q, i) => mid(q, r.b[from + i]!, 0.32));
    l.add(stroke(line(streak), ribbon.light, b.detail === 2 ? 1.4 : 2, sop(0.6)));
    if (b.detail === 2) {
      // gathers: fine creases running out of the knot into the ribbon
      const n0 = Math.min(r.centre.length - 1, 8);
      const creases = [0.3, 0.65].map((w) => line(r.a.slice(0, n0).map((q, i) => mid(q, r.b[i]!, w))));
      l.add(stroke(creases.join(''), ribbon.deep, 0.5, sop(0.4)));
    }
  }
  return runs.flatMap((r) => [...r.a, ...r.b]);
}

/** One satin tail: swept from under the knot, turning over once so its back shows, and cut in a V at its end. */
function satinTail(l: Layer, b: Brush, k: Pt, tail: SatinTail): GiftBoxBox {
  const { ribbon } = b.wrap;
  const centre = sample(placed(k, SATIN_SCALE, tail.chain), b.detail === 0 ? 2 : 0.7);
  const runs = sweep(centre, (t) => tailAcross(tail, t));
  const start = centre[0]!;
  const end = centre[centre.length - 1]!;
  runs.forEach((r, i) => {
    let notch: Pt | undefined;
    if (i === runs.length - 1) {
      // the V cut into its end, half its width deep
      const q = centre[centre.length - 3]!;
      const len = Math.hypot(end[0] - q[0], end[1] - q[1]) || 1;
      const wide = Math.hypot(r.b.at(-1)![0] - r.a.at(-1)![0], r.b.at(-1)![1] - r.a.at(-1)![1]);
      notch = [end[0] - ((end[0] - q[0]) / len) * wide * 0.55, end[1] - ((end[1] - q[1]) / len) * wide * 0.55];
    }
    const d = runShape(r, notch);
    l.add(fill(d, r.front ? ribbon.face : ribbon.shade));
    if (b.detail === 0) return;
    // in shade where it comes out from under the knot, catching the light as it falls away from it
    const a0 = r.centre[0]!;
    const e = r.centre[r.centre.length - 1]!;
    const lit: readonly Stop[] = r.front
      ? [[0, ribbon.deep, 0.3], [0.45, ribbon.light, 0], [1, ribbon.light, 0.35]]
      : [[0, ribbon.deep, 0.55], [1, ribbon.deep, 0.15]];
    l.add(fill(d, l.linear(lit, a0, e)));
    if (tail.shadeEnd > 0) l.add(fill(d, l.linear([[0, ribbon.deep, 0], [0.5, ribbon.deep, 0], [1, ribbon.deep, tail.shadeEnd]], start, end)));
    if (r.front && r.centre.length > 8) {
      const streak = r.a.slice(2, -3).map((x, j) => mid(x, r.b[2 + j]!, 0.3));
      l.add(stroke(line(streak), ribbon.light, b.detail === 2 ? 1.1 : 1.6, sop(0.5)));
    }
  });
  return boxOf(runs.flatMap((r) => [...r.a, ...r.b]), 2);
}

/** The satin knot: a short wrap of ribbon over the gathered loops, creased where it pulls them tight. */
function satinKnot(l: Layer, b: Brush, k: Pt): GiftBoxBox {
  const { ribbon } = b.wrap;
  const s = SATIN_SCALE;
  const q = (dx: number, dy: number): Pt => [k[0] + dx * s, k[1] + dy * s];
  const knot = pathIn(q, [
    'M', [-4, -3.6],
    'C', [-1.4, -4.6], [1.8, -4.4], [4.2, -3],
    'C', [5.2, -0.4], [4.8, 2.4], [3.6, 4.2],
    'C', [1, 5], [-1.6, 5], [-3.8, 4],
    'C', [-5, 1.8], [-5.2, -1], [-4, -3.6],
    'Z',
  ]);
  l.add(fill(knot, ribbon.face));
  if (b.detail > 0) {
    l.add(fill(knot, l.linear([[0, ribbon.light, 0.75], [0.45, ribbon.light, 0], [1, ribbon.deep, 0.6]], q(-2, -4.6), q(1.6, 5))));
    l.add(stroke(pathIn(q, ['M', [-3, -2.8], 'C', [-1, -3.6], [1.4, -3.5], [3.2, -2.4]]), ribbon.light, b.detail === 2 ? 1 : 1.4, sop(0.75)));
  }
  if (b.detail === 2) {
    const creases = pathIn(q, [
      'M', [-2.6, -3], 'C', [-3.2, -0.6], [-3, 1.8], [-2.2, 4],
      'M', [2.4, -3], 'C', [3, -0.4], [2.6, 2], [1.8, 4.2],
      'M', [-0.2, 0.6], 'C', [0.2, 2], [0.4, 3.2], [0.2, 4.4],
    ]);
    l.add(stroke(creases, ribbon.deep, 0.5, sop(0.45)));
  }
  return boxOf([q(-6, -6), q(6, 6)], 1);
}

// ─────────────────────────────────────────────────────────────── the tag

/** Where the tag hangs from: tied at an edge of the tie on the lid's rim, dangling over the wall below. */
const tagOf = (lines: Lines): { hole: Pt; at: Pt } => {
  // a satin bow's left tail falls over the rim left of the ribbon, so its card hangs on the right
  const right = lines.half > 2;
  const hole = LID_FRONT(lines.x + LW / 2 + (right ? 1 : -1) * (lines.half + 0.6), SEAM + 3);
  return { hole, at: add(hole, right ? 4 : -4.5, 11) };
};

/** The Newroz flame, `r` high from its middle, for a season's gift. */
function flame(l: Layer, b: Brush, centre: Pt, r: number): void {
  flameOn(l, b, frameAt(centre), r);
}

/** The flame on a frame centred at its middle, y down, so it can lie on a stamp or a wall as well. */
function flameOn(l: Layer, b: Brush, f: Plane, r: number): void {
  const tone = C.flame;
  const k = (x: number, y: number): readonly [number, number] => [x * r, y * r];
  l.add(fill(pathIn(f, ['M', k(0, 1), 'C', k(-1.1, 1), k(-1.05, -0.2), k(-0.35, -1.3), 'C', k(-0.3, -0.5), k(0.1, -0.6), k(0.15, -1.05), 'C', k(0.85, -0.45), k(1.1, 1), k(0, 1), 'Z']), tone.face));
  if (b.detail > 0) l.add(fill(pathIn(f, ['M', k(0, 1), 'C', k(-0.6, 1), k(-0.55, 0.1), k(-0.1, -0.35), 'C', k(0.1, 0.05), k(0.6, 0.3), k(0, 1), 'Z']), tone.light));
}

/** A pomegranate, `r` round, its crown of points on top, in `tone`. */
function pomegranate(l: Layer, b: Brush, [cx, cy]: Pt, r: number, tone: GiftBoxTone): void {
  const fruit = `M${n(cx)} ${n(cy - r)}C${n(cx + r * 0.75)} ${n(cy - r)} ${n(cx + r)} ${n(cy - r * 0.4)} ${n(cx + r)} ${n(cy + r * 0.15)}C${n(cx + r)} ${n(cy + r * 0.8)} ${n(cx + r * 0.5)} ${n(cy + r)} ${n(cx)} ${n(cy + r)}C${n(cx - r * 0.5)} ${n(cy + r)} ${n(cx - r)} ${n(cy + r * 0.8)} ${n(cx - r)} ${n(cy + r * 0.15)}C${n(cx - r)} ${n(cy - r * 0.4)} ${n(cx - r * 0.75)} ${n(cy - r)} ${n(cx)} ${n(cy - r)}Z`;
  const crown = poly([
    [cx - r * 0.42, cy - r * 0.86],
    [cx - r * 0.5, cy - r * 1.42],
    [cx - r * 0.18, cy - r * 1.12],
    [cx, cy - r * 1.5],
    [cx + r * 0.18, cy - r * 1.12],
    [cx + r * 0.5, cy - r * 1.42],
    [cx + r * 0.42, cy - r * 0.86],
  ]);
  l.add(fill(crown, tone.shade));
  l.add(fill(fruit, tone.face));
  if (b.detail === 0) return;
  l.add(fill(fruit, l.linear([[0, tone.light, 0.8], [0.5, tone.light, 0], [1, tone.deep, 0.45]], [cx - r * 0.7, cy - r * 0.7], [cx + r * 0.7, cy + r])));
}

/** A string from the hole on the tie down to the tag's own hole, looped once round the tie. */
function hang(l: Layer, b: Brush, hole: Pt, to: Pt, tone: GiftBoxTone, width: number): void {
  const w = b.detail === 0 ? Math.max(1.3, width) : width;
  l.add(stroke(`M${p(add(hole, 1.4, -1.6))}Q${p(add(hole, -1.6, -1.2))} ${p(hole)}Q${p(add(mid(hole, to), 1.2, 0))} ${p(to)}`, tone.shade, w));
  if (b.detail === 2) l.add(stroke(`M${p(add(hole, 1.4, -1.6))}Q${p(add(hole, -1.6, -1.2))} ${p(hole)}`, tone.light, w * 0.4, sop(0.7)));
}

/**
 * The tag on its string, and on a season's gift a Newroz flame on it. A box without a tag keeps the layer, empty and
 * a dot wide at the tag's hole, so every tier has the same layers to move.
 */
function tagLayer(l: Layer, b: Brush, limited: boolean): GiftBoxBox {
  const lines = linesOf(b.wrap);
  const { hole, at: c } = tagOf(lines);
  const tag = b.wrap.tag;
  if (!tag) return boxOf([hole], 0.5);
  const tone = tag.tone;
  const s = b.detail === 0 ? 1.25 : 1;
  const pts: Pt[] = [add(hole, 2.4, -3)];
  if (tag.kind === 'kraft') {
    // a small kraft luggage tag, its corners clipped at the top, a ring glued round its hole
    const f = frameAt(add(c, 0, 1), -7);
    const at2 = (x: number, y: number): Pt => f(x * s, y * s);
    const ringAt = at2(0, -3.7);
    hang(l, b, hole, ringAt, C.twine, 0.7);
    const shape = [at2(-2.1, -6), at2(2.1, -6), at2(4, -4.1), at2(4, 5.4), at2(3.4, 6), at2(-3.4, 6), at2(-4, 5.4), at2(-4, -4.1)];
    l.add(fill(poly(shape.map((q) => add(q, 0.5, 0.8))), C.card.deep, op(0.25)));
    l.add(fill(poly(shape), tone.face));
    if (b.detail > 0) l.add(fill(poly(shape), l.linear([[0, tone.light, 0.6], [0.5, tone.light, 0], [1, tone.deep, 0.35]], at2(-4, -6), at2(4, 6))));
    l.add(fill(smooth(roundIn(frameAt(ringAt), 1.45 * s, 12)), C.cream.shade));
    l.add(fill(smooth(roundIn(frameAt(ringAt), 0.6 * s, 8)), tone.deep));
    if (limited) flame(l, b, at2(0, 1.6), 2.8 * s);
    else if (b.detail === 2) l.add(stroke(line([at2(-2.6, 1), at2(2.6, 1)]) + line([at2(-2.6, 3), at2(1.6, 3)]), tone.deep, 0.45, sop(0.5)));
    pts.push(...shape);
  } else {
    // a red wax seal pressed over the end of a twine that hangs from the tie, the twine running on out under it
    const cs = add(c, -0.5, 1.5);
    const tail = sample([hole, add(hole, 1.6, 3), add(cs, 1.4, -4), cs, add(cs, -1.2, 4), add(cs, 0.6, 6), add(cs, 0.2, 9.4)], 0.8);
    cordAlong(l, b, tail, C.twine, undefined, b.cord * 0.8);
    frayed(l, b, tail, C.twine, b.cord * 0.8);
    hang(l, b, hole, hole, C.twine, b.cord * 0.6);
    const r = 5.4 * s;
    const f = frameAt(cs);
    const wobble = (i: number): number => [0, 0.35, -0.2, 0.3, 0.1, -0.3, 0.4, 0, -0.25, 0.3, 0.15, -0.2, 0.45, 0.05][i % 14]! * s;
    const blob = roundIn(f, r, 14, wobble);
    l.add(fill(smooth(blob.map((q) => add(q, 0.5, 0.9))), C.kraft.deep, op(0.3)));
    l.add(fill(smooth(blob), tone.face));
    if (b.detail > 0) {
      l.add(fill(smooth(blob), l.linear([[0, tone.light, 0.7], [0.45, tone.light, 0], [1, tone.deep, 0.55]], add(cs, -r, -r), add(cs, r, r))));
      // the pressed ring: its rim in shade toward the light, lit away from it, as a hollow is
      const ring = roundIn(f, r * 0.66, 18);
      l.add(fill(smooth(ring), tone.shade, op(0.55)));
      l.add(stroke(line(ring.slice(9, 15)), tone.deep, 0.7, sop(0.6)));
      l.add(stroke(line([...ring.slice(15), ...ring.slice(0, 7)]), tone.light, 0.6, sop(0.7)));
    }
    if (limited) flame(l, b, add(cs, 0, 0.3), 2.5 * s);
    else if (b.detail === 2) {
      // a small pomegranate pressed in, lit on its lower edge like the ring
      pomegranate(l, { ...b, detail: 1 }, add(cs, 0.35, 0.85), 1.6, { light: tone.light, face: tone.shade, shade: tone.deep, deep: tone.deep });
    }
    pts.push(...blob, add(cs, 2, 10));
  }
  return boxOf([hole, ...pts], 2);
}

// ─────────────────────────────────────────────────────────────── light passing over

/** The box's outline, shut, for the glint to stay inside. */
const SILHOUETTE = poly([LID_FRONT(0, H), LID_TOP(0, LD), LID_TOP(LW, LD), LID_SIDE(LD, SEAM), BODY_SIDE(D, SEAM), BODY_SIDE(D, 0), BODY_SIDE(0, 0), BODY_FRONT(0, 0), BODY_FRONT(0, SEAM), LID_FRONT(0, SEAM)]);
const SILHOUETTE_BOX: GiftBoxBox = boxOf([LID_FRONT(0, SEAM), LID_TOP(0, LD), LID_TOP(LW, LD), LID_SIDE(LD, SEAM), BODY_SIDE(0, 0), BODY_FRONT(0, 0)], 0);

/** A band of light across the box at `phase` (0 left of it, 1 past it): one frame of the glint, flat and pale. */
function glintLayer(l: Layer, phase: number): GiftBoxBox {
  const clip = l.clip(SILHOUETTE);
  const x = SILHOUETTE_BOX.x - 14 + phase * (SILHOUETTE_BOX.w + 28);
  const y = SILHOUETTE_BOX.y + SILHOUETTE_BOX.h / 2;
  const band = (dx: number, w: number): string => poly([[x + dx - w / 2 + 24, y - 60], [x + dx + w / 2 + 24, y - 60], [x + dx + w / 2 - 24, y + 60], [x + dx - w / 2 - 24, y + 60]]);
  l.add(`<g clip-path="url(#${clip})">${fill(band(0, 9), C.light.light, ' fill-opacity="0.5"')}${fill(band(9, 3), C.light.light, ' fill-opacity="0.4"')}</g>`);
  return SILHOUETTE_BOX;
}

/** Spark dashes over the bow, popping as it hops: short strokes fanned upward, and a few gold stars. */
function sparksLayer(l: Layer, knot: Pt): GiftBoxBox {
  const c = add(knot, 0, -10);
  const dashes: string[] = [];
  for (const deg of [-50, -18, 18, 50]) dashes.push(line([spoke(c, 18, deg), spoke(c, 25, deg)]));
  l.add(stroke(dashes.join(''), C.gold.face, 2.4));
  l.add(fill([sparkle(spoke(c, 30, -34), 3), sparkle(spoke(c, 31, 34), 2.4), sparkle(spoke(c, 27, 0), 2)].join(''), C.gold.light));
  return { x: c[0] - 34, y: c[1] - 36, w: 68, h: 24 };
}

// ─────────────────────────────────────────────────────────────── the drawing

/** The box round some points, grown by `pad`. */
function boxOf(pts: readonly Pt[], pad: number): GiftBoxBox {
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  const x = Math.floor((Math.min(...xs) - pad) * 10) / 10;
  const y = Math.floor((Math.min(...ys) - pad) * 10) / 10;
  return { x, y, w: Math.ceil((Math.max(...xs) + pad - x) * 10) / 10, h: Math.ceil((Math.max(...ys) + pad - y) * 10) / 10 };
}

const isTier = (tier: unknown): tier is GiftTier => tier === 'common' || tier === 'rare' || tier === 'legendary' || tier === 'grand';

/** A cord's width at each detail, from the tiny box up: always at least a pixel and a half at 34 pixels across. */
const CORD_WIDTH: Readonly<Record<Tie, readonly [number, number, number]>> = {
  twine: [2.4, 1.6, 1.15],
  jute: [2.6, 2.2, 2],
  rope: [3, 2.7, 2.5],
  satin: [2.4, 1.8, 1.4],
};

function brush(tier: GiftTier, size: number): Brush {
  const detail = detailOf(size);
  const wrap = GIFT_BOX_WRAPS[tier];
  return { wrap, detail, cord: CORD_WIDTH[wrap.tie][detail] };
}

/** One layer, drawn with its own ids. */
function layer(id: GiftBoxPart, prefix: string, draw: (l: Layer) => GiftBoxBox): GiftBoxLayer {
  const l = new Layer(`${prefix}${id}`);
  const box = draw(l);
  return { id, box, markup: l.markup() };
}

/** The bow's four parts for a tier: cord in loops and tails, or satin with two loops on each side. */
function bowParts(b: Brush, k: Pt): Pick<Record<GiftBoxPart, (l: Layer) => GiftBoxBox>, 'tailLeft' | 'tailRight' | 'loopLeft' | 'loopRight' | 'knot'> {
  if (b.wrap.tie !== 'satin') {
    const bow = CORD_BOWS[b.wrap.tie];
    return {
      tailLeft: (l) => cordTail(l, b, k, bow.tailLeft),
      tailRight: (l) => cordTail(l, b, k, bow.tailRight),
      loopLeft: (l) => cordLoop(l, b, k, 'loopLeft'),
      loopRight: (l) => cordLoop(l, b, k, 'loopRight'),
      knot: (l) => cordKnot(l, b, k),
    };
  }
  const loops = (l: Layer, set: readonly SatinLoop[]): GiftBoxBox => boxOf(set.flatMap((loop, i) => satinLoop(l, b, k, loop, i === 0)), 1);
  return {
    tailLeft: (l) => satinTail(l, b, k, SATIN_BOW.tailLeft),
    tailRight: (l) => satinTail(l, b, k, SATIN_BOW.tailRight),
    loopLeft: (l) => loops(l, SATIN_BOW.loopLeft),
    loopRight: (l) => loops(l, SATIN_BOW.loopRight),
    knot: (l) => satinKnot(l, b, k),
  };
}

/** The box at `tier` as layers a renderer stacks and moves; `size` is its display width. */
export function giftBoxDrawing(tier: GiftTier, opts: GiftBoxOptions = {}): GiftBoxDrawing {
  if (!isTier(tier)) throw new RangeError(`art: no gift box for tier ${String(tier)}`);
  const size = opts.size ?? 96;
  if (!Number.isFinite(size) || size <= 0) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const b = brush(tier, size);
  const limited = opts.limited ?? tier === 'legendary';
  const prefix = prefixFor(opts.idPrefix, 'giftbox', tier, b.detail, limited);
  const lines = linesOf(b.wrap);
  const knot = knotOf(lines);
  const draw: Record<GiftBoxPart, (l: Layer) => GiftBoxBox> = {
    shadow: shadowLayer,
    splash: splashLayer,
    body: (l) => bodyLayer(l, b, limited),
    ribbon: (l) => ribbonLayer(l, b),
    lidShade: (l) => lidShadeLayer(l, b),
    inside: (l) => insideLayer(l, b),
    light: lightLayer,
    lid: (l) => lidLayer(l, b),
    tag: (l) => tagLayer(l, b, limited),
    ...bowParts(b, knot),
    glint: (l) => glintLayer(l, 0.5),
    sparks: (l) => sparksLayer(l, knot),
  };
  const layers = Object.fromEntries(GIFT_BOX_PARTS.map((id) => [id, layer(id, prefix, draw[id])])) as Record<GiftBoxPart, GiftBoxLayer>;
  const tagHole = tagOf(lines).hole;
  const pivots: Record<GiftBoxPart, Pt> = {
    shadow: add(GROUND, 3, 7),
    splash: add(GROUND, 0, 8),
    body: GIFT_BOX_FOOT,
    ribbon: GIFT_BOX_FOOT,
    lidShade: GIFT_BOX_FOOT,
    inside: MOUTH,
    light: MOUTH,
    lid: LID_MIDDLE,
    tag: tagHole,
    tailLeft: knot,
    tailRight: knot,
    loopLeft: knot,
    loopRight: knot,
    knot,
    glint: MOUTH,
    sparks: add(knot, 0, -10),
  };
  return { tier, view: GIFT_BOX_VIEW, pivots, layers };
}

/** The glint at `phase` (0–1) as its own layer; renderers step through phases. */
export function giftBoxGlint(phase: number, opts: { idPrefix?: string } = {}): GiftBoxLayer {
  if (!Number.isFinite(phase) || phase < 0 || phase > 1) throw new RangeError(`art: phase must be 0–1, got ${String(phase)}`);
  const prefix = prefixFor(opts.idPrefix, 'giftboxglint', n2(phase));
  return layer('glint', prefix, (l) => glintLayer(l, phase));
}

/** A layer as a standalone picture with its box as viewBox, for renderers that stack layers themselves. */
export function giftBoxLayerSvg(l: GiftBoxLayer): string {
  const { x, y, w, h } = l.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">${l.markup}</svg>`;
}

/** The layers the shut box shows. */
export const GIFT_BOX_SHUT: readonly GiftBoxPart[] = ['shadow', 'body', 'ribbon', 'lidShade', 'lid', 'tag', 'tailLeft', 'tailRight', 'loopLeft', 'loopRight', 'knot'];

/**
 * The whole box in one picture on the 120 × 120 canvas, each layer in a group named by `data-part` so a page can move
 * the groups; `allLayers` includes the open box's parts and the effects too, for a page that shows them itself.
 */
export function giftBoxSvg(opts: GiftBoxSvgOptions): string {
  const { tier, allLayers = false } = opts;
  const drawing = giftBoxDrawing(tier, opts);
  const size = opts.size ?? 96;
  const shown = allLayers ? GIFT_BOX_PARTS : GIFT_BOX_SHUT;
  const t = `${prefixFor(opts.idPrefix, 'giftbox', tier, detailOf(size), opts.limited ?? tier === 'legendary')}t`;
  const groups = shown.map((id) => `<g data-part="${id}">${drawing.layers[id].markup}</g>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}" role="img" aria-labelledby="${t}">` +
    `<title id="${t}">${escapeXml(opts.title ?? 'Gift')}</title>${groups}</svg>`
  );
}
