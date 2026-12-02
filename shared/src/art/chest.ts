/**
 * The quest reward chest in three tiers, drawn alike by both apps: a chunky sandûq with a barrel lid, built as a solid
 * in three dimensions and projected, so every plank, band and rivet keeps one perspective and one key light from the
 * upper left. Unlike the flat house style it is shaded in volume, as a treasure chest in a game is. A common chest is
 * weathered oak in iron, a rare one amber wood in brass with a kilim strap, an epic one pomegranate lacquer in gold
 * with a kilim strap and a garnet. Open, the light is born inside it: the heaped gold glows, a column of light rises
 * out of the mouth, and it lights the lid's underside and the rim; nothing lights the chest from the side.
 *
 * It is built as layers with stable ids, back to front, because the renderers animate them (the lid, the light at its
 * seam, the light inside and the column out of it, the hasp's glint, the thrown gold, and the glints and motes round
 * an open chest); each layer is self-contained markup on the one 120 × 120 canvas, and `chestSvg` is the whole picture.
 */
import type { ChestTier } from '../quests.js';
import { rad } from './geometry.js';
import { CANVAS, escapeXml, linearAt, mix, n, n2, prefixFor, radialAt, seeded, type Pt, type Stop } from './svg.js';

export type { ChestTier } from '../quests.js';

/** The layers, back to front. */
export const CHEST_LAYERS = ['shadow', 'bloom', 'lidOpen', 'rays', 'body', 'light', 'lock', 'glint', 'lid', 'seam', 'sparkle'] as const;
export type ChestPartId = (typeof CHEST_LAYERS)[number];
/** A layer's id: one of the drawing's parts, or one of the glints and motes drawn on their own (`chestTwinkle`, `chestMote`). */
export type ChestLayerId = ChestPartId | 'twinkle' | 'mote';

/** A box in the drawing's units. */
export interface ChestBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One layer: its markup (defs and shapes, no `<svg>`) and the box round everything it draws. */
export interface ChestLayer {
  id: ChestLayerId;
  box: ChestBox;
  markup: string;
}

export interface ChestDrawing {
  tier: ChestTier;
  /** The canvas every layer is drawn in. */
  view: ChestBox;
  /** The shut chest with its shadow, which renderers size by. */
  box: ChestBox;
  /** Where the lid turns: renderers move the shut lid (`chestLidPose`) and stand the open one up about it. */
  hinge: Pt;
  /** The middle of the chest's mouth, where the light comes out and the column of it grows from. */
  mouth: Pt;
  layers: Readonly<Record<ChestPartId, ChestLayer>>;
}

export interface ChestOptions {
  /** Display width of the shut chest in pixels; below `CHEST_SMALL` the fine detail is dropped. */
  size?: number;
  idPrefix?: string;
}

export interface ChestSvgOptions extends ChestOptions {
  tier: ChestTier;
  /** Draw it open: the lid thrown back and the light coming out. */
  open?: boolean;
  /** Every layer, for a page that shows and animates them itself; otherwise only what the shut or open chest shows. */
  allLayers?: boolean;
  /** The accessible label. */
  title?: string;
}

/** Below this width in pixels the grain, bevels and soft shading go and fewer nail heads stay; below `CHEST_TINY` the seams, nail heads and lozenges go too. */
export const CHEST_SMALL = 56;
export const CHEST_TINY = 30;

// ─────────────────────────────────────────────────────────────── colours

/** A material's tones from darkest to brightest; the key light picks between them by how squarely a face meets it. */
interface Ramp {
  deep: string;
  shade: string;
  face: string;
  light: string;
  high: string;
}
/** A wood: its tones, the dark of its seams and its grain, and the unlit inside of the box. */
interface Wood extends Ramp {
  line: string;
  grain: string;
  inside: string;
}
/** A metal: its tones, and how glossy it is, from matte iron (0) to polished gold (1). */
interface Metal extends Ramp {
  gloss: number;
}
/** A kilim strap: its ground, its lozenges and its edges, and the lozenges' eyes. */
interface Strap {
  ground: string;
  light: string;
  eye: string;
}

/** Oak weathered toward grey. */
const OAK: Wood = { deep: '#2a1d13', shade: '#5a432c', face: '#8b6c48', light: '#ae8d63', high: '#d2b68f', line: '#24180f', grain: '#5e4530', inside: '#2b1f15' };
/** The road's sandûq wood (path-land.ts), oiled so its grain shows. */
const AMBER: Wood = { deep: '#3a1c08', shade: '#7f451b', face: '#b86f35', light: '#d8904e', high: '#f4bd7d', line: '#3a1b07', grain: '#8a4b1f', inside: '#2f1707' };
/** Pomegranate lacquer, deep and glossy. */
const POMEGRANATE: Wood = { deep: '#32060f', shade: '#6d1224', face: '#a8233a', light: '#cd3d56', high: '#ff93a6', line: '#3a0711', grain: '#8a1a2f', inside: '#2c0610' };
/** Dark iron, a warm grey rather than blue, and matte. */
const IRON: Metal = { deep: '#1e1b19', shade: '#46413c', face: '#6f6963', light: '#9b948c', high: '#d4cdc5', gloss: 0.3 };
/** The road's brass (path-land.ts). */
const BRASS: Metal = { deep: '#563507', shade: '#a6741e', face: '#e2b24a', light: '#f6d47f', high: '#fff4cc', gloss: 0.65 };
/** The badges' sun gold (palette.ts), polished. */
const GOLD: Metal = { deep: '#6b3500', shade: '#cf7a06', face: '#ffbd1f', light: '#ffe06c', high: '#fffbea', gloss: 1 };
/** The road's kilim strap: madder with cream lozenges; the epic chest's is aubergine with gold ones. */
const MADDER_STRAP: Strap = { ground: '#b8323a', light: '#f3e1b5', eye: '#5a1a1f' };
const AUBERGINE_STRAP: Strap = { ground: '#4a1c2a', light: '#ffd24a', eye: '#a8233a' };
/** The garnet on the epic chest's hasp: a pomegranate seed. */
const GARNET = { face: '#c8243f', light: '#ff8aa0', high: '#ffe6ec', deep: '#5e0a1d' };
/** The light inside: white at its heart, warming to gold and amber as it fades. */
const LIGHT = { hot: '#ffffff', core: '#fff6d2', glow: '#ffd766', far: '#ffb43a', ember: '#ff9a24' };
/** The gold heaped in an open chest and thrown out of it. */
const COIN: Ramp = { deep: '#7a4405', shade: '#cf8410', face: '#ffc53a', light: '#ffe68a', high: '#fffbe2' };

interface Tint {
  wood: Wood;
  metal: Metal;
  /** The kilim strap over the lid and down the front; a common chest has a plain iron band instead. */
  strap: Strap | null;
  /** The lid's lining, seen when it is thrown back. */
  lining: string;
  gem: boolean;
  /** A lacquered chest shines where the light glances off it; an oiled one shows its grain instead. */
  lacquer: boolean;
  /** How strongly a shut chest glows at its seam while it waits: a common chest only as the lid knocks. */
  seam: number;
}

export const CHEST_TINTS: Readonly<Record<ChestTier, Tint>> = {
  common: { wood: OAK, metal: IRON, strap: null, lining: OAK.inside, gem: false, lacquer: false, seam: 0.45 },
  rare: { wood: AMBER, metal: BRASS, strap: MADDER_STRAP, lining: '#8e2630', gem: false, lacquer: false, seam: 0.85 },
  epic: { wood: POMEGRANATE, metal: GOLD, strap: AUBERGINE_STRAP, lining: '#4f0c1d', gem: true, lacquer: true, seam: 1 },
};

// ─────────────────────────────────────────────────────────────── the solid

/** A point or direction in the chest's own units: x left to right, y up from the ground, z front to back. */
type V3 = readonly [number, number, number];

/** The box: its width, depth and height, the ground at 0 and the middle of its footprint at the origin. */
const W = 66;
const D = 42;
const H = 31;
const X0 = -W / 2;
const X1 = W / 2;
const Z0 = -D / 2;
const Z1 = D / 2;
/** How far the bands stand proud of the planks and the corner posts further still, and the walls' thickness. */
const BAND = 1.6;
const POST = 2.5;
const WALL = 3.2;
/** The heights of the bands round the foot and the top of the box, and the posts' width on each face. */
const BASE_H = 5.5;
const TOP_H = 5.5;
const POST_W = 7;
/** The planks between the bands, and the floor inside. */
const PLANK_SEAMS = [BASE_H + (H - TOP_H - BASE_H) / 2];
const FLOOR = 3;
/**
 * The lid: a metal lip `LIP` high flush with the top band, then a barrel of `PLANKS` flat boards rising `RISE`; its
 * shell is `SHELL` thick. The bands over its ends are `END_W` wide and stand `END_OUT` proud of the boards.
 */
const LIP = 4.5;
const RISE = 21;
const PLANKS = 5;
const SHELL = 3.6;
const LR = D / 2 + BAND;
const LX0 = X0 - BAND;
const LX1 = X1 + BAND;
const END_W = 8.5;
const END_OUT = 2.2;
/** The kilim strap's (or the common chest's middle band's) half-width. */
const STRAP_HW = 6.5;
const BAND_HW = 3.4;
/** How far the open lid is thrown back past upright, in degrees from shut. */
const OPEN_DEG = 104;

/** The view: turned so the right end shows, looking down on it, with a little perspective. */
const YAW = rad(29);
const PITCH = rad(23);
const FOCAL = 330;
/** Where the middle of the footprint lands on the canvas. */
const ORIGIN: Pt = [57, 95];
const [CYAW, SYAW] = [Math.cos(YAW), Math.sin(YAW)];
const [CPITCH, SPITCH] = [Math.cos(PITCH), Math.sin(PITCH)];

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** A point or direction turned into the viewer's axes: x right, y up, z away. */
function turn([x, y, z]: V3): V3 {
  const x1 = x * CYAW + z * SYAW;
  const z1 = -x * SYAW + z * CYAW;
  return [x1, y * CPITCH + z1 * SPITCH, -y * SPITCH + z1 * CPITCH];
}
/** How much nearer things are drawn larger at a point. */
const nearness = (q: V3): number => FOCAL / (FOCAL + turn(q)[2]);
/** Where a point of the solid lands on the canvas. */
function at(q: V3): Pt {
  const [x, y] = turn(q);
  const k = nearness(q);
  return [ORIGIN[0] + x * k, ORIGIN[1] - y * k];
}

/** The key light, from the upper left and a little in front, in the viewer's axes. */
const KEY: V3 = unit([-0.48, 0.66, -0.58]);
const TO_EYE: V3 = [0, 0, -1];
const SHINE: V3 = unit(plus(KEY, TO_EYE));
const AMBIENT = 0.2;
/** How brightly a face turned to `normal` is lit, from 0.2 in its own shade to 1 square to the key light. */
const valueOf = (normal: V3): number => AMBIENT + (1 - AMBIENT) * Math.max(0, dot(unit(turn(normal)), KEY));
/** How strongly the key light glances off a face toward the viewer, 0 to 1. */
const shineOf = (normal: V3, sharp: number): number => Math.max(0, dot(unit(turn(normal)), SHINE)) ** sharp;

/** A material's tone at a brightness from 0 to 1. */
function tone(r: Ramp, v: number): string {
  const ramp: readonly (readonly [number, string])[] = [
    [0, r.deep],
    [0.3, r.shade],
    [0.56, r.face],
    [0.8, r.light],
    [1, r.high],
  ];
  const x = Math.min(1, Math.max(0, v));
  for (let i = 1; i < ramp.length; i++) {
    const [a, ca] = ramp[i - 1] as readonly [number, string];
    const [b, cb] = ramp[i] as readonly [number, string];
    if (x <= b) return mix(ca, cb, (x - a) / (b - a));
  }
  return r.high;
}
/** A strap's ground as a material, so it shades like the wood round it. */
const strapRamp = (s: Strap): Ramp => ({
  deep: mix(s.ground, '#000000', 0.75),
  shade: mix(s.ground, '#000000', 0.42),
  face: s.ground,
  light: mix(s.ground, '#ffffff', 0.2),
  high: mix(s.ground, '#ffffff', 0.45),
});

const FRONT_N: V3 = [0, 0, -1];
const RIGHT_N: V3 = [1, 0, 0];
const UP_N: V3 = [0, 1, 0];

/** A point of the front face, `out` proud of the planks. */
const front = (x: number, y: number, out = 0): V3 => [x, y, Z0 - out];
/** A point of the right end, `out` proud of the planks. */
const side = (z: number, y: number, out = 0): V3 => [X1 + out, y, z];
/** A rectangle on the front face, or on the right end, as corners. */
const frontRect = (x0: number, x1: number, y0: number, y1: number, out = 0): V3[] => [front(x0, y0, out), front(x1, y0, out), front(x1, y1, out), front(x0, y1, out)];
const sideRect = (z0: number, z1: number, y0: number, y1: number, out = 0): V3[] => [side(z0, y0, out), side(z1, y0, out), side(z1, y1, out), side(z0, y1, out)];
/** A level rectangle at height `y`. */
const level = (x0: number, x1: number, z0: number, z1: number, y: number): V3[] => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];

/** A point on the lid's barrel at `x`, `theta` round from its front foot (0) over the top to its back foot (π), `out` beyond its boards. */
function barrel(x: number, theta: number, out = 0): V3 {
  return [x, H + LIP + (RISE + out) * Math.sin(theta), -(LR + out) * Math.cos(theta)];
}
/** Where each board of the barrel starts and ends, as angles. */
const BOARDS: readonly number[] = Array.from({ length: PLANKS + 1 }, (_, i) => (i * Math.PI) / PLANKS);
/** The outward normal of the board between two angles. */
function boardNormal(a: number, b: number): V3 {
  const [, ya, za] = barrel(0, a);
  const [, yb, zb] = barrel(0, b);
  return unit([0, zb - za, -(yb - ya)]);
}
/** The lid's end at `x` as an outline: up its lip, round the barrel and down the back. */
function lidEnd(x: number, out = 0, inset = 0): V3[] {
  const pts: V3[] = [[x, H + inset, -(LR + out - inset)]];
  for (const theta of BOARDS) {
    const [, y, z] = barrel(x, theta, out - inset);
    pts.push([x, y, z]);
  }
  pts.push([x, H + inset, LR + out - inset]);
  return pts;
}

