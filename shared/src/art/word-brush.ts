/**
 * The brush the word pictures are painted with (word-pictures.ts and the word-things files): the colours of the valley
 * as three-step tones, the shapes things are made of, and flat fills and lines that know a dark card from a light one.
 */
import { mix, n, n2, type Pt } from './svg.js';
import { VALLEY, dusk, ellipsePath, warm } from './valley.js';

// ───────────────────────────────────────────────────────────── colours

/** A form's three tones: its face, its one step of shade, and its patch of light. */
export type Tone = readonly [face: string, shade: string, light: string];

export const RED: Tone = ['#e0503f', '#b5382c', '#f08b7e'];
export const LEAF: Tone = [VALLEY.leaf, VALLEY.leafShade, VALLEY.leafLight];
export const GRASS: Tone = ['#b3d184', '#93b566', '#cfe3a4'];
export const BARK: Tone = [VALLEY.trunk, '#664026', '#a8774e'];
export const WOOD: Tone = ['#b8804d', '#8a5a33', '#d6a46f'];
export const STRAW: Tone = ['#e3b866', '#b98b3c', '#f4d996'];
export const CLAY: Tone = ['#d58f55', '#a6632f', '#ecb37f'];
export const WALL: Tone = [VALLEY.wall, VALLEY.wallSide, VALLEY.roof];
export const ROOF: Tone = [VALLEY.red, VALLEY.redDark, '#dc6b5c'];
export const GOLD: Tone = [VALLEY.gold, VALLEY.goldDark, VALLEY.goldLight];
export const SUN: Tone = ['#f7c63c', '#e29a24', '#fde49a'];
export const BLUE: Tone = [VALLEY.gate, VALLEY.gateDark, '#7fb4e2'];
export const GLASS: Tone = ['#e1eff5', '#b3cdd8', '#ffffff'];
export const WATER: Tone = ['#5aaee0', '#3a86bf', '#cdeaf6'];
export const WHITE: Tone = ['#f6f2ea', '#d6cdbd', '#ffffff'];
export const PAPER: Tone = ['#fbf1dc', '#e2cfaa', '#fffaf0'];
export const STONE: Tone = ['#a9acb3', '#80848c', '#cdd0d5'];
export const COPPER: Tone = ['#cd7c3e', '#9a5326', '#eaa96d'];
export const STEEL: Tone = ['#c5ccd5', '#949dab', '#eef1f5'];
export const WOOL: Tone = [VALLEY.wool, VALLEY.woolShade, '#ffffff'];
/** The near-black of an animal's face and hooves, a phone, a pupil; never pure black. */
export const INK = VALLEY.ink;
export const PINK = '#f2b0a2';
export const TONGUE = '#e8798a';
export const CREAM = '#f6e3b0';
export const SKY_PANE = '#c4e4f1';
/** A window lit by evening, as the valley's houses are. */
export const LAMP = '#f2c35c';

/** The shade patch things stand on: the valley's shaded earth, soft enough for any card. */
export const GROUND = VALLEY.earthShade;

/** How dark a colour looks, 0 (black) to 1 (white). */
export function luma(hex: string): number {
  const v = parseInt(hex.slice(1), 16);
  return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
}

/** A day colour on a dark card: moved a little toward the dusk violet, and lifted toward a pale lilac if that would leave it too dark. */
export function night(hex: string): string {
  const m = dusk(hex, true, 0.18);
  const y = luma(m);
  return y < 0.38 ? mix(m, '#d9d3f2', Math.min(0.55, (0.38 - y) * 1.4)) : m;
}

// ───────────────────────────────────────────────────────────── shapes

export const f = n;
export type Rand = () => number;

/** A circle as a path, so many can share one element. */
export const O = (cx: number, cy: number, r: number): string => ellipsePath(cx, cy, r, r);
export const E = ellipsePath;