/** A lid point thrown back by `deg` about the hinge along the box's back top edge. */
function swing([x, y, z]: V3, deg: number): V3 {
  const a = rad(deg);
  const dy = y - H;
  const dz = z - LR;
  return [x, H + dy * Math.cos(a) - dz * Math.sin(a), LR + dy * Math.sin(a) + dz * Math.cos(a)];
}
/** A lid direction thrown back with it. */
function swingDir([x, y, z]: V3, deg: number): V3 {
  const a = rad(deg);
  return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const roundPt = (q: Pt): Pt => [round1(q[0]), round1(q[1])];

/** The hinge's middle, the mouth's middle (the opening at the rim) and the point the chest stands on, on the canvas. */
const HINGE: Pt = roundPt(at([0, H, LR]));
const MOUTH: Pt = roundPt(at([0, H, 0]));
/** The opening's inner corners at the rim: front left, front right, back right, back left. */
const INNER: readonly V3[] = level(X0 + WALL, X1 - WALL, Z0 + WALL, Z1 - WALL, H);

/** The canvas, and the shut chest's box in it, from the lid's top to its shadow. */
export const CHEST_VIEW: ChestBox = { x: 0, y: 0, w: CANVAS, h: CANVAS };
export const CHEST_BOX: ChestBox = { x: 8, y: 22, w: 104, h: 92 };

// ─────────────────────────────────────────────────────────────── a layer

/** How much is drawn: 0 the tiny chest, 1 the small one, 2 the whole. */
type Detail = 0 | 1 | 2;
const detailOf = (size: number): Detail => (size < CHEST_TINY ? 0 : size < CHEST_SMALL ? 1 : 2);

const p = ([x, y]: Pt): string => `${n(x)} ${n(y)}`;
const poly = (pts: readonly Pt[]): string => `M${pts.map(p).join('L')}Z`;
const line = (pts: readonly Pt[]): string => `M${pts.map(p).join('L')}`;
const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
/** A smooth closed outline through points, as cubic curves. */
function smooth(pts: readonly Pt[], closed = true): string {
  const count = pts.length;
  const get = (i: number): Pt => (closed ? (pts[(i + count) % count] as Pt) : (pts[Math.max(0, Math.min(count - 1, i))] as Pt));
  let d = `M${p(get(0))}`;
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [a, b, c, e] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${p(c)}`;
  }
  return closed ? `${d}Z` : d;
}

/**
 * A layer being built: its own ids, defs and shapes, and the bounds of what it draws. A layer that is not `rich` is
 * drawn small, so its faces are flat tones and the bevels and soft shading are left out.
 */
class Layer {
  private readonly defs: string[] = [];
  private readonly body: string[] = [];
  private count = 0;
  private bounds = [Infinity, Infinity, -Infinity, -Infinity];
  constructor(
    private readonly prefix: string,
    readonly rich = true,
  ) {}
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
  /** Notes points the layer draws, so its box takes them in. */
  seen(pts: readonly Pt[], pad = 0): void {
    const b = this.bounds;
    for (const [x, y] of pts) {
      b[0] = Math.min(b[0] as number, x - pad);
      b[1] = Math.min(b[1] as number, y - pad);
      b[2] = Math.max(b[2] as number, x + pad);
      b[3] = Math.max(b[3] as number, y + pad);
    }
  }
  /** The box round everything noted, a little room left at its edges. */
  box(pad = 1): ChestBox {
    const [x0, y0, x1, y1] = this.bounds as [number, number, number, number];
    const x = Math.floor(x0 - pad);
    const y = Math.floor(y0 - pad);
    return { x, y, w: Math.ceil(x1 + pad) - x, h: Math.ceil(y1 + pad) - y };
  }
  clip(d: string, evenodd = false): string {
    const id = this.id('c');
    this.def(`<clipPath id="${id}"><path d="${d}"${evenodd ? ' clip-rule="evenodd"' : ''}/></clipPath>`);
    return id;
  }
  linear(stops: readonly Stop[], a: Pt, b: Pt): string {
    const id = this.id('l');
    this.def(linearAt(id, stops, a[0], a[1], b[0], b[1]));
    return `url(#${id})`;
  }
  radial(stops: readonly Stop[], c: Pt, r: number): string {
    const id = this.id('r');
    this.def(radialAt(id, stops, c[0], c[1], r));
    return `url(#${id})`;
  }
  /** A radial gradient stretched to an ellipse turned by `deg`, for light lying along a slanted edge. */
  oval(stops: readonly Stop[], c: Pt, rx: number, ry: number, deg = 0, focus?: Pt): string {
    const id = this.id('o');
    const f = focus ? ` fx="${n(focus[0])}" fy="${n(focus[1])}"` : '';
    this.def(
      `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n(c[0])}" cy="${n(c[1])}" r="${n(rx)}"${f} ` +
        `gradientTransform="translate(${n(c[0])} ${n(c[1])}) rotate(${n(deg)}) scale(1 ${n2(ry / rx)}) translate(${n(-c[0])} ${n(-c[1])})">` +
        stops.map(([o, col, a = 1]) => `<stop offset="${n2(o)}" stop-color="${col}"${a === 1 ? '' : ` stop-opacity="${n2(a)}"`}/>`).join('') +
        '</radialGradient>',
    );
    return `url(#${id})`;
  }
  markup(): string {
    return (this.defs.length > 0 ? `<defs>${this.defs.join('')}</defs>` : '') + this.body.join('');
  }
}

interface Brush {
  tint: Tint;
  detail: Detail;
}

const fill = (d: string, colour: string, more = ''): string => `<path d="${d}" fill="${colour}"${more}/>`;
const stroke = (d: string, colour: string, width: number, more = ''): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n2(width)}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const alpha = (a: number): string => ` fill-opacity="${n2(a)}"`;
const strokeAlpha = (a: number): string => ` stroke-opacity="${n2(a)}"`;

/** The corners of a shape's bounds a gradient runs between: from its upper left, toward the light, to its lower right. */
function across(s: readonly Pt[]): [Pt, Pt] {
  const xs = s.map((q) => q[0]);
  const ys = s.map((q) => q[1]);
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}

/**
 * A flat face in its material as the key light finds it, a step lighter toward the light and darker away; `lift`
 * brightens or darkens it from what its turn gives, for boards that differ a little one from the next.
 */
function lay(l: Layer, pts: readonly V3[], ramp: Ramp, normal: V3, swingBy = 0.08, lift = 0): void {
  const s = pts.map(at);
  l.seen(s);
  const v = valueOf(normal) + lift;
  const [a, b] = across(s);
  l.add(fill(poly(s), swingBy === 0 || !l.rich ? tone(ramp, v) : l.linear([[0, tone(ramp, v + swingBy)], [1, tone(ramp, v - swingBy)]], a, b)));
}
/** A flat face in one tone. */
function flat(l: Layer, pts: readonly V3[], colour: string, more = ''): void {
  const s = pts.map(at);
  l.seen(s);
  l.add(fill(poly(s), colour, more));
}
/** A soft dark falling off a face from one edge, where another part shades it: `from` is the edge, `to` where it has faded. */
function shadeFrom(l: Layer, pts: readonly V3[], from: V3, to: V3, strength: number, colour = '#000000'): void {
  if (!l.rich) return;
  const s = pts.map(at);
  l.add(fill(poly(s), l.linear([[0, colour, strength], [1, colour, 0]], at(from), at(to))));
}

/**
 * A bevel along a metal face's edge: a narrow strip from `a0`–`a1` (the edge) in to `b0`–`b1`, lighter where it turns
 * toward the light and darker where it turns away, so a flat band reads as forged and rounded.
 */
function bevel(l: Layer, a0: V3, a1: V3, b0: V3, b1: V3, metal: Metal, v: number): void {
  if (!l.rich) return;
  l.add(fill(poly([a0, a1, b1, b0].map(at)), tone(metal, v)));
}

/**
 * Domed nail heads at points of the solid on a face turned to `normal`: a shadow falling down and right, the head, its
 * lit shoulder and a spark of light. All of one kind go in one path, which is safe as nail heads never overlap.
 */
function rivets(l: Layer, pts: readonly V3[], normal: V3, metal: Metal, r: number): void {
  if (pts.length === 0) return;
  const heads = pts.map((q) => {
    const c = at(plus(q, normal, 0.5));
    return { c, r: r * nearness(q) };
  });
  l.seen(heads.map((h) => h.c), r + 1);
  const v = valueOf(normal);
  l.add(fill(heads.map(({ c, r: k }) => ellipse(c[0] + k * 0.35, c[1] + k * 0.45, k * 1.05, k * 1.05)).join(''), metal.deep, alpha(0.55)));
  l.add(fill(heads.map(({ c, r: k }) => ellipse(c[0], c[1], k, k)).join(''), tone(metal, v - 0.22)));
  l.add(fill(heads.map(({ c, r: k }) => ellipse(c[0] - k * 0.18, c[1] - k * 0.2, k * 0.72, k * 0.72)).join(''), tone(metal, v + 0.12)));
  l.add(fill(heads.map(({ c, r: k }) => ellipse(c[0] - k * 0.34, c[1] - k * 0.38, k * 0.3, k * 0.26)).join(''), metal.high, alpha(0.55 + metal.gloss * 0.45)));
}

/**
 * Grain along a board: a few long, slightly wavering lines, seeded so the drawing is the same each time. `point(s, t)`
 * maps a share along the board and a share across it to the solid.
 */
function grain(l: Layer, name: string, point: (s: number, t: number) => V3, colour: string, opacity: number, lines = 3): void {
  const rand = seeded(name);
  const paths: string[] = [];
  for (let i = 0; i < lines; i++) {
    const t = 0.18 + (0.64 * (i + rand() * 0.6)) / lines;
    const s0 = rand() * 0.25;
    const s1 = 0.55 + rand() * 0.45;
    const wave = 0.015 + rand() * 0.03;
    const phase = rand() * 6;
    const pts: Pt[] = [];
    for (let k = 0; k <= 6; k++) {
      const s = s0 + ((s1 - s0) * k) / 6;
      pts.push(at(point(s, t + Math.sin(phase + s * 9) * wave)));
    }
    paths.push(smooth(pts, false));
  }
  l.add(stroke(paths.join(''), colour, 0.42, strokeAlpha(opacity)));
}

/** A kilim lozenge lying on a face: a diamond with its eye, `u` along the strap and `v` across it, both unit lengths of the solid. */
function lozenge(c: V3, u: V3, v: V3, size: number): { gem: string; eye: string } {
  const diamond = (k: number): string => poly([at(plus(c, u, -k * 0.62)), at(plus(c, v, k * 0.5)), at(plus(c, u, k * 0.62)), at(plus(c, v, -k * 0.5))]);
  return { gem: diamond(size), eye: diamond(size * 0.42) };
}

// ─────────────────────────────────────────────────────────────── the shadow

function shadowLayer(l: Layer): ChestBox {
  // The pool falls a little right and back of the chest, away from the light, and darkens tight under its foot.
  const c = at([5, 0, 6]);
  const slant = (Math.atan2(at([X1, 0, Z0])[1] - at([X0, 0, Z0])[1], at([X1, 0, Z0])[0] - at([X0, 0, Z0])[0]) * 180) / Math.PI;
  const wide = l.oval(
    [
      [0, '#000000', 0.34],
      [0.55, '#000000', 0.16],
      [1, '#000000', 0],
    ],
    c,
    58,
    15,
    slant,
  );
  l.add(`<ellipse cx="${n(c[0])}" cy="${n(c[1])}" rx="58" ry="15" transform="rotate(${n(slant)} ${n(c[0])} ${n(c[1])})" fill="${wide}"/>`);
  // The dark where the foot meets the ground, a hair wider than the foot.
  const foot = level(X0 - BAND - 2.5, X1 + BAND + 2.5, Z0 - BAND - 2.5, Z1 + BAND + 2.5, 0).map(at);
  const fc = at([0, 0, 0]);
  const tight = l.oval(
    [
      [0, '#000000', 0.5],
      [0.62, '#000000', 0.42],
      [1, '#000000', 0],
    ],
    fc,
    46,
    13,
    slant,
  );
  l.add(fill(smooth(foot), tight));
  l.seen([
    [c[0] - 58, c[1] - 21],
    [c[0] + 58, c[1] + 21],
  ]);
  return l.box(0);
}

// ─────────────────────────────────────────────────────────────── the box

/** The inside, seen once the lid is up: the far wall and the left one, and the floor, dark until the gold glows. */
function insideOf(l: Layer, b: Brush): void {
  const { wood } = b.tint;
  const [fl, , br, bl] = INNER as [V3, V3, V3, V3];
  const floor = level(X0 + WALL, X1 - WALL, Z0 + WALL, Z1 - WALL, FLOOR);
  flat(l, floor, wood.deep);
  // The far wall's inside faces us, the left one's faces right; both catch a little of the key light at their tops.
  const backWall: V3[] = [[X0 + WALL, FLOOR, Z1 - WALL], [X1 - WALL, FLOOR, Z1 - WALL], br, bl];
  const leftWall: V3[] = [[X0 + WALL, FLOOR, Z0 + WALL], [X0 + WALL, FLOOR, Z1 - WALL], bl, fl];
  const s = backWall.map(at);
  l.add(fill(poly(s), l.linear([[0, wood.inside], [1, mix(wood.inside, wood.shade, 0.55)]], at([0, FLOOR, Z1 - WALL]), at([0, H, Z1 - WALL]))));
  const t = leftWall.map(at);
  l.add(fill(poly(t), l.linear([[0, wood.deep], [1, mix(wood.inside, wood.shade, 0.35)]], at([X0 + WALL, FLOOR, 0]), at([X0 + WALL, H, 0]))));
  if (b.detail > 0) l.add(stroke(line([at([X0 + WALL, FLOOR, Z1 - WALL]), at(bl)]), wood.deep, 0.7, strokeAlpha(0.7)));
}

/** The rim round the mouth: the top band's ledge and the walls' tops, lit from above. */
function rimOf(l: Layer, b: Brush): void {
  const { wood, metal } = b.tint;
  const band = level(X0 - BAND, X1 + BAND, Z0 - BAND, Z1 + BAND, H).map(at);
  const outer = level(X0, X1, Z0, Z1, H).map(at);
  const inner = INNER.map(at);
  const v = valueOf(UP_N);
  l.add(fill(poly(band) + poly(outer), tone(metal, v - 0.05), ' fill-rule="evenodd"'));
  l.add(fill(poly(outer) + poly(inner), tone(wood, v - 0.06), ' fill-rule="evenodd"'));
  if (b.detail > 0) {
    // The rim's inner edge is worn pale, and its outer edge catches the light.
    l.add(stroke(line([inner[3] as Pt, inner[0] as Pt, inner[1] as Pt]), wood.high, 0.6, strokeAlpha(0.5)));
    l.add(stroke(line([band[3] as Pt, band[0] as Pt, band[1] as Pt]), metal.high, 0.6, strokeAlpha(0.7)));
  }
}

/** A horizontal band round the front and the right end, from `y0` to `y1`, `out` proud: its faces, lit top edge and dark foot. */
function bandRound(l: Layer, b: Brush, y0: number, y1: number, out: number, ledge: boolean): void {
  const { metal } = b.tint;
  const fx1 = X1 + out;
  const frontFace = [front(X0 - out, y0, out), front(fx1, y0, out), front(fx1, y1, out), front(X0 - out, y1, out)];
  const sideFace = [side(Z0 - out, y0, out), side(Z1 + out, y0, out), side(Z1 + out, y1, out), side(Z0 - out, y1, out)];
  lay(l, sideFace, metal, RIGHT_N, 0.06);
  lay(l, frontFace, metal, FRONT_N, 0.1);
  const [fv, sv] = [valueOf(FRONT_N), valueOf(RIGHT_N)];
  const lip = Math.min(1.3, (y1 - y0) * 0.24);
  bevel(l, front(X0 - out, y1, out), front(fx1, y1, out), front(X0 - out, y1 - lip, out), front(fx1, y1 - lip, out), metal, fv + 0.2);
  bevel(l, front(X0 - out, y0, out), front(fx1, y0, out), front(X0 - out, y0 + lip, out), front(fx1, y0 + lip, out), metal, fv - 0.2);
  bevel(l, side(Z0 - out, y1, out), side(Z1 + out, y1, out), side(Z0 - out, y1 - lip, out), side(Z1 + out, y1 - lip, out), metal, sv + 0.16);
  bevel(l, side(Z0 - out, y0, out), side(Z1 + out, y0, out), side(Z0 - out, y0 + lip, out), side(Z1 + out, y0 + lip, out), metal, sv - 0.1);
  if (ledge) {
    // The band's top, a narrow ledge round the planks.
    flat(l, [front(X0 - out, y1, out), front(fx1, y1, out), front(X1, y1, 0), front(X0, y1, 0)], tone(metal, valueOf(UP_N)));
    flat(l, [side(Z0 - out, y1, out), side(Z1 + out, y1, out), side(Z1, y1, 0), side(Z0, y1, 0)], tone(metal, valueOf(UP_N) - 0.04));
  }
  // A bevel: the top edge lit, the foot dark.
  const top = [at(front(X0 - out, y1 - 0.2, out)), at(front(fx1, y1 - 0.2, out)), at(side(Z1 + out, y1 - 0.2, out))];
  const foot = [at(front(X0 - out, y0 + 0.3, out)), at(front(fx1, y0 + 0.3, out)), at(side(Z1 + out, y0 + 0.3, out))];
  l.add(stroke(line(top), metal.high, 0.7, strokeAlpha(0.45 + metal.gloss * 0.4)));
  l.add(stroke(line(foot), metal.deep, 0.8, strokeAlpha(0.55)));
  // The corner where the front turns into the end catches the light.
  l.add(stroke(line([at(front(fx1, y0 + 0.4, out)), at(front(fx1, y1 - 0.4, out))]), metal.light, 0.6, strokeAlpha(0.8)));
  if (b.detail === 2 && metal.gloss > 0.5) {
    // A polished band carries a long streak of reflected light along its middle.
    const mid = (y0 + y1) / 2 + 0.6;
    l.add(stroke(line([at(front(X0 + 4, mid, out)), at(front(X1 - 12, mid, out))]), metal.high, 0.5, strokeAlpha(0.35 * metal.gloss)));
  }
}

/** The corner posts, standing proud of the planks with their thickness and bevels showing: front left, back right, and the near corner. */
function posts(l: Layer, b: Brush): void {
  const { metal } = b.tint;
  const out = POST;
  const top = H + 0.01;
  // Front left: its face, and its right edge standing off the planks.
  lay(l, [front(X0 - out, 0, out), front(X0 + POST_W, 0, out), front(X0 + POST_W, top, out), front(X0 - out, top, out)], metal, FRONT_N, 0.12, 0.04);
  flat(l, [front(X0 + POST_W, 0, out), front(X0 + POST_W, 0, 0), front(X0 + POST_W, top, 0), front(X0 + POST_W, top, out)], tone(metal, valueOf(RIGHT_N) - 0.05));
  // Back right, seen on the end: its face and its front edge.
  lay(l, [side(Z1 - POST_W, 0, out), side(Z1 + out, 0, out), side(Z1 + out, top, out), side(Z1 - POST_W, top, out)], metal, RIGHT_N, 0.06);
  flat(l, [side(Z1 - POST_W, 0, 0), side(Z1 - POST_W, 0, out), side(Z1 - POST_W, top, out), side(Z1 - POST_W, top, 0)], tone(metal, valueOf(FRONT_N) - 0.06));
  // Front right, wrapping the corner nearest us: the end's half, then the front's, and the lit corner between.
  lay(l, [side(Z0 - out, 0, out), side(Z0 + POST_W, 0, out), side(Z0 + POST_W, top, out), side(Z0 - out, top, out)], metal, RIGHT_N, 0.06);
  lay(l, [front(X1 - POST_W, 0, out), front(X1 + out, 0, out), front(X1 + out, top, out), front(X1 - POST_W, top, out)], metal, FRONT_N, 0.12, 0.04);
  // Bevels down the posts' edges: lit on the left, where the light comes from, dark on the right.
  const [fv, sv] = [valueOf(FRONT_N), valueOf(RIGHT_N)];
  const down = (x: number, k: number, v: number): void => bevel(l, front(x, 0, out), front(x, top, out), front(x + k, 0, out), front(x + k, top, out), metal, v);
  const downSide = (z: number, k: number, v: number): void => bevel(l, side(z, 0, out), side(z, top, out), side(z + k, 0, out), side(z + k, top, out), metal, v);
  down(X0 - out, 1.3, fv + 0.22);
  down(X0 + POST_W, -1.2, fv - 0.2);
  down(X1 - POST_W, 1.3, fv + 0.2);
  downSide(Z0 - out, 1.1, sv + 0.22);
  downSide(Z0 + POST_W, -1, sv - 0.08);
  downSide(Z1 - POST_W, 1.1, sv + 0.16);
  downSide(Z1 + out, -1, sv - 0.08);
  // The posts' tops, a sliver past the lid's lip.
  const capV = valueOf(UP_N);
  flat(l, [[X0 - out, top, Z0 - out], [X0 + POST_W, top, Z0 - out], [X0 + POST_W, top, Z0], [X0 - out, top, Z0]], tone(metal, capV));
  flat(l, [[X1 - POST_W, top, Z0 - out], [X1 + out, top, Z0 - out], [X1 + out, top, Z0 + POST_W], [X1, top, Z0 + POST_W], [X1, top, Z0], [X1 - POST_W, top, Z0]], tone(metal, capV));
  flat(l, [[X1, top, Z1 - POST_W], [X1 + out, top, Z1 - POST_W], [X1 + out, top, Z1 + out], [X1, top, Z1 + out]], tone(metal, capV - 0.04));
  // Lit edges: the left post's left edge and the near corner, both toward the light.
  const edge = (a: V3, c: V3, colour: string, width: number, op: number): void => l.add(stroke(line([at(a), at(c)]), colour, width, strokeAlpha(op)));
  edge(front(X0 - out + 0.3, 0.6, out), front(X0 - out + 0.3, top - 0.4, out), metal.high, 0.7, 0.55 + metal.gloss * 0.35);
  edge(front(X1 + out, 0.6, out), front(X1 + out, top - 0.4, out), metal.high, 0.8, 0.7 + metal.gloss * 0.3);
  edge(front(X0 - out, top, out), front(X0 + POST_W, top, out), metal.high, 0.6, 0.6);
  edge(front(X1 - POST_W, top, out), front(X1 + out, top, out), metal.high, 0.6, 0.6);
  if (b.detail === 2) {
    // Dents and scuffs, a few short lines catching the light.
    const rand = seeded(`posts${metal.face}`);
    const marks: string[] = [];
    for (const [x0, x1] of [
      [X0 - out, X0 + POST_W],
      [X1 - POST_W, X1 + out],
    ] as const) {
      for (let i = 0; i < 2; i++) {
        const x = x0 + 1.5 + rand() * (x1 - x0 - 3);
        const y = 6 + rand() * (H - 12);
        marks.push(line([at(front(x, y, out)), at(front(x + 1.4, y - 0.8, out))]));
      }
    }
    l.add(stroke(marks.join(''), metal.high, 0.45, strokeAlpha(0.5)));
  }
}

function bodyLayer(l: Layer, b: Brush): ChestBox {
  const { wood, metal, strap, lacquer } = b.tint;
  const top = H - TOP_H;
  insideOf(l, b);
  // The two walls we see: the end turned away from the light, the front square to it.
  lay(l, [side(Z0, 0), side(Z1, 0), side(Z1, H), side(Z0, H)], wood, RIGHT_N, 0.07);
  lay(l, [front(X0, 0), front(X1, 0), front(X1, H), front(X0, H)], wood, FRONT_N, 0.1);
  // Each plank a shade apart from the next, with the seam between them and a worn, lit edge under it.
  const planks = [BASE_H, ...PLANK_SEAMS, top];
  if (b.detail > 0) {
    for (let i = 0; i < planks.length - 1; i++) {
      const [y0, y1] = [planks[i] as number, planks[i + 1] as number];
      const lift = i % 2 === 0 ? -0.03 : 0.025;
      flat(l, frontRect(X0, X1, y0, y1), lift < 0 ? '#000000' : '#ffffff', alpha(Math.abs(lift) * 2.2));
      flat(l, sideRect(Z0, Z1, y0, y1), lift < 0 ? '#000000' : '#ffffff', alpha(Math.abs(lift) * 1.6));
    }
    for (const y of PLANK_SEAMS) {
      l.add(stroke(line([at(front(X0, y)), at(front(X1, y)), at(side(Z1, y))]), wood.line, 0.9));
      if (b.detail === 2) l.add(stroke(line([at(front(X0, y - 0.7)), at(front(X1, y - 0.7)), at(side(Z1, y - 0.7))]), wood.high, 0.5, strokeAlpha(lacquer ? 0.55 : 0.35)));
    }
  }
  if (b.detail === 2) {
    // A butt joint in the lower plank, and the grain running along each.
    l.add(stroke(line([at(front(9, BASE_H)), at(front(9, PLANK_SEAMS[0] as number))]), wood.line, 0.7));
    for (let i = 0; i < planks.length - 1; i++) {
      const [y0, y1] = [planks[i] as number, planks[i + 1] as number];
      grain(l, `front${i}${wood.face}`, (s, t) => front(X0 + s * W, y0 + t * (y1 - y0)), wood.grain, lacquer ? 0.18 : 0.34, 4);
      if (!lacquer) grain(l, `frontlit${i}${wood.face}`, (s, t) => front(X0 + s * W, y0 + t * (y1 - y0)), wood.high, 0.2, 2);
      grain(l, `side${i}${wood.face}`, (s, t) => side(Z0 + s * D, y0 + t * (y1 - y0)), wood.deep, 0.28, 2);
    }
    if (!lacquer) {
      // A knot in the upper plank.
      const k = at(front(-22, (PLANK_SEAMS[0] as number) + 4.6));
      l.add(fill(ellipse(k[0], k[1], 1.7, 1), wood.grain, alpha(0.8)) + fill(ellipse(k[0] - 0.2, k[1] - 0.2, 0.8, 0.45), wood.deep, alpha(0.7)));
    }
  }
  if (lacquer && b.detail > 0) {
    // Lacquer gives back the light as a soft sheen down the front, nearer the left where the light comes from.
    const sheen = frontRect(X0 + 10, X0 + 26, BASE_H, top);
    const s = sheen.map(at);
    l.add(fill(poly(s), l.linear([[0, '#ffffff', 0], [0.5, '#ffffff', 0.16], [1, '#ffffff', 0]], at(front(X0 + 10, 15)), at(front(X0 + 26, 15)))));
  }
  // Painted lozenges either side of the strap on a lacquered chest, as on a painted sandûq.
  if (lacquer && b.detail > 0) {
    const marks = [-20, 20].map((x) => lozenge(front(x, (BASE_H + top) / 2, 0.05), [1, 0, 0], [0, 1, 0], 7));
    l.add(fill(marks.map((m) => m.gem).join(''), metal.face) + fill(marks.map((m) => m.eye).join(''), wood.deep));
  }
  // The kilim strap down the front, under the lock plate.
  if (strap) {
    const ramp = strapRamp(strap);
    lay(l, frontRect(-STRAP_HW, STRAP_HW, BASE_H, top, 0.4), ramp, FRONT_N, 0.06);
    flat(l, [front(STRAP_HW, BASE_H, 0.4), front(STRAP_HW, BASE_H, 0), front(STRAP_HW, top, 0), front(STRAP_HW, top, 0.4)], tone(ramp, valueOf(RIGHT_N)));
    if (b.detail > 0) {
      const edges = [-STRAP_HW + 1.3, STRAP_HW - 1.3].map((x) => line([at(front(x, BASE_H, 0.4)), at(front(x, top, 0.4))]));
      l.add(stroke(edges.join(''), strap.light, 0.6, strokeAlpha(0.9)));
      const m = lozenge(front(0, BASE_H + 3.2, 0.45), [0, 1, 0], [1, 0, 0], 6);
      l.add(fill(m.gem, strap.light) + fill(m.eye, strap.eye));
    }
  }
  // The bands and the posts cast a soft shade on the planks under and beside them.
  shadeFrom(l, frontRect(X0, X1, top - 3.5, top), front(0, top), front(0, top - 3.5), 0.42);
  shadeFrom(l, sideRect(Z0, Z1, top - 3, top), side(0, top), side(0, top - 3), 0.32);
  shadeFrom(l, frontRect(X0 + POST_W, X0 + POST_W + 3, BASE_H, top), front(X0 + POST_W, 15), front(X0 + POST_W + 3, 15), 0.38);
  shadeFrom(l, frontRect(X0, X1, BASE_H, BASE_H + 2.5), front(0, BASE_H), front(0, BASE_H + 2.5), 0.22);
  // The metal: the foot band and the top band, then the corner posts over them.
  bandRound(l, b, 0, BASE_H, BAND + 0.4, true);
  bandRound(l, b, top, H, BAND, false);
  posts(l, b);
  // The rim, seen once the lid is up.
  rimOf(l, b);
  if (b.detail > 0) {
    // A ring handle on the end, hanging from its plate.
    const plate = sideRect(-5, 5, 15.5, 20.5, 0.9);
    lay(l, plate, metal, RIGHT_N, 0.05, 0.05);
    const ring: Pt[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ring.push(at(side(Math.sin(a) * 4.6, 13 + Math.cos(a) * 4.6, 2.2)));
    }
    l.add(stroke(smooth(ring), metal.deep, 1.9));
    l.add(stroke(smooth(ring), tone(metal, valueOf(RIGHT_N) + 0.12), 1));
    l.add(stroke(line([at(side(-3.8, 15.2, 2.3)), at(side(-1.5, 17.4, 2.3)), at(side(1.5, 17.4, 2.3))]), metal.high, 0.5, strokeAlpha(0.7)));
  }
  // The nail heads: along the bands and down the posts.
  if (b.detail > 0) {
    const r = b.detail === 2 ? 1.05 : 1.3;
    const postYs = b.detail === 2 ? [3, H / 2, H - 3] : [H / 2];
    const frontHeads: V3[] = [];
    for (const y of postYs) frontHeads.push(front(X0 + POST_W / 2 - 0.6, y, POST), front(X1 - POST_W / 2 + 0.6, y, POST));
    if (b.detail === 2) {
      for (const x of [-24, -12, 12, 24]) frontHeads.push(front(x, BASE_H / 2, BAND + 0.4), front(x, top + TOP_H / 2, BAND));
    }
    rivets(l, frontHeads, FRONT_N, metal, r);
    const sideHeads: V3[] = [];
    for (const y of postYs) sideHeads.push(side(Z1 - POST_W / 2 + 0.6, y, POST), side(Z0 + POST_W / 2 - 0.6, y, POST));
    if (b.detail === 2) for (const z of [-5, 5]) sideHeads.push(side(z, BASE_H / 2, BAND + 0.4), side(z, top + TOP_H / 2, BAND));
    rivets(l, sideHeads, RIGHT_N, metal, r * 0.95);
  }
  return l.box(0.5);
}

// ─────────────────────────────────────────────────────────────── the lock