/** An ellipse turned `deg` degrees about its centre, as a path. */
export function oval(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a) * rx, Math.sin(a) * rx];
  const arc = `A${f(rx)} ${f(ry)} ${f(deg)} 1 0`;
  return `M${f(cx - dx)} ${f(cy - dy)}${arc} ${f(cx + dx)} ${f(cy + dy)}${arc} ${f(cx - dx)} ${f(cy - dy)}Z`;
}

/** A rectangle with corners rounded by `r`, wound anticlockwise like the circles so the two join in one path. */
export function box(x: number, y: number, w: number, h: number, r = 0): string {
  if (r <= 0) return `M${f(x)} ${f(y)}v${f(h)}h${f(w)}v${f(-h)}Z`;
  const q = Math.min(r, w / 2, h / 2);
  const c = `a${f(q)} ${f(q)} 0 0 0`;
  return (
    `M${f(x + q)} ${f(y)}${c} ${f(-q)} ${f(q)}v${f(h - 2 * q)}${c} ${f(q)} ${f(q)}h${f(w - 2 * q)}` +
    `${c} ${f(q)} ${f(-q)}v${f(-(h - 2 * q))}${c} ${f(-q)} ${f(-q)}Z`
  );
}

/** A closed polygon through x, y pairs. */
export function poly(...xy: number[]): string {
  let d = '';
  for (let i = 0; i + 1 < xy.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${f(xy[i]!)} ${f(xy[i + 1]!)}`;
  return `${d}Z`;
}

/** A transform scaling a picture `k` times about its foot (cx, cy), so a small thing fills its card as a large one does. */
export const grow = (k: number, cx = 60, cy = 104): string => `matrix(${n2(k)} 0 0 ${n2(k)} ${f(cx * (1 - k))} ${f(cy * (1 - k))})`;

/** A diamond about a point: the lozenge of a kilim or a knitted band. */
export const diamond = (cx: number, cy: number, rx: number, ry: number): string => poly(cx, cy - ry, cx + rx, cy, cx, cy + ry, cx - rx, cy);

/** The large-arc and sweep flags for an arc round (cx, cy) from one point through another to a third. */
export function arcFlags(cx: number, cy: number, from: Pt, via: Pt, to: Pt): [number, number] {
  const turn = Math.PI * 2;
  const at = (p: Pt): number => Math.atan2(p[1] - cy, p[0] - cx);
  const norm = (a: number): number => ((a % turn) + turn) % turn;
  const span = norm(at(to) - at(from));
  if (norm(at(via) - at(from)) < span) return [span > Math.PI ? 1 : 0, 1];
  return [turn - span > Math.PI ? 1 : 0, 0];
}

/** The part of one circle another does not cover: a crescent moon, or the shade on a ball. */
export function lune(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number): string {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const [px, py] = [x1 + a * ux, y1 + a * uy];
  const i1: Pt = [px - h * uy, py + h * ux];
  const i2: Pt = [px + h * uy, py - h * ux];
  const [l1, s1] = arcFlags(x1, y1, i1, [x1 - r1 * ux, y1 - r1 * uy], i2);
  const [l2, s2] = arcFlags(x2, y2, i2, [x2 - r2 * ux, y2 - r2 * uy], i1);
  const p = (q: Pt): string => `${f(q[0])} ${f(q[1])}`;
  return `M${p(i1)}A${f(r1)} ${f(r1)} 0 ${l1} ${s1} ${p(i2)}A${f(r2)} ${f(r2)} 0 ${l2} ${s2} ${p(i1)}Z`;
}

/** Round puffs about an ellipse, with the ellipse filling their middle: wool, or a cloud. */
export function puffs(cx: number, cy: number, rx: number, ry: number, count: number, r: number, from = 0): string {
  let d = E(cx, cy, rx, ry);
  for (let i = 0; i < count; i++) {
    const a = from + (i / count) * Math.PI * 2;
    d += O(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, r);
  }
  return d;
}

/** A five-pointed star's points about a centre: points `r` out, inner corners `k` of that. */
export function starPoints(cx: number, cy: number, r: number, k: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * k;
    pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
  }
  return pts;
}

// ───────────────────────────────────────────────────────────── the brush

/** What a picture is painted with: flat fills and round-ended lines, every colour given as the day's and shown as the card needs. */
export class Brush {
  private out = '';

  constructor(readonly dark: boolean) {}

  /** A day colour as this picture shows it. */
  c(hex: string): string {
    return this.dark ? night(hex) : hex;
  }

  fill(d: string, hex: string, more = ''): void {
    this.out += `<path d="${d}" fill="${this.c(hex)}"${more}/>`;
  }

  /** Fire and embers, which keep their warmth on a dark card. */
  glow(d: string, hex: string): void {
    this.out += `<path d="${d}" fill="${warm(hex, this.dark)}"/>`;
  }

  /** A window or lamp: its day colour by day, lit warm by evening. */
  lit(d: string, day: string, evening: string): void {
    this.out += `<path d="${d}" fill="${this.dark ? warm(evening, true) : day}"/>`;
  }

  /** A filled shape whose corners are softened by a stroke in its own colour: a sun's rays. */
  round(d: string, hex: string, width: number): void {
    const c = this.c(hex);
    this.out += `<path d="${d}" fill="${c}" stroke="${c}" stroke-width="${f(width)}" stroke-linejoin="round"/>`;
  }

  /** A stroke for things that are lines: a stalk, seam, strap, whisker, steam. */
  line(d: string, hex: string, width: number, more = ''): void {
    this.out += `<path d="${d}" fill="none" stroke="${this.c(hex)}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
  }

  /** Short square-ended dashes along a line: weaving, a dotted route. */
  dash(d: string, hex: string, width: number, on: number, off: number, offset = 0, more = ''): void {
    const shift = offset ? ` stroke-dashoffset="${f(offset)}"` : '';
    this.out += `<path d="${d}" fill="none" stroke="${this.c(hex)}" stroke-width="${f(width)}" stroke-dasharray="${f(on)} ${f(off)}"${shift}${more}/>`;
  }

  /**
   * A form with one face and one step of shade: the whole shape in shade, and its face over it scaled `k` toward (ax, ay)
   * near the lit upper-left edge, so the shade shows as a band to the lower right.
   */
  form(d: string, t: Tone, ax: number, ay: number, k = 0.88, more = ''): void {
    this.fill(d, t[1], more);
    this.fill(d, t[0], `${more} transform="matrix(${n2(k)} 0 0 ${n2(k)} ${f(ax * (1 - k))} ${f(ay * (1 - k))})"`);
  }

  /**
   * A form with closely spaced parts (fingers, toes): its shade is the same shape offset down and right, so every part
   * keeps a crisp shadow edge and the gaps stay open.
   */
  cut(d: string, t: Tone, dx = 1.8, dy = 1.4): void {
    this.fill(d, t[1], ` transform="translate(${f(dx)} ${f(dy)})"`);
    this.fill(d, t[0]);
  }

  /** A translucent darkening over a many-coloured form (a ball, a folded map), as its step of shade. */
  shade(d: string, opacity = 0.16): void {
    this.out += `<path d="${d}" fill="${this.dark ? '#120e26' : '#3d2a1f'}" fill-opacity="${n2(opacity)}"/>`;
  }

  /** The soft patch of shade a thing stands on. */
  ground(rx: number, cx = 60, cy = 104): void {
    const colour = this.dark ? dusk(GROUND, true, 0.62) : GROUND;
    this.out += `<path d="${E(cx, cy, rx, rx * 0.15)}" fill="${colour}" fill-opacity="${this.dark ? '0.6' : '0.45'}"/>`;
  }

  /** Paints `draw` inside one transformed group. */
  group(transform: string, draw: () => void): void {
    this.out += `<g transform="${transform}">`;
    draw();
    this.out += '</g>';
  }

  toString(): string {
    return this.out;
  }
}

export type Draw = (b: Brush, random: Rand) => void;