/** The lock plate's outline on the front: square shoulders, sides drawing in to a rounded point, `inset` in from its edge. */
const LOCK = { hw: 7.6, top: H - 2.6, bottom: 8.5, out: BAND + 1.3 };
function plateOutline(inset = 0, out = LOCK.out): V3[] {
  const { hw, top, bottom } = LOCK;
  const w = hw - inset;
  const t = top - inset;
  const b = bottom + inset * 1.4;
  const pts: V3[] = [front(-w + 1, t, out), front(w - 1, t, out), front(w, t - 1, out), front(w, b + 6, out)];
  for (let i = 1; i < 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    pts.push(front(w * Math.cos(a), b + 6 - 6 * Math.sin(a) ** 1.4, out));
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + (i / 6) * (Math.PI / 2);
    pts.push(front(w * Math.cos(a), b + 6 - 6 * Math.sin(a) ** 1.4, out));
  }
  pts.push(front(-w, b + 6, out), front(-w, t - 1, out));
  return pts;
}
const PLATE_D = smooth(plateOutline().map(at));
const PLATE_PTS = plateOutline().map(at);
const LOCK_BOX: ChestBox = (() => {
  const [[x0, y0], [x1, y1]] = across(PLATE_PTS);
  return { x: Math.floor(x0 - 2), y: Math.floor(y0 - 2), w: Math.ceil(x1 + 3) - Math.floor(x0 - 2), h: Math.ceil(y1 + 3) - Math.floor(y0 - 2) };
})();

/** The lock plate standing off the front, its thickness showing down its right side, and its keyhole under the hasp. */
function lockLayer(l: Layer, b: Brush): ChestBox {
  const { metal } = b.tint;
  const outline = plateOutline();
  const back = plateOutline(0, 0.4);
  // Its shadow on the planks, down and to the right.
  l.add(fill(smooth(back.map((q) => at(plus(q, [0.9, -1, 0])))), '#000000', alpha(0.32)));
  // Its thickness: the side between its back and its face, darker.
  l.add(fill(smooth(back.map(at)), tone(metal, valueOf(RIGHT_N) - 0.08)));
  const s = outline.map(at);
  const [a, c] = across(s);
  const v = valueOf(FRONT_N) + 0.06;
  l.add(fill(smooth(s), l.linear([[0, tone(metal, v + 0.16)], [0.55, tone(metal, v)], [1, tone(metal, v - 0.16)]], a, c)));
  // A raised border: the inner face a step darker, its edge lit along the top and left.
  if (b.detail > 0) {
    const inner = plateOutline(1.3).map(at);
    l.add(fill(smooth(inner), tone(metal, v - 0.07)));
    l.add(stroke(line([s[s.length - 1] as Pt, s[0] as Pt, s[1] as Pt, s[2] as Pt]), metal.high, 0.6, strokeAlpha(0.75)));
  }
  // The keyhole, sunk into an escutcheon, low on the plate.
  const k = at(front(0, LOCK.bottom + 7.4, LOCK.out));
  const ks = nearness(front(0, 14, 0));
  if (b.detail > 0) l.add(fill(ellipse(k[0], k[1] + 0.6 * ks, 3 * ks, 3.4 * ks), tone(metal, v + 0.12)));
  const slot: Pt[] = [
    [k[0] - 0.85 * ks, k[1] + 0.6 * ks],
    [k[0] + 0.85 * ks, k[1] + 0.6 * ks],
    [k[0] + 1.25 * ks, k[1] + 3.8 * ks],
    [k[0] - 1.25 * ks, k[1] + 3.8 * ks],
  ];
  l.add(fill(ellipse(k[0], k[1], 1.45 * ks, 1.45 * ks) + poly(slot), metal.deep));
  if (b.detail === 2) {
    l.add(stroke(`M${n(k[0] - 1.5 * ks)} ${n(k[1] - 0.6 * ks)}A${n(1.6 * ks)} ${n(1.6 * ks)} 0 0 1 ${n(k[0] + 0.5 * ks)} ${n(k[1] - 1.5 * ks)}`, metal.high, 0.45, strokeAlpha(0.8)));
    const heads = [LOCK.top - 2.2, LOCK.bottom + 5.8].flatMap((y) => [front(-LOCK.hw + 2.4, y, LOCK.out), front(LOCK.hw - 2.4, y, LOCK.out)]);
    rivets(l, heads, FRONT_N, metal, 0.85);
  }
  return LOCK_BOX;
}

/** A band of light across the lock plate at `phase` (0 left of it, 1 past it): one frame of the glint. */
function glintLayer(l: Layer, phase: number): ChestBox {
  const clip = l.clip(PLATE_D);
  const band = l.id('b');
  l.def(
    linearAt(
      band,
      [
        [0, '#ffffff', 0],
        [0.5, '#ffffff', 0.65],
        [1, '#ffffff', 0],
      ],
      -3,
      0,
      3,
      0,
    ),
  );
  const x = CHEST_GLINT.from + phase * (CHEST_GLINT.to - CHEST_GLINT.from);
  l.add(`<g clip-path="url(#${clip})"><g transform="translate(${n(x)} ${n(CHEST_GLINT.y)}) rotate(24)"><rect x="-3" y="-20" width="6" height="40" fill="url(#${band})"/></g></g>`);
  return LOCK_BOX;
}
/** Where the glint's band runs over the plate: from just left of it to just past it, at its middle. */
export const CHEST_GLINT = { from: LOCK_BOX.x - 4, to: LOCK_BOX.x + LOCK_BOX.w + 4, y: Math.round(LOCK_BOX.y + LOCK_BOX.h / 2) } as const;

// ─────────────────────────────────────────────────────────────── the lid

/** Draws a face of the lid thrown back by `deg`, in its material as the key light finds it. */
function lidFace(l: Layer, pts: readonly V3[], deg: number, ramp: Ramp, normal: V3, swingBy = 0.08, lift = 0): void {
  lay(
    l,
    pts.map((q) => swing(q, deg)),
    ramp,
    swingDir(normal, deg),
    swingBy,
    lift,
  );
}

/** The boards of the barrel `out` beyond its planks between two x's, as quads with their normals, and whether each faces us. */
function boards(x0: number, x1: number, out: number, deg = 0): { quad: V3[]; normal: V3; shows: boolean; i: number }[] {
  return BOARDS.slice(0, -1).map((a, i) => {
    const c = BOARDS[i + 1] as number;
    const quad = [barrel(x0, a, out), barrel(x1, a, out), barrel(x1, c, out), barrel(x0, c, out)];
    const normal = boardNormal(a, c);
    const mid = swing(barrel((x0 + x1) / 2, (a + c) / 2, out), deg);
    const v = turn(mid);
    const shows = dot(turn(swingDir(normal, deg)), [-v[0], -v[1], -FOCAL - v[2]]) > 0;
    return { quad, normal, shows, i };
  });
}

/** The shut lid: the barrel's boards, the end turned away, the bands over its ends, the strap, the lip and the hasp. */
function lidLayer(l: Layer, b: Brush): ChestBox {
  const { wood, metal, strap, gem, lacquer } = b.tint;
  const rand = seeded(`lid${wood.face}`);
  // The boards, each a little apart in tone, a worn edge along its top and its seam dark below.
  const shown = boards(LX0, LX1, 0).filter((f) => f.shows);
  for (const f of shown) lay(l, f.quad, wood, f.normal, 0.07, (rand() - 0.5) * 0.06);
  if (lacquer && b.detail > 0) {
    // Lacquer: the board most square to the light carries a long gloss.
    const best = shown.reduce((m, f) => (shineOf(f.normal, 6) > shineOf(m.normal, 6) ? f : m));
    const [a, c] = [BOARDS[best.i] as number, BOARDS[best.i + 1] as number];
    const [t0, t1] = [a + (c - a) * 0.3, a + (c - a) * 0.62];
    const q = [barrel(LX0 + 12, t0, 0.05), barrel(LX1 - 16, t0, 0.05), barrel(LX1 - 16, t1, 0.05), barrel(LX0 + 12, t1, 0.05)];
    const s = q.map(at);
    l.add(fill(poly(s), l.linear([[0, '#ffffff', 0], [0.3, '#ffffff', 0.42], [0.7, '#ffffff', 0.3], [1, '#ffffff', 0]], at(barrel(LX0 + 12, a, 0)), at(barrel(LX1 - 16, a, 0)))));
  }
  if (b.detail > 0) {
    const seams: Pt[][] = [];
    const worn: Pt[][] = [];
    for (const f of shown) {
      if (f.i === 0) continue;
      const a = BOARDS[f.i] as number;
      seams.push([at(barrel(LX0, a)), at(barrel(LX1, a))]);
      worn.push([at(barrel(LX0, a + 0.05)), at(barrel(LX1, a + 0.05))]);
    }
    l.add(stroke(seams.map(line).join(''), wood.line, 0.85));
    if (b.detail === 2) l.add(stroke(worn.map(line).join(''), wood.high, 0.45, strokeAlpha(lacquer ? 0.6 : 0.4)));
  }
  if (b.detail === 2 && !lacquer) {
    for (const f of shown) {
      const [a, c] = [BOARDS[f.i] as number, BOARDS[f.i + 1] as number];
      grain(l, `lid${f.i}${wood.face}`, (s, t) => barrel(LX0 + s * (LX1 - LX0), a + t * (c - a)), wood.grain, 0.32, 3);
      grain(l, `lidlit${f.i}${wood.face}`, (s, t) => barrel(LX0 + s * (LX1 - LX0), a + t * (c - a)), wood.high, 0.18, 1);
    }
  }
  // The end, turned away from the light, its boards running up it.
  const cap = lidEnd(LX1);
  lay(l, cap, wood, RIGHT_N, 0.06);
  if (b.detail > 0) {
    const ys = [H + LIP + RISE * 0.38, H + LIP + RISE * 0.72];
    const cut = ys.map((y) => {
      const z = LR * Math.sqrt(Math.max(0, 1 - ((y - H - LIP) / RISE) ** 2));
      return line([at([LX1, y, -z]), at([LX1, y, z])]);
    });
    l.add(stroke(cut.join(''), wood.line, 0.7, strokeAlpha(0.8)));
  }
  // The middle: a common chest's iron band, or the kilim strap over the top.
  if (strap) {
    const ramp = strapRamp(strap);
    for (const f of boards(-STRAP_HW, STRAP_HW, 0.45).filter((g) => g.shows)) lay(l, f.quad, ramp, f.normal, 0.05);
    for (const f of boards(STRAP_HW, STRAP_HW, 0).filter((g) => g.shows)) {
      const [a, c] = [BOARDS[f.i] as number, BOARDS[f.i + 1] as number];
      flat(l, [barrel(STRAP_HW, a), barrel(STRAP_HW, a, 0.45), barrel(STRAP_HW, c, 0.45), barrel(STRAP_HW, c)], tone(ramp, valueOf(RIGHT_N)));
    }
    if (b.detail > 0) {
      const last = Math.max(...boards(-STRAP_HW, STRAP_HW, 0.45).filter((g) => g.shows).map((g) => g.i)) + 1;
      const edges = [-STRAP_HW + 1.3, STRAP_HW - 1.3].map((x) => line(BOARDS.slice(0, last + 1).map((t) => at(barrel(x, t, 0.5)))));
      l.add(stroke(edges.join(''), strap.light, 0.6, strokeAlpha(0.9)));
      const marks = [0.5, 1.15, 1.75].map((t) => {
        const c = barrel(0, t, 0.55);
        const along = unit([0, Math.cos(t) * RISE, Math.sin(t) * LR]);
        return lozenge(c, along, [1, 0, 0], 6.4);
      });
      l.add(fill(marks.map((m) => m.gem).join(''), strap.light) + fill(marks.map((m) => m.eye).join(''), strap.eye));
    }
  } else {
    for (const f of boards(-BAND_HW, BAND_HW, 1.3).filter((g) => g.shows)) lay(l, f.quad, metal, f.normal, 0.05);
    for (const f of boards(BAND_HW, BAND_HW, 0).filter((g) => g.shows)) {
      const [a, c] = [BOARDS[f.i] as number, BOARDS[f.i + 1] as number];
      flat(l, [barrel(BAND_HW, a), barrel(BAND_HW, a, 1.3), barrel(BAND_HW, c, 1.3), barrel(BAND_HW, c)], tone(metal, valueOf(RIGHT_N)));
    }
    lay(l, [front(-BAND_HW, H, BAND + 1.3), front(BAND_HW, H, BAND + 1.3), front(BAND_HW, H + LIP, BAND + 1.3), front(-BAND_HW, H + LIP, BAND + 1.3)], metal, FRONT_N, 0.05);
  }
  // The lip, flush with the top band below it.
  lay(l, [front(LX0, H, BAND), front(LX1, H, BAND), front(LX1, H + LIP, BAND), front(LX0, H + LIP, BAND)], metal, FRONT_N, 0.08);
  // The bands over the ends: over the barrel, down the lip, and round the end's rim as a frame.
  const endBand = (x0: number, x1: number): void => {
    const o = BAND + END_OUT;
    for (const f of boards(x0, x1, END_OUT).filter((g) => g.shows)) {
      lay(l, f.quad, metal, f.normal, 0.08, 0.02);
      const [a, c] = [BOARDS[f.i] as number, BOARDS[f.i + 1] as number];
      const v = valueOf(f.normal);
      bevel(l, barrel(x0, a, END_OUT), barrel(x0, c, END_OUT), barrel(x0 + 1.3, a, END_OUT), barrel(x0 + 1.3, c, END_OUT), metal, v + 0.18);
      bevel(l, barrel(x1, a, END_OUT), barrel(x1, c, END_OUT), barrel(x1 - 1.2, a, END_OUT), barrel(x1 - 1.2, c, END_OUT), metal, v - 0.16);
    }
    lay(l, [front(x0, H, o), front(x1, H, o), front(x1, H + LIP, o), front(x0, H + LIP, o)], metal, FRONT_N, 0.08, 0.04);
    const v = valueOf(FRONT_N);
    bevel(l, front(x0, H, o), front(x0, H + LIP, o), front(x0 + 1.3, H, o), front(x0 + 1.3, H + LIP, o), metal, v + 0.2);
    bevel(l, front(x1, H, o), front(x1, H + LIP, o), front(x1 - 1.2, H, o), front(x1 - 1.2, H + LIP, o), metal, v - 0.18);
  };
  endBand(LX0 - 0.3, LX0 + END_W);
  // The left band's right edge, standing off the boards.
  for (const f of boards(LX0 + END_W, LX0 + END_W, 0).filter((g) => g.shows)) {
    const [a, c] = [BOARDS[f.i] as number, BOARDS[f.i + 1] as number];
    flat(l, [barrel(LX0 + END_W, a), barrel(LX0 + END_W, a, END_OUT), barrel(LX0 + END_W, c, END_OUT), barrel(LX0 + END_W, c)], tone(metal, valueOf(RIGHT_N) - 0.04));
  }
  const xe = LX0 + END_W;
  flat(l, [front(xe, H, BAND), front(xe, H, BAND + END_OUT), front(xe, H + LIP, BAND + END_OUT), front(xe, H + LIP, BAND)], tone(metal, valueOf(RIGHT_N) - 0.04));
  endBand(LX1 - END_W, LX1 + 0.3);
  // The right band's frame round the end.
  const outer = lidEnd(LX1 + 0.3, END_OUT);
  const inner = lidEnd(LX1 + 0.3, 0, 3.6);
  const frame = poly(outer.map(at)) + poly(inner.map(at));
  l.seen(outer.map(at));
  const fv = valueOf(RIGHT_N);
  const [fa, fc] = across(outer.map(at));
  l.add(fill(frame, l.linear([[0, tone(metal, fv + 0.1)], [1, tone(metal, fv - 0.06)]], fa, fc), ' fill-rule="evenodd"'));
  if (b.detail > 0) {
    // The light runs along the bands' top edges and the frame's crown.
    const crest = (x: number): string => line(BOARDS.slice(0, 4).map((t) => at(barrel(x, t, END_OUT))));
    l.add(stroke(crest(LX0 + 0.4) + crest(LX1 - END_W + 0.4), metal.high, 0.7, strokeAlpha(0.5 + metal.gloss * 0.4)));
    l.add(stroke(line(outer.slice(1, 5).map(at)), metal.high, 0.6, strokeAlpha(0.55 + metal.gloss * 0.35)));
    l.add(stroke(line([at(front(LX0, H + LIP - 0.2, BAND)), at(front(LX1, H + LIP - 0.2, BAND))]), metal.light, 0.55, strokeAlpha(0.7)));
  }
  // Where the lip sits on the box, a hairline of dark.
  l.add(stroke(line([at(front(LX0, H + 0.15, BAND)), at(front(LX1 + 0.3, H + 0.15, BAND)), at([LX1 + 0.3, H + 0.15, LR])]), metal.deep, 0.6, strokeAlpha(0.75)));
  // The bands' shade on the boards beside them, away from the light.
  for (const x of [LX0 + END_W, strap ? STRAP_HW : BAND_HW]) {
    for (const f of boards(x, x + 3, 0.02).filter((g) => g.shows)) {
      const [a] = [BOARDS[f.i] as number];
      shadeFrom(l, f.quad, barrel(x, a), barrel(x + 3, a), 0.32);
    }
  }
  if (b.detail > 0) {
    const heads: V3[] = [];
    for (const x of [LX0 + END_W / 2 - 0.3, LX1 - END_W / 2 + 0.3]) for (const t of b.detail === 2 ? [0.42, 1.05, 1.62] : [1.05]) heads.push(barrel(x, t, END_OUT + 0.2));
    rivets(l, heads, UP_N, metal, b.detail === 2 ? 1.05 : 1.3);
  }
  haspOf(l, b, gem);
  return l.box(0.5);
}

/** The hasp: a hinge knuckle on the lip, and a tongue hanging over the top band onto the lock plate, its knob at its foot. */
const HASP = { hw: 4, top: H + LIP - 0.4, foot: H - 7.2, out: BAND + 2.6 };
function haspOf(l: Layer, b: Brush, gem: boolean): void {
  const { metal } = b.tint;
  const { hw, top, foot, out } = HASP;
  const tongue = (inset: number, o: number): V3[] => {
    const pts: V3[] = [front(-hw + inset, top - inset, o), front(hw - inset, top - inset, o), front(hw - inset, foot + hw, o)];
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      pts.push(front((hw - inset) * Math.cos(a), foot + hw - (hw - inset) * Math.sin(a), o));
    }
    pts.push(front(-hw + inset, foot + hw, o));
    return pts;
  };
  l.add(fill(smooth(tongue(0, out - 1.2).map((q) => at(plus(q, [0.8, -1, 0])))), '#000000', alpha(0.3)));
  l.add(fill(smooth(tongue(0, out - 1.2).map(at)), tone(metal, valueOf(RIGHT_N))));
  const s = tongue(0, out).map(at);
  l.seen(s);
  const [a, c] = across(s);
  const v = valueOf(FRONT_N) + 0.08;
  l.add(fill(smooth(s), l.linear([[0, tone(metal, v + 0.15)], [1, tone(metal, v - 0.14)]], a, c)));
  if (b.detail > 0) {
    const lit = [front(-hw + 0.5, foot + hw, out), front(-hw + 0.5, top - 0.5, out), front(hw - 0.6, top - 0.5, out)];
    l.add(stroke(line(lit.map(at)), metal.high, 0.55, strokeAlpha(0.8)));
  }
  // The knuckle it turns on, a short rod across the lip.
  const k0 = at(front(-hw - 1.2, top - 0.6, out + 0.4));
  const k1 = at(front(hw + 1.2, top - 0.6, out + 0.4));
  const kr = 1.6;
  l.add(stroke(line([k0, k1]), tone(metal, v - 0.2), kr * 2));
  l.add(stroke(line([[k0[0], k0[1] - 0.5], [k1[0], k1[1] - 0.5]]), tone(metal, v + 0.18), kr * 0.8));
  // The knob at its foot: the epic chest's garnet, cut and lit.
  const g = at(front(0, foot + hw - 0.6, out + 0.3));
  const r = gem ? 3.3 : 2.2;
  l.add(fill(ellipse(g[0] + 0.4, g[1] + 0.6, r + 0.9, r + 0.9), '#000000', alpha(0.3)));
  l.add(fill(ellipse(g[0], g[1], r + 0.9, r + 0.9), tone(metal, v - 0.12)));
  if (gem) {
    l.add(fill(ellipse(g[0], g[1], r, r), GARNET.deep));
    // The stone's cut: its table, and the facet that catches the light.
    const cut = (pts: readonly (readonly [number, number])[]): string => poly(pts.map(([dx, dy]) => [g[0] + r * dx, g[1] + r * dy] as Pt));
    l.add(fill(cut([[-0.8, -0.1], [-0.1, -0.85], [0.75, -0.3], [0.45, 0.55], [-0.35, 0.7]]), GARNET.face));
    l.add(fill(cut([[-0.62, -0.15], [-0.1, -0.68], [0.1, -0.2]]), GARNET.light));
    l.add(fill(ellipse(g[0] - r * 0.3, g[1] - r * 0.42, r * 0.17, r * 0.13), GARNET.high));
  } else {
    l.add(fill(ellipse(g[0], g[1], r, r), tone(metal, v + 0.05)));
    l.add(fill(ellipse(g[0] - r * 0.3, g[1] - r * 0.35, r * 0.38, r * 0.3), metal.high, alpha(0.8)));
  }
}

/** Where the light inside comes from, for the faces it reaches: just over the heaped gold. */
const GLOW_AT: V3 = [0, H + 3, 0];
/** How strongly the light from inside reaches a face of the solid at `c` turned to `normal`, 0 to 1. */
function glowOf(c: V3, normal: V3): number {
  const toward = [GLOW_AT[0] - c[0], GLOW_AT[1] - c[1], GLOW_AT[2] - c[2]] as V3;
  const dist = Math.hypot(toward[0], toward[1], toward[2]);
  return Math.max(0, dot(unit(normal), unit(toward))) / (1 + (dist / 48) ** 2);
}

/**
 * The lid thrown back on its hinge, seen from inside and below: a solid barrel of the same boards as the shut lid, in
 * shadowed wood (lacquered on an epic chest, with a kilim band across a rare or epic one), lit warm from the open box
 * near the hinge and fading to shade toward its top, darkest in its corners. Along its top runs its thickness, the
 * wood under the lip's metal, with the bands wrapping round the corners; the left end shows its inside and the right
 * end its outside in a frame, so the barrel's curve reads on both sides.
 */
function lidOpenLayer(l: Layer, b: Brush): ChestBox {
  const { wood, metal, strap, lacquer } = b.tint;
  const deg = OPEN_DEG;
  const sw = (q: V3): Pt => at(swing(q, deg));
  const xl = LX0 + SHELL;
  const xr = LX1 - SHELL;
  const insideRamp: Ramp = {
    deep: wood.deep,
    shade: mix(wood.deep, wood.inside, 0.5),
    face: wood.inside,
    light: mix(wood.inside, wood.shade, 0.7),
    high: mix(wood.shade, wood.face, 0.6),
  };
  const fill3 = (quad: readonly V3[], colour: string, more = ''): void => {
    const s2 = quad.map(sw);
    l.seen(s2);
    l.add(fill(poly(s2), colour, more));
  };
  const lit = (quad: readonly V3[], normal: V3): number => {
    const c = quad.reduce((m, q) => plus(m, q, 1 / quad.length), [0, 0, 0] as V3);
    return glowOf(swing(c, deg), swingDir(normal, deg));
  };
  // The boards of the barrel's inside, each lit by how squarely it faces the light below, a seam dark between them.
  const insideBoards = BOARDS.slice(0, -1).map((a, i) => {
    const c = BOARDS[i + 1] as number;
    const quad = [barrel(xl, a, -SHELL), barrel(xr, a, -SHELL), barrel(xr, c, -SHELL), barrel(xl, c, -SHELL)];
    const out = boardNormal(a, c);
    const normal: V3 = [-out[0], -out[1], -out[2]];
    return { quad, normal, i, a, c };
  });
  const rand = seeded(`open${wood.face}`);
  for (const f of insideBoards) fill3(f.quad, tone(insideRamp, 0.3 + 1.1 * lit(f.quad, f.normal) + (rand() - 0.5) * 0.08));
  if (b.detail > 0) {
    const seams = insideBoards.slice(1).map((f) => line([sw(barrel(xl, f.a, -SHELL)), sw(barrel(xr, f.a, -SHELL))]));
    l.add(stroke(seams.join(''), wood.deep, 0.9, strokeAlpha(0.9)));
    // Each board's lower edge, nearer the light, catches a thin line of it.
    const worn = insideBoards.slice(1).map((f) => line([sw(barrel(xl, f.a + 0.06, -SHELL)), sw(barrel(xr, f.a + 0.06, -SHELL))]));
    l.add(stroke(worn.join(''), LIGHT.far, 0.45, strokeAlpha(0.45)));
  }
  if (b.detail === 2 && !lacquer) {
    for (const f of insideBoards) grain(l, `in${f.i}${wood.face}`, (u, t) => swing(barrel(xl + u * (xr - xl), f.a + t * (f.c - f.a), -SHELL), deg), wood.deep, 0.35, 2);
  }
  if (lacquer && b.detail > 0) {
    // Lacquer inside as out: the boards give back the light from below in a long gloss low on the lid.
    const [t0, t1] = [Math.PI - 0.95, Math.PI - 0.7];
    const gloss = [barrel(xl + 8, t0, -SHELL - 0.05), barrel(xr - 10, t0, -SHELL - 0.05), barrel(xr - 10, t1, -SHELL - 0.05), barrel(xl + 8, t1, -SHELL - 0.05)].map(sw);
    l.add(fill(poly(gloss), l.linear([[0, LIGHT.core, 0], [0.35, LIGHT.core, 0.4], [0.7, LIGHT.core, 0.25], [1, LIGHT.core, 0]], gloss[0] as Pt, gloss[1] as Pt)));
  }
  // A woven kilim band across a rare or epic lid, near its top.
  if (strap && b.detail > 0) {
    const band = (x0: number, x1: number, t0: number, t1: number): V3[] => {
      const pts: V3[] = [];
      for (let k = 0; k <= 4; k++) pts.push(barrel(x0, t0 + ((t1 - t0) * k) / 4, -SHELL - 0.1));
      for (let k = 4; k >= 0; k--) pts.push(barrel(x1, t0 + ((t1 - t0) * k) / 4, -SHELL - 0.1));
      return pts;
    };
    const ramp = strapRamp(strap);
    l.add(fill(poly(band(xl, xr, 0.5, 0.95).map(sw)), tone(ramp, 0.42)));
    const edges = [0.56, 0.89].map((t) => line([sw(barrel(xl, t, -SHELL - 0.15)), sw(barrel(xr, t, -SHELL - 0.15))]));
    l.add(stroke(edges.join(''), strap.light, 0.6, strokeAlpha(0.85)));
    const upBoard = swingDir(unit([0, Math.cos(0.72) * RISE, Math.sin(0.72) * LR]), deg);
    const marks = [-22, -11, 0, 11, 22].map((x) => lozenge(swing(barrel(x, 0.72, -SHELL - 0.2), deg), [1, 0, 0], upBoard, 5.2));
    l.add(fill(marks.map((m) => m.gem).join(''), strap.light) + fill(marks.map((m) => m.eye).join(''), strap.eye));
  }
  // The light out of the box falls warm on the boards near the hinge and fades to shade up the lid.
  const all = insideBoards.flatMap((f) => f.quad.map(sw));
  const [lo, hi] = across(all);
  const warm = l.linear(
    [
      [0, LIGHT.far, 0],
      [0.45, LIGHT.far, 0],
      [0.78, LIGHT.glow, 0.28],
      [1, LIGHT.core, 0.55],
    ],
    [(lo[0] + hi[0]) / 2, lo[1]],
    [(lo[0] + hi[0]) / 2, hi[1]],
  );
  for (const f of insideBoards) l.add(fill(poly(f.quad.map(sw)), warm));
  // The scoop is darkest in its corners, where the boards meet the ends and the lip.
  if (l.rich) {
    for (const f of insideBoards) {
      const mid = (f.a + f.c) / 2;
      const strip = (x0: number, x1: number): V3[] => [barrel(x0, f.a, -SHELL), barrel(x1, f.a, -SHELL), barrel(x1, f.c, -SHELL), barrel(x0, f.c, -SHELL)];
      l.add(fill(poly(strip(xr - 8, xr).map(sw)), l.linear([[0, '#000000', 0], [1, '#000000', 0.55]], sw(barrel(xr - 8, mid, -SHELL)), sw(barrel(xr, mid, -SHELL)))));
      l.add(fill(poly(strip(xl, xl + 6).map(sw)), l.linear([[0, '#000000', 0.45], [1, '#000000', 0]], sw(barrel(xl, mid, -SHELL)), sw(barrel(xl + 6, mid, -SHELL)))));
    }
    const top = [barrel(xl, 0, -SHELL), barrel(xr, 0, -SHELL), barrel(xr, 0.5, -SHELL), barrel(xl, 0.5, -SHELL)];
    l.add(fill(poly(top.map(sw)), l.linear([[0, '#000000', 0.6], [1, '#000000', 0]], sw(barrel(0, 0, -SHELL)), sw(barrel(0, 0.5, -SHELL)))));
  }
  // The left end's inside, facing us, with the barrel's curve where it meets the boards caught by the light.
  const capIn = lidEnd(xl, -SHELL);
  fill3(capIn, tone(insideRamp, 0.14 + 0.7 * lit(capIn, RIGHT_N)));
  if (b.detail > 0) {
    l.add(stroke(line(BOARDS.map((t) => sw(barrel(xl + 0.2, t, -SHELL)))), LIGHT.glow, 0.6, strokeAlpha(0.55)));
    l.add(stroke(line(BOARDS.map((t) => sw(barrel(xl + 0.2, t, -SHELL + 0.1)))), wood.deep, 0.5, strokeAlpha(0.5)));
  }
  // The lid's thickness round its mouth: the wood of the shell under the lip's metal band.
  const metalIn = -LR + 1.4;
  const ring = (x0: number, x1: number, z0: number, z1: number): V3[] => [[x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1]];
  const down: V3 = [0, -1, 0];
  const lipV = valueOf(swingDir(down, deg));
  fill3(ring(LX0, xl, -LR, LR), tone(wood, lipV - 0.1));
  fill3(ring(LX0, LX1, metalIn, -LR + SHELL), tone(wood, lipV + 0.05));
  fill3(ring(LX0, LX1, -LR, metalIn), tone(metal, lipV + 0.05));
  fill3(ring(xr, LX1, -LR, LR), tone(wood, lipV - 0.18));
  if (b.detail > 0) {
    l.add(stroke(line([sw([LX0, H, -LR]), sw([LX1, H, -LR])]), metal.high, 0.6, strokeAlpha(0.8)));
    l.add(stroke(line([sw([xl, H, -LR + SHELL]), sw([xr, H, -LR + SHELL])]), wood.deep, 0.6, strokeAlpha(0.7)));
  }
  // The lip's metal band seen edge on from above, and the end bands wrapping the corners, standing proud of it.
  const skirt = [front(LX0, H, BAND), front(LX1, H, BAND), front(LX1, H + LIP, BAND), front(LX0, H + LIP, BAND)];
  lidFace(l, skirt, deg, metal, FRONT_N, 0.04, 0.05);
  const wrap = (x0: number, x1: number): void => {
    const o = BAND + END_OUT;
    lidFace(l, [front(x0, H, o), front(x1, H, o), front(x1, H + LIP, o), front(x0, H + LIP, o)], deg, metal, FRONT_N, 0.04, 0.1);
    fill3(ring(x0, x1, -LR - END_OUT, -LR + SHELL + 0.4), tone(metal, lipV + 0.12));
    if (b.detail > 0) l.add(stroke(line([sw([x0, H, -LR - END_OUT]), sw([x1, H, -LR - END_OUT])]), metal.high, 0.6, strokeAlpha(0.85)));
  };
  wrap(LX0 - 0.3, LX0 + END_W);
  wrap(LX1 - END_W, LX1 + 0.3);
  // The right end, its outside toward us and turned from the light, in the band's frame round its rim.
  lidFace(l, lidEnd(LX1), deg, wood, RIGHT_N, 0.08, 0.06);
  const outer = lidEnd(LX1 + 0.3, END_OUT).map(sw);
  const inner = lidEnd(LX1 + 0.3, 0, 4.4).map(sw);
  l.seen(outer);
  const fv = valueOf(RIGHT_N);
  const [fa, fc] = across(outer);
  l.add(fill(poly(outer) + poly(inner), l.linear([[0, tone(metal, fv + 0.22)], [1, tone(metal, fv - 0.02)]], fa, fc), ' fill-rule="evenodd"'));
  if (b.detail > 0) {
    // The frame's inner edge takes the light from the column beside it; its outer edge is dark against what is behind.
    l.add(stroke(line(inner.slice(0, inner.length - 1)), LIGHT.glow, 0.5, strokeAlpha(0.5)));
    l.add(stroke(poly(outer), metal.deep, 0.5, strokeAlpha(0.7)));
    const heads = [0.5, 1.2, 1.9, 2.6].map((t) => swing([LX1 + 0.3, H + LIP + (RISE + END_OUT - 2.2) * Math.sin(t), -(LR + END_OUT - 2.2) * Math.cos(t)], deg));
    rivets(l, heads, swingDir(RIGHT_N, deg), metal, b.detail === 2 ? 0.9 : 1.1);
  }
  return l.box(0.5);
}

/** The open lid's outline on the canvas, which the column's haze keeps off so the lid stays solid behind its shafts. */
const OPEN_LID_HULL: readonly Pt[] = (() => {
  const pts = [...lidEnd(LX0 - 0.3, END_OUT), ...lidEnd(LX1 + 0.3, END_OUT), front(LX0 - 0.3, H, BAND + END_OUT), front(LX1 + 0.3, H, BAND + END_OUT)].map((q) => at(swing(q, OPEN_DEG)));
  // The convex hull, by the monotone chain.
  const sorted = [...pts].sort((a, c) => a[0] - c[0] || a[1] - c[1]);
  const cross = (o: Pt, a: Pt, c: Pt): number => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]);
  const half = (list: readonly Pt[]): Pt[] => {
    const out: Pt[] = [];
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2] as Pt, out[out.length - 1] as Pt, q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
})();
/** How high the open lid reaches on the canvas, so the screens can set what stands over an open chest clear of it. */
export const CHEST_OPEN_TOP = round1(Math.min(...OPEN_LID_HULL.map((q) => q[1])) - 1);

// ─────────────────────────────────────────────────────────────── the light

/** The region above the rim's front and right inner edges, where what is inside the box shows. */
function aboveRim(): string {
  const [fl, fr, br] = INNER.map(at) as [Pt, Pt, Pt, Pt];
  return poly([fl, fr, br, [br[0] + 2, br[1] - 160], [fl[0] - 30, fl[1] - 160], [fl[0] - 30, fl[1]]]);
}

/** The mound of gold in the open box: its height at a point of the floor plan. */
function heap(x: number, z: number): number {
  const u = x / (W / 2 - WALL);
  const w = (z - 1.5) / (D / 2 - WALL);
  const dome = Math.max(0, 1 - u * u * 0.85) * Math.max(0, 1 - w * w * 0.9);
  return H - 5 + 14 * dome;
}

/**
 * The light inside the open chest: the gold heaped in it, glowing; warm light on the inner walls and the rim; and
 * the light rising out of the mouth, brightest where it leaves the gold.
 */
function lightLayer(l: Layer, b: Brush): ChestBox {
  const { strap, gem } = b.tint;
  const rimClip = l.clip(aboveRim());
  const mouthClip = l.clip(poly(INNER.map(at)));
  const [fl, fr, br, bl] = INNER.map(at) as [Pt, Pt, Pt, Pt];
  l.seen([fl, fr, br, bl]);
  // The inner walls lit from the gold below them.
  l.add(`<g clip-path="url(#${mouthClip})">`);
  l.add(fill(poly([fl, fr, br, bl]), l.linear([[0, LIGHT.ember, 0.75], [1, LIGHT.glow, 0.35]], at([0, H, Z1 - WALL]), at([0, FLOOR + 6, Z1 - WALL]))));
  l.add('</g>');
  // The mound's outline seen from here: the highest point drawn in each column of the canvas.
  const tops = new Map<number, number>();
  for (let x = X0 + WALL; x <= X1 - WALL + 0.01; x += 1.5) {
    for (let z = Z0 + WALL; z <= Z1 - WALL + 0.01; z += 1.5) {
      const q = at([x, heap(x, z), z]);
      const col = Math.round(q[0] / 1.5);
      tops.set(col, Math.min(tops.get(col) ?? Infinity, q[1]));
    }
  }
  const ridge = [...tops.entries()].sort((a, c) => a[0] - c[0]).map(([col, y]) => [col * 1.5, y] as Pt);
  const mound = [...ridge, [fr[0], fr[1] + 4] as Pt, [fl[0], fl[1] + 4] as Pt];
  l.seen(ridge, 3);
  const heart = at([0, heap(0, 0) - 2, 0]);
  l.add(`<g clip-path="url(#${rimClip})">`);
  l.add(fill(smooth(mound), l.oval([[0, LIGHT.core], [0.35, COIN.light], [0.75, COIN.face], [1, COIN.shade]], heart, 40, 15, -8)));
  // The coins on the mound, back to front, the ones near its heart brightest.
  const rand = seeded(`heap${b.tint.wood.face}`);
  const count = b.detail === 2 ? 34 : b.detail === 1 ? 16 : 0;
  const coins: { c: Pt; r: number; tilt: number; lean: number; depth: number; glow: number }[] = [];
  for (let i = 0; i < count; i++) {
    const x = (rand() * 2 - 1) * (W / 2 - WALL - 4);
    const z = (rand() * 2 - 1) * (D / 2 - WALL - 3);
    const q: V3 = [x, heap(x, z) + 0.3, z];
    const c = at(q);
    coins.push({
      c,
      r: (2.7 + rand() * 1.1) * nearness(q),
      tilt: (rand() - 0.5) * 50,
      lean: rand() < 0.2 ? 0.8 : 0.36 + rand() * 0.14,
      depth: turn(q)[2],
      glow: Math.max(0, 1 - Math.hypot(x / 30, z / 16)),
    });
  }
  coins.sort((a, c) => c.depth - a.depth);
  for (const coin of coins) {
    const { c, r, tilt, lean, glow } = coin;
    const t = ` transform="rotate(${n(tilt)} ${n(c[0])} ${n(c[1])})"`;
    l.add(`<ellipse cx="${n(c[0])}" cy="${n(c[1] + Math.max(0.7, r * lean * 0.45))}" rx="${n(r)}" ry="${n(r * lean)}" fill="${tone(COIN, 0.36 + glow * 0.3)}"${t}/>`);
    l.add(`<ellipse cx="${n(c[0])}" cy="${n(c[1])}" rx="${n(r * 0.92)}" ry="${n(r * lean * 0.86)}" fill="${tone(COIN, 0.62 + glow * 0.36)}"${t}/>`);
    if (b.detail === 2) {
      const spark = `cx="${n(c[0] - r * 0.25)}" cy="${n(c[1] - r * lean * 0.3)}" rx="${n(r * 0.42)}" ry="${n(r * lean * 0.32)}"`;
      l.add(`<ellipse ${spark} fill="${COIN.high}" fill-opacity="${n2(0.5 + glow * 0.5)}"${t}/>`);
    }
  }
  if (b.detail > 0) {
    // A few stones among the gold: garnets in an epic chest, amber in the others.
    const stones = gem ? [GARNET.face, GARNET.face, GARNET.light] : strap ? ['#e0782a', '#c8243f'] : ['#e0782a'];
    stones.forEach((colour, i) => {
      const x = [-16, 13, 4][i] as number;
      const z = [2, -4, 6][i] as number;
      const s = at([x, heap(x, z) + 0.8, z]);
      l.add(fill(`M${n(s[0])} ${n(s[1] - 2.2)}L${n(s[0] + 2)} ${n(s[1])}L${n(s[0])} ${n(s[1] + 1.6)}L${n(s[0] - 2)} ${n(s[1])}Z`, colour));
      l.add(fill(`M${n(s[0])} ${n(s[1] - 2.2)}L${n(s[0] + 0.9)} ${n(s[1] - 0.7)}L${n(s[0] - 0.9)} ${n(s[1] - 0.7)}Z`, '#ffffff', alpha(0.7)));
    });
  }
  // The light rising off the gold: bright where it leaves the mound, fading as it rises, inside the rim.
  const lift = l.oval(
    [
      [0, LIGHT.hot, 0.95],
      [0.25, LIGHT.core, 0.7],
      [0.6, LIGHT.glow, 0.28],
      [1, LIGHT.glow, 0],
    ],
    [MOUTH[0], MOUTH[1] - 4],
    34,
    20,
    -6,
    [MOUTH[0], MOUTH[1] + 6],
  );
  const rising: Pt[] = [[fl[0] - 6, fl[1] + 6], [fr[0] + 4, fr[1] + 6], [br[0] + 6, br[1] - 34], [bl[0] - 6, bl[1] - 34]];
  l.seen(rising);
  l.add(fill(poly(rising), lift));
  l.add('</g>');
  // The rim lit from inside: its inner edges bright, the light falling off across its top.
  const rimLight = l.oval(
    [
      [0, LIGHT.core, 0.7],
      [0.7, LIGHT.glow, 0.45],
      [1, LIGHT.far, 0],
    ],
    MOUTH,
    44,
    15,
    -8,
  );
  const band = level(X0 - BAND, X1 + BAND, Z0 - BAND, Z1 + BAND, H).map(at);
  l.add(fill(poly(band) + poly([fl, fr, br, bl]), rimLight, ' fill-rule="evenodd"'));
  l.add(stroke(line([bl, fl, fr, br]), LIGHT.core, 0.8, strokeAlpha(0.9)));
  l.add(stroke(line([fl, fr]), LIGHT.hot, 0.45, strokeAlpha(0.9)));
  l.seen(band);
  return l.box(1);
}

/**
 * The column of light out of the open chest: it rises straight up out of the mouth, as wide as the opening at its foot
 * and a little wider as it climbs, fading to nothing. A few brighter shafts run up inside it, each from its own place
 * along the mouth. Its edges are soft because it is laid as nested veils rather than blurred. The box is centred on
 * the mouth, where renderers grow it.
 */
function raysLayer(l: Layer): ChestBox {
  const [mx, my] = MOUTH;
  const inner = INNER.map(at);
  const xs = inner.map((q) => q[0]);
  const left = Math.min(...xs) + 2;
  const right = Math.max(...xs) - 2;
  const foot = my + 2;
  const top = my - RAYS_H;
  const rise = l.linear(
    [
      [0, LIGHT.core, 1],
      [0.3, LIGHT.core, 0.88],
      [0.6, LIGHT.glow, 0.52],
      [0.85, LIGHT.far, 0.18],
      [1, LIGHT.far, 0],
    ],
    [mx, foot],
    [mx, top],
  );
  // The veils: each a little narrower and the same fade, so the middle is brightest and the edges die away.
  const veil = (inset: number, spread: number): string => {
    const [l0, r0] = [left + inset, right - inset];
    const half = (r0 - l0) / 2;
    const c = (l0 + r0) / 2;
    return poly([
      [l0, foot],
      [r0, foot],
      [c + half * spread, top],
      [c - half * spread, top],
    ]);
  };
  // The haze stays off the open lid, which stands solid behind the column; only the shafts cross in front of it.
  const offLid = l.clip(`M${n(mx - 200)} ${n(my - 200)}H${n(mx + 200)}V${n(my + 200)}H${n(mx - 200)}Z${poly(OPEN_LID_HULL)}`, true);
  l.add(`<g clip-path="url(#${offLid})">`);
  for (const [inset, spread, opacity] of VEILS) l.add(fill(veil(inset, spread), rise, alpha(opacity)));
  l.add('</g>');
  // The shafts, leaning out a touch from a point under the box, so together they open upward.
  const focus: Pt = [mx, my + 260];
  const shafts: string[] = [];
  const dim: string[] = [];
  for (const [along, reach, w, strength] of SHAFTS) {
    const base: Pt = [left + ((along + 1) / 2) * (right - left), foot];
    const len = Math.hypot(base[0] - focus[0], base[1] - focus[1]);
    const [ux, uy] = [(base[0] - focus[0]) / len, (base[1] - focus[1]) / len];
    const far: Pt = [base[0] + ux * RAYS_H * reach, base[1] + uy * RAYS_H * reach];
    const d = poly([
      [base[0] - w * 0.4, base[1]],
      [base[0] + w * 0.4, base[1]],
      [far[0] + w / 2, far[1]],
      [far[0] - w / 2, far[1]],
    ]);
    shafts.push(`<path d="${d}" fill="${rise}" fill-opacity="${n2(strength)}"/>`);
    dim.push(`<path d="${d}" fill="${rise}" fill-opacity="${n2(strength * 0.55)}"/>`);
  }
  // In front of the dark lid the shafts are softer, so they read as light passing it rather than bars across it.
  const onLid = l.clip(poly(OPEN_LID_HULL));
  l.add(`<g clip-path="url(#${offLid})">${shafts.join('')}</g><g clip-path="url(#${onLid})">${dim.join('')}</g>`);
  const half = Math.ceil(Math.max(mx - (left - 30), right + 30 - mx));
  const tall = Math.ceil(Math.max(my - top + 4, foot - my + 4));
  return { x: mx - half, y: my - tall, w: half * 2, h: tall * 2 };
}
/** How high the column rises above the mouth. */
const RAYS_H = 92;
/** The column's veils: how far in from the mouth's ends each starts, how much wider it ends, and how strong it is. */
const VEILS: readonly (readonly [number, number, number])[] = [
  [-2, 1.26, 0.11],
  [2, 1.22, 0.13],
  [6, 1.18, 0.15],
  [10, 1.15, 0.17],
  [14, 1.12, 0.19],
  [18, 1.09, 0.21],
  [22, 1.06, 0.22],
  [26, 1.03, 0.24],
];
/** The shafts: where along the mouth each starts (−1 its left end, 1 its right), how far it rises, how wide it ends and how bright it is. */
const SHAFTS: readonly (readonly [number, number, number, number])[] = [
  [-0.66, 0.6, 7, 0.34],
  [-0.34, 0.92, 11, 0.42],
  [-0.06, 0.74, 5, 0.55],
  [0.24, 1, 12, 0.4],
  [0.55, 0.68, 6, 0.46],
];

/**
 * The light spilling over the rim as the lid opens: a flat glow lying across the mouth, wider than the box, which shows
 * past its ends and over its rim. Its box is centred on the mouth, so renderers grow it about there.
 */
function bloomLayer(l: Layer): ChestBox {
  const [mx, my] = MOUTH;
  const slant = (Math.atan2(at([X1, H, 0])[1] - at([X0, H, 0])[1], at([X1, H, 0])[0] - at([X0, H, 0])[0]) * 180) / Math.PI;
  const glow = l.oval(
    [
      [0, LIGHT.hot, 0.9],
      [0.3, LIGHT.core, 0.6],
      [0.65, LIGHT.glow, 0.22],
      [1, LIGHT.far, 0],
    ],
    MOUTH,
    BLOOM_R,
    BLOOM_R * 0.24,
    slant,
  );
  l.add(`<ellipse cx="${n(mx)}" cy="${n(my)}" rx="${BLOOM_R}" ry="${n(BLOOM_R * 0.24)}" transform="rotate(${n(slant)} ${n(mx)} ${n(my)})" fill="${glow}"/>`);
  const r = BLOOM_R + 2;
  return { x: mx - r, y: my - r, w: r * 2, h: r * 2 };
}
const BLOOM_R = 44;

/**
 * The light that leaks out at the seam of a chest waiting to be opened: a thin bright crack where the lid meets the
 * box, along the front and round the end, glowing softly onto the metal either side, stronger on the finer chests.
 */
function seamLayer(l: Layer, b: Brush): ChestBox {
  const k = b.tint.seam;
  const y = H + 0.05;
  const run = [at(front(LX0 + 1, y, BAND)), at(front(LX1, y, BAND)), at([LX1, y, LR - 2])];
  const [a, c, e] = run as [Pt, Pt, Pt];
  const glowAlong = (p0: Pt, p1: Pt, w: number): void => {
    const [dx, dy] = [p1[0] - p0[0], p1[1] - p0[1]];
    const len = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / len, dx / len];
    const quad: Pt[] = [
      [p0[0] + nx * w, p0[1] + ny * w],
      [p1[0] + nx * w, p1[1] + ny * w],
      [p1[0] - nx * w, p1[1] - ny * w],
      [p0[0] - nx * w, p0[1] - ny * w],
    ];
    const mid: Pt = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    const grad = l.linear(
      [
        [0, LIGHT.far, 0],
        [0.5, LIGHT.glow, 0.75 * k],
        [1, LIGHT.far, 0],
      ],
      [mid[0] + nx * w, mid[1] + ny * w],
      [mid[0] - nx * w, mid[1] - ny * w],
    );
    l.add(fill(poly(quad), grad));
    l.seen(quad);
  };
  glowAlong(a, c, 4.2);
  glowAlong(c, e, 3.4);
  const crack = l.linear(
    [
      [0, LIGHT.core, 0],
      [0.12, LIGHT.core, k],
      [0.88, LIGHT.core, k],
      [1, LIGHT.core, 0.4 * k],
    ],
    a,
    e,
  );
  l.add(`<path d="${line(run)}" stroke="${crack}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
  return l.box(0.5);
}

/** The gold thrown up as the chest opens, coins turning as they fly, all within the column over the mouth. */
function sparkleLayer(l: Layer): ChestBox {
  const [mx, my] = MOUTH;
  for (const [dx, dy, r, tilt, lean] of THROWN) {
    const [x, y] = [mx + dx, my + dy];
    const t = ` transform="rotate(${n(tilt)} ${n(x)} ${n(y)})"`;
    l.add(`<ellipse cx="${n(x + 0.5)}" cy="${n(y + 0.5)}" rx="${n(r)}" ry="${n(r * lean)}" fill="${COIN.shade}"${t}/>`);
    l.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * 0.9)}" ry="${n(r * lean * 0.88)}" fill="${COIN.face}"${t}/>`);
    l.add(`<ellipse cx="${n(x - r * 0.25)}" cy="${n(y - r * lean * 0.3)}" rx="${n(r * 0.4)}" ry="${n(r * lean * 0.3)}" fill="${COIN.high}"${t}/>`);
  }
  return CHEST_VIEW;
}
/** Each thrown coin: its place from the mouth, its size, its turn and how far it faces us (1 full on). */
const THROWN: readonly (readonly [number, number, number, number, number])[] = [
  [-17, -30, 3.6, -25, 0.55],
  [11, -46, 3.2, 30, 0.9],
  [24, -24, 3.4, 60, 0.35],
  [-3, -55, 2.8, -10, 0.7],
  [-27, -16, 3, 15, 0.8],
];

/** One glint where the light catches metal or gold: a hard spark with a short cross of light, and no halo. */
function twinkleLayer(l: Layer, t: ChestTwinkle): ChestBox {
  const [x, y] = t.at;
  const r = t.r;
  const arm = (dx: number, dy: number, w: number): string =>
    `M${n(x - dx)} ${n(y - dy)}Q${n(x + dy * w)} ${n(y - dx * w)} ${n(x + dx)} ${n(y + dy)}Q${n(x - dy * w)} ${n(y + dx * w)} ${n(x - dx)} ${n(y - dy)}Z`;
  l.add(fill(arm(r, 0, 0.09) + arm(0, r * 0.8, 0.09), LIGHT.core));
  l.add(fill(arm(r * 0.42, r * 0.42, 0.12) + arm(r * 0.42, -r * 0.42, 0.12), LIGHT.core, alpha(0.6)));
  l.add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 0.16)}" fill="#ffffff"/>`);
  return { x: x - r, y: y - r, w: r * 2, h: r * 2 };
}

/** One mote of light rising up the column: a soft round speck, brightest in its middle. */
function moteLayer(l: Layer, m: ChestMote): ChestBox {
  const glow = l.radial(
    [
      [0, '#ffffff', 1],
      [0.45, LIGHT.core, 0.75],
      [1, LIGHT.glow, 0],
    ],
    [m.x, m.y],
    m.r,
  );
  l.add(`<circle cx="${n(m.x)}" cy="${n(m.y)}" r="${n(m.r)}" fill="${glow}"/>`);
  return { x: m.x - m.r, y: m.y - m.r, w: m.r * 2, h: m.r * 2 };
}

// ─────────────────────────────────────────────────────────────── the drawing

const isTier = (tier: unknown): tier is ChestTier => tier === 'common' || tier === 'rare' || tier === 'epic';

function brush(tier: ChestTier, size: number): Brush {
  return { tint: CHEST_TINTS[tier], detail: detailOf(size) };
}

/** One layer, drawn with its own ids; `rich` when it is drawn large enough for its fine shading. */
function layer(id: ChestLayerId, prefix: string, draw: (l: Layer) => ChestBox, rich = true): ChestLayer {
  const l = new Layer(`${prefix}${id}`, rich);
  const box = draw(l);
  return { id, box, markup: l.markup() };
}

/** The chest at `tier` as layers a renderer stacks and animates; `size` is the shut chest's display width. */
export function chestDrawing(tier: ChestTier, opts: ChestOptions = {}): ChestDrawing {
  if (!isTier(tier)) throw new RangeError(`art: no chest for tier ${String(tier)}`);
  const size = opts.size ?? 96;
  if (!Number.isFinite(size) || size <= 0) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const b = brush(tier, size);
  const prefix = prefixFor(opts.idPrefix, 'chest', tier, b.detail);
  const rich = b.detail === 2;
  return {
    tier,
    view: CHEST_VIEW,
    box: CHEST_BOX,
    hinge: HINGE,
    mouth: MOUTH,
    layers: {
      shadow: layer('shadow', prefix, shadowLayer),
      bloom: layer('bloom', prefix, bloomLayer),
      lidOpen: layer('lidOpen', prefix, (l) => lidOpenLayer(l, b), rich),
      rays: layer('rays', prefix, raysLayer),
      body: layer('body', prefix, (l) => bodyLayer(l, b), rich),
      light: layer('light', prefix, (l) => lightLayer(l, b)),
      lock: layer('lock', prefix, (l) => lockLayer(l, b), rich),
      glint: layer('glint', prefix, (l) => glintLayer(l, 0.5)),
      lid: layer('lid', prefix, (l) => lidLayer(l, b), rich),
      seam: layer('seam', prefix, (l) => seamLayer(l, b)),
      sparkle: layer('sparkle', prefix, sparkleLayer),
    },
  };
}

/** The hasp's glint at `phase` (0–1) as its own layer; renderers step through phases. */
export function chestGlint(phase: number, opts: { idPrefix?: string } = {}): ChestLayer {
  if (!Number.isFinite(phase) || phase < 0 || phase > 1) throw new RangeError(`art: phase must be 0–1, got ${String(phase)}`);
  const prefix = prefixFor(opts.idPrefix, 'chestglint', n2(phase));
  return layer('glint', prefix, (l) => glintLayer(l, phase));
}

/** A glint that flares round an open chest: where it is, how big, and how far into the loop it starts (a share). */
export interface ChestTwinkle {
  at: Pt;
  r: number;
  delay: number;
}
/**
 * The glints round an open chest, in the drawing's units, each where the light from inside catches something: the
 * lid's lip and its end's frame, the near post's top and the gold. Each flares and fades once a loop
 * (`CHEST_TWINKLE_MS`), at its own moment.
 */
export const CHEST_TWINKLES: readonly ChestTwinkle[] = [
  { at: roundPt(at(swing(front(LX0 + 1.5, H, BAND), OPEN_DEG))), r: 4.5, delay: 0 },
  { at: roundPt(at(swing(front(LX1, H, BAND), OPEN_DEG))), r: 3.5, delay: 0.37 },
  { at: roundPt(at(front(X1 + POST, H, POST))), r: 5, delay: 0.66 },
  { at: roundPt(at([-14, heap(-14, -3) + 0.8, -3])), r: 3, delay: 0.2 },
  { at: roundPt(at([17, heap(17, 4) + 0.8, 4])), r: 2.6, delay: 0.83 },
  { at: roundPt(at(swing([LX1 + 0.3, H + LIP + RISE * 0.6, -LR * 0.8], OPEN_DEG))), r: 3.8, delay: 0.52 },
];
/** One glint's loop: a quick flare, a slower fade, and a rest. */
export const CHEST_TWINKLE_MS = 2400;

/** A mote of light rising out of an open chest: where it starts, how big it is, how far it rises, and when in the loop it starts (a share). */
export interface ChestMote {
  x: number;
  y: number;
  r: number;
  rise: number;
  delay: number;
}
/** The motes, starting just over the mouth and drifting up the column, each once a loop (`CHEST_MOTE_MS`). */
export const CHEST_MOTES: readonly ChestMote[] = [
  { x: round1(MOUTH[0] - 18), y: round1(MOUTH[1] - 6), r: 1.3, rise: 44, delay: 0 },
  { x: round1(MOUTH[0] - 5), y: round1(MOUTH[1] - 10), r: 1.8, rise: 60, delay: 0.42 },
  { x: round1(MOUTH[0] + 9), y: round1(MOUTH[1] - 7), r: 1.1, rise: 38, delay: 0.2 },
  { x: round1(MOUTH[0] + 21), y: round1(MOUTH[1] - 9), r: 1.5, rise: 52, delay: 0.66 },
  { x: round1(MOUTH[0] - 11), y: round1(MOUTH[1] - 4), r: 1, rise: 34, delay: 0.82 },
  { x: round1(MOUTH[0] + 14), y: round1(MOUTH[1] - 12), r: 1.2, rise: 48, delay: 0.3 },
];
export const CHEST_MOTE_MS = 3000;

/** The `i`th glint as its own layer, its box round it so renderers can flare it about its middle. */
export function chestTwinkle(i: number, opts: { idPrefix?: string } = {}): ChestLayer {
  const t = CHEST_TWINKLES[i];
  if (!t) throw new RangeError(`art: no chest twinkle ${String(i)}`);
  return layer('twinkle', prefixFor(opts.idPrefix, 'chesttwinkle', i), (l) => twinkleLayer(l, t));
}

/** The `i`th rising mote as its own layer, drawn where it starts. */
export function chestMote(i: number, opts: { idPrefix?: string } = {}): ChestLayer {
  const m = CHEST_MOTES[i];
  if (!m) throw new RangeError(`art: no chest mote ${String(i)}`);
  return layer('mote', prefixFor(opts.idPrefix, 'chestmote', i), (l) => moteLayer(l, m));
}

/** A layer as a standalone picture with its box as viewBox, for renderers that stack layers themselves. */
export function chestLayerSvg(l: ChestLayer): string {
  const { x, y, w, h } = l.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">${l.markup}</svg>`;
}

/** The layers a shut chest shows, and an open one. */
const SHUT: readonly ChestPartId[] = ['shadow', 'body', 'lock', 'lid'];
const OPENED: readonly ChestPartId[] = ['shadow', 'lidOpen', 'rays', 'body', 'light', 'lock'];

/**
 * The whole chest in one picture, shut or open, on the 120 × 120 canvas, each layer in a group named by `data-part` so
 * a page can animate the groups; `allLayers` includes every layer, hidden or not, for a page that toggles them itself.
 */
export function chestSvg(opts: ChestSvgOptions): string {
  const { tier, open = false, allLayers = false } = opts;
  const drawing = chestDrawing(tier, opts);
  const size = opts.size ?? 96;
  const shown = allLayers ? CHEST_LAYERS : open ? OPENED : SHUT;
  const t = `${prefixFor(opts.idPrefix, 'chest', tier, detailOf(size))}t`;
  const groups = shown.map((id) => `<g data-part="${id}">${drawing.layers[id].markup}</g>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}" role="img" aria-labelledby="${t}">` +
    `<title id="${t}">${escapeXml(opts.title ?? 'Chest')}</title>${groups}</svg>`
  );
}

// ─────────────────────────────────────────────────────────────── the lid's lift

/** A flat move of a layer about the hinge: shifted, turned, sheared and stretched, in the drawing's units and degrees. */
export interface ChestPose {
  x: number;
  y: number;
  rotate: number;
  skew: number;
  scaleX: number;
  scaleY: number;
}

/**
 * The shut lid lifted `deg` on its hinge as one flat move of its picture about `hinge`, written as CSS and the phone
 * write it (`translate rotate skewX scale`): the nearest a flat move comes to the solid lid turning, fitted to points
 * round the lid. A plain turn about one point cannot do it, since the hinge runs aslant across the picture; it would
 * sink one end of the lid into the box.
 */
export function chestLidPose(deg: number): ChestPose {
  if (!Number.isFinite(deg)) throw new RangeError(`art: deg must be a number, got ${String(deg)}`);
  if (deg === 0) return { x: 0, y: 0, rotate: 0, skew: 0, scaleX: 1, scaleY: 1 };
  const [hx, hy] = HINGE;
  // Least squares for x' = a x + c y + e and y' = b x + d y + f, about the hinge.
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const rx = [0, 0, 0];
  const ry = [0, 0, 0];
  for (const q of LID_SAMPLES) {
    const [x0, y0] = at(q);
    const [x1, y1] = at(swing(q, deg));
    const row = [x0 - hx, y0 - hy, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) m[i * 3 + j] = (m[i * 3 + j] as number) + (row[i] as number) * (row[j] as number);
      rx[i] = (rx[i] as number) + (row[i] as number) * (x1 - hx);
      ry[i] = (ry[i] as number) + (row[i] as number) * (y1 - hy);
    }
  }
  const [a, c, e] = solve3(m, rx);
  const [b, d, f] = solve3(m, ry);
  // Split [[a c] [b d]] into a turn, then a shear along x, then a stretch.
  const phi = Math.atan2(b, a);
  const scaleX = Math.hypot(a, b);
  const scaleY = -Math.sin(phi) * c + Math.cos(phi) * d;
  const shear = (Math.cos(phi) * c + Math.sin(phi) * d) / scaleY;
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  return { x: r3(e), y: r3(f), rotate: r3((phi * 180) / Math.PI), skew: r3((Math.atan(shear) * 180) / Math.PI), scaleX: r3(scaleX), scaleY: r3(scaleY) };
}
/** Points round the shut lid: its foot, its lip and the barrel's boards, along its length. */
const LID_SAMPLES: readonly V3[] = [LX0, 0, LX1].flatMap((x) => [[x, H, -LR] as V3, [x, H, LR] as V3, ...BOARDS.map((t) => barrel(x, t))]);
/** Solves a 3 × 3 system by Cramer's rule. */
function solve3(m: readonly number[], r: readonly number[]): [number, number, number] {
  const det = (k: readonly number[]): number =>
    (k[0] as number) * ((k[4] as number) * (k[8] as number) - (k[5] as number) * (k[7] as number)) -
    (k[1] as number) * ((k[3] as number) * (k[8] as number) - (k[5] as number) * (k[6] as number)) +
    (k[2] as number) * ((k[3] as number) * (k[7] as number) - (k[4] as number) * (k[6] as number));
  const whole = det(m);
  const swap = (col: number): number[] => m.map((v, i) => (i % 3 === col ? (r[Math.floor(i / 3)] as number) : v));
  return [det(swap(0)) / whole, det(swap(1)) / whole, det(swap(2)) / whole];
}

// ─────────────────────────────────────────────────────────────── the hop

/**
 * How a chest opens: the whole chest hops. It crouches with a shiver, springs up stretching, the lid bursts open at the
 * top, it lands wide and short, rebounds and settles while the lid rocks back and the gold flies; one second in all.
 * Values are shares of `CHEST_HOP_MS`, so the phone (one value run through them) and the web (keyframes at the same
 * shares, quests.css) play the same hop, and it can be tested without a screen. Everything but the shadow moves as one
 * piece about `CHEST_FOOT`, which squash and stretch keep still; the shadow stays on the ground and shrinks in the air.
 */
export const CHEST_HOP_MS = 1000;
/** The point the chest stands on, in the drawing's units. */
export const CHEST_FOOT: Pt = roundPt(at([0, 0, 0]));

/** The body at one moment of the hop: height (a share of its box's height, up), width and height scale, and lean. */
export interface ChestHopFrame {
  at: number;
  rise: number;
  wide: number;
  tall: number;
  tilt: number;
}

export const CHEST_HOP: readonly ChestHopFrame[] = [
  { at: 0, rise: 0, wide: 1, tall: 1, tilt: 0 },
  // The crouch, with a shiver.
  { at: 0.12, rise: 0, wide: 1.1, tall: 0.86, tilt: 0 },
  { at: 0.15, rise: 0, wide: 1.1, tall: 0.86, tilt: -3 },
  { at: 0.18, rise: 0, wide: 1.1, tall: 0.86, tilt: 3 },
  { at: 0.21, rise: 0, wide: 1.1, tall: 0.86, tilt: -2 },
  { at: 0.24, rise: 0, wide: 1.08, tall: 0.9, tilt: 0 },
  // Up, stretching; the lid bursts open at the top of the hop.
  { at: 0.34, rise: 0.24, wide: 0.92, tall: 1.12, tilt: 0 },
  { at: 0.44, rise: 0.3, wide: 0.96, tall: 1.06, tilt: 0 },
  { at: 0.52, rise: 0.2, wide: 0.94, tall: 1.1, tilt: 0 },
  // The landing, wide and short, then settling.
  { at: 0.6, rise: 0, wide: 1.14, tall: 0.84, tilt: 0 },
  { at: 0.72, rise: 0, wide: 0.97, tall: 1.05, tilt: 0 },
  { at: 0.84, rise: 0, wide: 1.01, tall: 0.98, tilt: 0 },
  { at: 1, rise: 0, wide: 1, tall: 1, tilt: 0 },
];

/** One part's values through the hop as `[share of the hop, value]` points, linear between them. */
export type ChestHopCurve = readonly (readonly [number, number])[];

/** When the chest lands: the impact, the widening ring and the thrown gold. */
export const CHEST_HOP_LAND = 0.6;
/**
 * The lid, 0 shut to 1 open as the renderers read it: shut through the crouch, lifted ajar on its hinge as the chest
 * springs (to `CHEST_LID_AJAR`, with the light pouring out of the gap), then thrown open at the top of the hop, past
 * open on landing and rocking back.
 */
export const CHEST_HOP_LID: ChestHopCurve = [
  [0, 0],
  [0.26, 0],
  [0.32, 0.3],
  [0.4, 0.36],
  [0.5, 1],
  [0.62, 1.18],
  [0.74, 0.94],
  [0.86, 1.02],
  [1, 1],
];
/** The inner light, 0 to 1: bright in the gap as soon as the lid lifts, full once it is open. */
export const CHEST_HOP_LIGHT: ChestHopCurve = [
  [0, 0],
  [0.26, 0],
  [0.32, 0.85],
  [0.4, 0.9],
  [0.56, 1],
  [1, 1],
];
/**
 * How the shut lid moves until it gives way to the open one, turning on its hinge with its front up: lifted ajar at 0.3
 * on the lid's curve, swung further and gone by 0.6. Degrees, and units it jumps up as well.
 */
export const CHEST_LID_AJAR = { at: 0.3, deg: 16, rise: 2 } as const;
export const CHEST_LID_AWAY = { at: 0.6, deg: 24, rise: 6 } as const;
/**
 * The shut lid at a value of the lid's curve as it opens: its pose (`chestLidPose`, with its jump) and its opacity,
 * whole until 0.35 and gone by `CHEST_LID_AWAY.at`.
 */
export function chestLidAway(v: number): { pose: ChestPose; opacity: number } {
  const { at: a, deg: d1, rise: r1 } = CHEST_LID_AJAR;
  const { at: b, deg: d2, rise: r2 } = CHEST_LID_AWAY;
  const k = Math.max(0, v);
  const [deg, rise] = k <= a ? [(k / a) * d1, (k / a) * r1] : [d1 + (Math.min(k, b) - a) / (b - a) * (d2 - d1), r1 + (Math.min(k, b) - a) / (b - a) * (r2 - r1)];
  const pose = chestLidPose(deg);
  const opacity = k <= 0.35 ? 1 : k >= b ? 0 : 1 - (k - 0.35) / (b - 0.35);
  return { pose: { ...pose, y: Math.round((pose.y - rise) * 1000) / 1000 }, opacity };
}
/**
 * How the open lid comes in as the shut one goes, standing up off its hinge: it shows from `from` on the lid's curve,
 * whole by `full`, rising from `squash` of its height to all of it as the curve reaches 1, as a lid swinging up from
 * flat grows taller to the eye. Past 1 it leans back by `lean` degrees a unit and looks a little shorter, so it rocks
 * on its hinge with the weight of a heavy lid as the chest lands.
 */
export const CHEST_LID_RISE = { from: 0.4, full: 0.65, squash: 0.3, lean: 30, settle: 0.5 } as const;
/** The open lid's opacity, height (a share of its own) and lean in degrees at a value of the lid's curve. */
export function chestLidRise(v: number): { opacity: number; tall: number; lean: number } {
  const { from, full, squash, lean, settle } = CHEST_LID_RISE;
  const opacity = Math.min(1, Math.max(0, (v - from) / (full - from)));
  if (v <= 1) return { opacity, tall: squash + (1 - squash) * Math.max(0, (v - from) / (1 - from)), lean: 0 };
  return { opacity, tall: 1 - (v - 1) * settle, lean: (v - 1) * lean };
}
/** The column's strength, 0 to 1: leaking out of the gap as the lid lifts, then full as it opens. */
export const CHEST_HOP_RAYS: ChestHopCurve = [
  [0, 0],
  [0.26, 0],
  [0.32, 0.55],
  [0.4, 0.6],
  [0.5, 1],
  [1, 1],
];
/** How far the column reaches, a share of its full height: short in the gap, shooting up as the lid opens, then settling. */
export const CHEST_HOP_RAYS_REACH: ChestHopCurve = [
  [0, 0.3],
  [0.26, 0.3],
  [0.4, 0.5],
  [0.52, 1.12],
  [0.66, 1],
  [1, 1],
];
/** The light over the rim (the bloom), 0 to 1: a glow at the gap, a flash as the lid opens, then a steady light. */
export const CHEST_HOP_BLOOM: ChestHopCurve = [
  [0, 0],
  [0.26, 0],
  [0.34, 0.5],
  [0.42, 0.55],
  [0.5, 1],
  [0.64, 1],
  [0.84, 0.78],
  [1, 0.78],
];
/** The bloom's size, 1 its own: small at the gap, swelling past full with the flash, then settling. */
export const CHEST_HOP_BLOOM_SIZE: ChestHopCurve = [
  [0, 0.45],
  [0.26, 0.45],
  [0.42, 0.7],
  [0.54, 1.28],
  [0.72, 1],
  [1, 1],
];
/** The shadow's scale, 1 at rest: smallest at the top of the hop, pressed wide on landing. */
export const CHEST_HOP_SHADOW: ChestHopCurve = [
  [0, 1],
  [0.24, 1.04],
  [0.44, 0.8],
  [0.6, 1.1],
  [0.72, 1],
  [1, 1],
];
/** The thrown gold, 0 to 1 through its flight, from the landing to the end of the hop. */
export const CHEST_HOP_SPARKLE: ChestHopCurve = [
  [0, 0],
  [CHEST_HOP_LAND - 0.02, 0],
  [1, 1],
];

/** The light along the seam through the hop: brightening through the crouch as if it would burst, at full in the gap while the lid is ajar, gone once it is thrown open. */
export const CHEST_HOP_SEAM: ChestHopCurve = [
  [0, 0.35],
  [0.12, 0.85],
  [0.24, 1],
  [0.4, 1],
  [0.46, 0],
  [1, 0],
];

// ─────────────────────────────────────────────────────────────── the knock

/**
 * How a chest waiting to be opened knocks, as if something inside wanted out: twice the lid jumps a little on its hinge
 * and drops back, quick up and falling under its weight, the light at the seam flaring as it lifts, and the box
 * squatting a touch on each landing; then it rests, glowing softly at the seam. One loop of `CHEST_KNOCK_MS`, values
 * at shares of it as the hop's are, so both apps play the same knock. `lid` is a share of `CHEST_KNOCK_LIFT`.
 */
export const CHEST_KNOCK_MS = 3600;
/** The lid at full lift: turned this many degrees on its hinge, its front up, and jumped up this many units. */
export const CHEST_KNOCK_LIFT = { deg: 6, rise: 1 } as const;
/** The lid's pose at `lift` of its full knock (0 to 1). */
export function chestKnockPose(lift: number): ChestPose {
  const pose = chestLidPose(lift * CHEST_KNOCK_LIFT.deg);
  return { ...pose, y: Math.round((pose.y - lift * CHEST_KNOCK_LIFT.rise) * 1000) / 1000 };
}

export interface ChestKnockFrame {
  at: number;
  /** The lid's lift, 0 shut to 1 at full lift. */
  lid: number;
  /** The seam's light, 0 to 1. */
  seam: number;
  /** The box's width and height scale about its foot. */
  wide: number;
  tall: number;
}

export const CHEST_KNOCK: readonly ChestKnockFrame[] = [
  { at: 0, lid: 0, seam: 0.35, wide: 1, tall: 1 },
  // The first knock: up quick, easing at the top, falling faster and faster, landing with a squat.
  { at: 0.012, lid: 0.62, seam: 0.8, wide: 0.995, tall: 1.008 },
  { at: 0.024, lid: 0.93, seam: 1, wide: 0.993, tall: 1.012 },
  { at: 0.032, lid: 1, seam: 1, wide: 0.993, tall: 1.012 },
  { at: 0.044, lid: 0.78, seam: 0.95, wide: 0.996, tall: 1.006 },
  { at: 0.056, lid: 0.28, seam: 0.85, wide: 1, tall: 1 },
  { at: 0.062, lid: 0, seam: 0.7, wide: 1.022, tall: 0.972 },
  // The second, smaller.
  { at: 0.074, lid: 0.4, seam: 0.85, wide: 1.004, tall: 0.996 },
  { at: 0.084, lid: 0.56, seam: 0.95, wide: 0.997, tall: 1.004 },
  { at: 0.094, lid: 0.4, seam: 0.9, wide: 0.998, tall: 1.002 },
  { at: 0.106, lid: 0.05, seam: 0.8, wide: 1, tall: 1 },
  { at: 0.11, lid: 0, seam: 0.75, wide: 1.014, tall: 0.982 },
  // A last rattle, then rest.
  { at: 0.122, lid: 0.1, seam: 0.7, wide: 1.002, tall: 0.998 },
  { at: 0.134, lid: 0, seam: 0.65, wide: 1, tall: 1 },
  { at: 0.4, lid: 0, seam: 0.35, wide: 1, tall: 1 },
  { at: 1, lid: 0, seam: 0.35, wide: 1, tall: 1 },
];

/** A curve's value at `share` of the hop, linear between points and held flat beyond its ends. */
export function chestHopAt(curve: ChestHopCurve, share: number): number {
  const first = curve[0];
  const last = curve[curve.length - 1];
  if (first === undefined || last === undefined) throw new RangeError('art: an empty hop curve');
  if (share <= first[0]) return first[1];
  if (share >= last[0]) return last[1];
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i] as readonly [number, number];
    if (share > t1) continue;
    const [t0, v0] = curve[i - 1] as readonly [number, number];
    return t1 === t0 ? v1 : v0 + ((share - t0) / (t1 - t0)) * (v1 - v0);
  }
  return last[1];
}
