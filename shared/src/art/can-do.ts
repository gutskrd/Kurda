/**
 * What a guest can do, as three small toys that stand in stamps and rise out of their tops: a book with Hevalo's apple
 * on it for the lessons, a dictionary under a magnifier, and a game pad. Each toy is three pictures on one 120-unit
 * canvas, so an app can move them apart: the shade it stands on, the toy, and the one part that plays on its own when
 * tapped (the apple hops, the magnifier looks, the buttons light). `canDoStampSvg` draws the stamp a toy stands in and
 * says where the toy goes, so every picture places it alike.
 */
import { HUES, type HueName, type HueScheme } from '../hues.js';
import { letter, oval } from './ink.js';
import { stampBox, stampGlow, stampOutline, stampShapeFor } from './stamp.js';
import { CANVAS, mix, n, n2 as num, n3, prefixFor } from './svg.js';

export type CanDoToy = 'lessons' | 'dictionary' | 'games';

export const CAN_DO_TOYS: readonly CanDoToy[] = ['lessons', 'dictionary', 'games'];

/** A toy's pictures, each the whole canvas at `size`, and where on the canvas its part turns and where it rests. */
export interface CanDoLayers {
  /** The soft shade under the toy, which stays on the stamp while the toy lifts. */
  shadow: string;
  /** The toy without its moving part. */
  body: string;
  /** The part that plays on its own: the apple, the magnifier, the four buttons. */
  part: string;
  pivot: readonly [number, number];
  /** Where the part sits on the toy, which it squashes down onto when it lands. */
  rest: readonly [number, number];
}

/** The toys' canvas side, the line a toy stands on, and the highest any toy reaches, in canvas units. */
export const CAN_DO_CANVAS = CANVAS;
export const CAN_DO_GROUND = 104;
export const CAN_DO_TOP = 16;

/** Each form's three steps: its face, the one shade under it, and the one light on it. */
type Tone = readonly [face: string, shade: string, light: string];

const COVER: Tone = ['#4a87c9', '#346fb1', '#7fb0e2'];
const PAGES: Tone = ['#f7eed8', '#e4d5b3', '#d6c49c'];
const RIBBON: Tone = ['#f6b93e', '#d99b24', '#ffd77e'];
const APPLE: Tone = ['#e9583a', '#c53f2b', '#f8916c'];
const LEAF: Tone = ['#61a447', '#478539', '#8cc46f'];
const STALK = '#774829';
const DICTIONARY: Tone = ['#2c9d7c', '#1f7f66', '#e8f6ef'];
const TAG = '#f59a3a';
const RIM: Tone = ['#45525f', '#2c3540', '#8d9aa7'];
const GLASS = '#eaf6ff';
const PAD: Tone = ['#8f80f7', '#6f60e3', '#b3a8fc'];
const PAD_DEEP = '#5b4bd1';
const DPAD = '#e8e4ff';
const BUTTONS = ['#f9c440', '#cfe6ff', '#5cb4f5', '#f27fa8'] as const;
/** The shade things stand in, warm so it sits on any of the stamps' grounds. */
const SHADE = '#3b2f2a';

class Paint {
  private out = '';

  fill(d: string, hex: string, more = ''): this {
    this.out += `<path d="${d}" fill="${hex}"${more}/>`;
    return this;
  }

  line(d: string, hex: string, width: number, more = ''): this {
    this.out += `<path d="${d}" fill="none" stroke="${hex}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
    return this;
  }

  /** A form in its shade, its face over it drawn `k` toward (ax, ay) near the lit upper left, so the shade shows as a band. */
  form(d: string, t: Tone, ax: number, ay: number, k = 0.9): this {
    this.fill(d, t[1]);
    return this.fill(d, t[0], ` transform="matrix(${n3(k)} 0 0 ${n3(k)} ${n(ax * (1 - k))} ${n(ay * (1 - k))})"`);
  }

  add(markup: string): this {
    this.out += markup;
    return this;
  }

  toString(): string {
    return this.out;
  }
}

/** A closed shape through `pts` with every corner rounded by up to `r`. */
function rounded(pts: readonly (readonly [number, number])[], r: number): string {
  const at = (i: number) => pts[(i + pts.length) % pts.length]!;
  const toward = (p: readonly [number, number], q: readonly [number, number]) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const t = Math.min(r / len, 0.5);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as const;
  };
  let d = '';
  pts.forEach((p, i) => {
    const a = toward(p, at(i - 1));
    const b = toward(p, at(i + 1));
    d += `${i === 0 ? 'M' : 'L'}${n(a[0])} ${n(a[1])}Q${n(p[0])} ${n(p[1])} ${n(b[0])} ${n(b[1])}`;
  });
  return `${d}Z`;
}

const box = (x: number, y: number, w: number, h: number, r: number) => rounded([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r);
const circle = (cx: number, cy: number, r: number) => oval(cx, cy, r, r);

/** The shade a toy stands in, soft-edged by three widening layers. */
function shade(cx: number, rx: number, cy = CAN_DO_GROUND, depth = 0.13): string {
  return [1, 0.8, 0.6].map((k, i) => `<path d="${oval(cx, cy, rx * k, rx * depth * k)}" fill="${SHADE}" fill-opacity="${[0.06, 0.07, 0.08][i]}"/>`).join('');
}

// ───────────────────────────────────────────────────────────── the lessons

/**
 * The book lies flat, seen from the front and a little above: its cover, the tail of its pages, the fore-edge at the
 * right. Every face shares its corners with the next, and the cover rolls over a round spine at the left, so no edge
 * opens onto the ground behind. Its depth runs up and right by (10, -22).
 */
function lessonsBook(): string {
  const p = new Paint();
  const soft = (hex: string) => ` stroke="${hex}" stroke-width="1.4" stroke-linejoin="round"`;
  // The tail and the fore-edge in the shade of the turn: the boards, and the spine curling round the left end.
  p.fill('M21 82H96L106 60V78L96 100H21A9 9 0 0 1 21 82Z', COVER[1], soft(COVER[1]));
  // The pages between the boards, round at the spine and turning the corner onto the fore-edge.
  p.fill('M24.5 85.5H96V96.5H24.5A5.5 5.5 0 0 1 24.5 85.5Z', PAGES[0]);
  p.fill('M96 85.5L106 63.5V74.5L96 96.5Z', PAGES[1]);
  p.line('M21.5 88.3H95M20.5 91H95M21.5 93.7H95', PAGES[2], 0.75);
  p.line('M96 89.2L106 67.2M96 92.8L106 70.8', PAGES[2], 0.7);
  // The cover, carried over the spine as far as its outer edge: from the front circle of the spine to the back one.
  p.fill('M96 82L106 60H31A9 9 0 0 0 22.81 65.27L12.81 87.27A9 9 0 0 1 21 82Z', COVER[0], soft(COVER[0]));
  // The hinge pressed in beside the spine, and the light along the cover's rounded front edge.
  p.line('M24 80.4L32.4 61.9', COVER[1], 1.4);
  p.line('M27 79.6H92', COVER[2], 1.8);
  // A shade on the cover where the apple sits on it.
  p.fill(oval(59, 75.4, 19, 3.8), COVER[1], ' fill-opacity="0.7"');
  // The ribbon marking a place, out from between the pages.
  p.add('<g transform="rotate(6 76 94)">');
  p.fill('M72 93H80V109L76 105.6L72 109Z', RIBBON[0]);
  p.fill('M77.6 93H80V109L77.6 107.1Z', RIBBON[1]);
  p.add('</g>');
  return String(p);
}

/** Hevalo's apple, whole and large on the book as in a still life, its foot on the cover at (59, 75). */
function lessonsApple(): string {
  const p = new Paint();
  p.add('<g transform="translate(59 52) scale(1.24)">');
  p.line('M0 -12C0 -18 1.6 -23 4.6 -26.5', STALK, 3.4);
  p.form('M1 -18C-4 -29 -17 -31 -24 -25C-18 -15 -6 -13 1 -18Z', LEAF, -16, -27, 0.8);
  p.line('M-1 -19C-8 -23 -15 -25 -21 -25', LEAF[2], 1.1);
  p.form('M0 -13C-5 -19 -21 -20 -21 -3C-21 11 -11 19.5 -4.5 18.5C-2 18 2 18 4.5 18.5C11 19.5 21 11 21 -3C21 -20 5 -19 0 -13Z', APPLE, -9, -9, 0.88);
  p.fill(oval(-10.5, -5, 3.2, 5.6), APPLE[2], ' transform="rotate(24 -10.5 -5)"');
  p.add('</g>');
  return String(p);
}

// ───────────────────────────────────────────────────────────── the dictionary

/** A lower-case a in a letter's 7 × 10 box, round as the drawn capitals are. */
const LOWER_A = 'M5.9 4.2V10M5.9 7C5.9 5 4.8 3.8 3.4 3.8C1.9 3.8 0.9 5.1 0.9 7C0.9 8.8 1.9 10 3.4 10C4.8 10 5.9 8.9 5.9 7';

/** The dictionary standing, its back board and pages showing past the cover at the right and foot. */
function dictionaryBook(): string {
  const p = new Paint();
  p.fill(box(30, 22, 66, 80, 7), DICTIONARY[1]);
  p.fill(box(29, 20, 64.5, 79.5, 4), PAGES[0]);
  p.line('M90 25V95M91.8 26V96', PAGES[2], 0.7);
  p.line('M34 97H88', PAGES[2], 0.7);
  const cover = box(24, 16, 64, 80, 7);
  p.fill(cover, DICTIONARY[0]);
  // The spine's turn at the left, a step darker, and the hinge beside it.
  p.fill('M31 16H33V96H31Q24 96 24 89V23Q24 16 31 16Z', DICTIONARY[1]);
  p.line('M36 19V93', DICTIONARY[1], 1.2);
  // A pale label with its title in two lines, and a ribbon across the upper corner.
  p.fill(box(43, 26, 36, 13, 3), DICTIONARY[2]);
  p.line('M48 30.7H74M51 34.6H71', DICTIONARY[1], 1.6);
  p.add(`<clipPath id="dict-corner"><path d="${cover}"/></clipPath>`);
  p.fill('M68 16H78.5L88 25.5V36Z', TAG, ' clip-path="url(#dict-corner)"');
  return String(p);
}

/** The magnifier over the cover, its glass showing the letters large. */
function dictionaryGlass(): string {
  const p = new Paint();
  // The handle first, its light along it, then the collar that holds it to the rim.
  p.line('M78 84L92.5 98.5', RIM[1], 10);
  p.line('M80.5 85L89.5 94', '#5d6b78', 1.6);
  p.line('M73.5 79.5L78.5 84.5', RIM[2], 8.4);
  p.fill(circle(56, 62, 21), GLASS, ' fill-opacity="0.94"');
  p.add(letter('A', 41, 52, 20, DICTIONARY[1], 3.4));
  p.add(`<path d="${LOWER_A}" fill="none" stroke="${DICTIONARY[1]}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" transform="translate(56.5 52) scale(2)"/>`);
  // The glass's one gleam, and its rim: a ring with a shade along its lower right.
  p.line('M42.5 56A15 15 0 0 1 51.5 47.5', '#ffffff', 3, ' stroke-opacity="0.9"');
  p.add(`<circle cx="56" cy="62" r="21" fill="none" stroke="${RIM[0]}" stroke-width="5.6"/>`);
  p.line('M73.4 70A19 19 0 0 1 64 79.2', RIM[1], 2.4, ' stroke-opacity="0.9"');
  return String(p);
}

// ───────────────────────────────────────────────────────────── the games

const PAD_SHAPE =
  'M34 30C42 27 50 29 53 33H67C70 29 78 27 86 30C99 35 107 54 109 72C111 87 104 94 96 91C90 88 86 82 81 77C77 73 70 72 60 72' +
  'C50 72 43 73 39 77C34 82 30 88 24 91C16 94 9 87 11 72C13 54 21 35 34 30Z';

/** How far the pad hovers over its shade, as if just picked up. */
const PAD_LIFT = 9;
/** It is held a little turned, as a hand would hold it. */
const lifted = (markup: string) => `<g transform="translate(0 -${PAD_LIFT}) rotate(-6 60 60)">${markup}</g>`;

/** The game pad, held up off the table as if just picked up. */
function gamesPad(): string {
  const p = new Paint();
  p.fill(box(52, 25, 16, 9, 3), PAD_DEEP);
  p.form(PAD_SHAPE, PAD, 56, 34, 0.93);
  p.fill(oval(40, 33.6, 6.4, 2.2), PAD[2], ' transform="rotate(-10 40 33.6)"');
  // The cross pad and the two sticks, sunk into the body.
  p.fill(box(23.5, 46, 15, 6, 2.2) + box(28, 41.5, 6, 15, 2.2), DPAD);
  for (const x of [47, 73]) p.fill(circle(x, 62, 7), PAD[2]).fill(circle(x, 62, 4.2), PAD_DEEP);
  return String(p);
}

/** The four face buttons, which light up in turn when the pad is played. */
function gamesButtons(): string {
  const p = new Paint();
  const at = [[89, 42.5], [82.5, 49], [95.5, 49], [89, 55.5]] as const;
  // Yellow above, the two blues to either side, pink below.
  const colour = [BUTTONS[0], BUTTONS[1], BUTTONS[2], BUTTONS[3]];
  at.forEach(([x, y], i) => p.fill(circle(x, y, 3.7), colour[i]!));
  return String(p);
}

// ───────────────────────────────────────────────────────────── layers

export interface CanDoArtOptions {
  /** Display size in points or pixels; the canvas's 120 by default. */
  size?: number;
  idPrefix?: string;
}

type Point = readonly [number, number];
const LAYERS: Readonly<Record<CanDoToy, { shadow: () => string; body: () => string; part: () => string; pivot: Point; rest: Point }>> = {
  lessons: { shadow: () => shade(59, 50), body: lessonsBook, part: lessonsApple, pivot: [59, 51], rest: [59, 75] },
  dictionary: { shadow: () => shade(62, 40), body: dictionaryBook, part: dictionaryGlass, pivot: [56, 62], rest: [56, 62] },
  games: {
    shadow: () => shade(60, 36, CAN_DO_GROUND, 0.12),
    body: () => lifted(gamesPad()),
    part: () => lifted(gamesButtons()),
    pivot: [87.7, 46 - PAD_LIFT],
    rest: [87.7, 46 - PAD_LIFT],
  },
};

/** A toy's three pictures, each decorative and hidden from screen readers. */
export function canDoArt(toy: CanDoToy, opts: CanDoArtOptions = {}): CanDoLayers {
  const drawn = LAYERS[toy];
  if (!drawn) throw new RangeError(`art: no toy called ${String(toy)}`);
  const size = opts.size ?? CANVAS;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(opts.size)}`);
  // Ids are made unique per toy and size, since a screen draws several and SVG ids share one document on the web.
  const id = prefixFor(opts.idPrefix, 'can-do', toy, size);
  const svg = (body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(size)}" height="${num(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}" aria-hidden="true" focusable="false">${body.split('dict-corner').join(`${id}c`)}</svg>`;
  return { shadow: svg(drawn.shadow()), body: svg(drawn.body()), part: svg(drawn.part()), pivot: drawn.pivot, rest: drawn.rest };
}

// ───────────────────────────────────────────────────────────── the stamp

/** Each toy's stamp ground: a pale colour that sets the toy off, never its own. */
export const CAN_DO_GROUND_HUE: Readonly<Record<CanDoToy, HueName>> = { lessons: 'gold', dictionary: 'blue', games: 'pink' };

/** The stamp's paper by day and by night (it stays light at night, as the game stamps do), and the word's ink on it. */
export const CAN_DO_PAPER: Readonly<Record<HueScheme, string>> = { light: '#fffaf1', dark: '#efe7d8' };
export const CAN_DO_INK = '#1f2a30';

/** Room under the window for the word, which may take two lines, at the default text size. */
const WORD_ROOM = 54;

/** Where a toy's stamp puts things, in points from the stamp's upper left; `toy` may start above and left of it. */
export interface CanDoStampLayout {
  width: number;
  height: number;
  pad: number;
  window: { x: number; y: number; width: number; height: number };
  /** The toy's canvas: its upper left and side. */
  toy: { left: number; top: number; size: number };
  /** How far the toy reaches above the stamp, which the stamp's row must leave room for. */
  rise: number;
}

export function canDoStampLayout(width: number, textScale = 1): CanDoStampLayout {
  if (!(width > 0)) throw new RangeError('art: a stamp needs a width');
  const pad = Math.max(12, Math.round(width * 0.105));
  const inner = width - pad * 2;
  const windowHeight = Math.round(inner * 0.7);
  const height = pad + windowHeight + Math.round(WORD_ROOM * Math.max(1, textScale));
  // The toy is drawn larger than the window, standing low in it, so that it rises out over the stamp's top edge.
  const size = Math.round(width * 0.98);
  const foot = pad + windowHeight * 0.92;
  const top = foot - (size * CAN_DO_GROUND) / CANVAS;
  const rise = Math.max(0, Math.ceil(-(top + (size * CAN_DO_TOP) / CANVAS)));
  return { width, height, pad, window: { x: pad, y: pad, width: inner, height: windowHeight }, toy: { left: (width - size) / 2, top, size }, rise };
}

export interface CanDoStampOptions {
  toy: CanDoToy;
  width: number;
  scheme: HueScheme;
  textScale?: number;
  idPrefix?: string;
}

/** The stamp a toy stands in, as one picture `stampBox` in size with the stamp `inset` from each side, and its layout. */
export function canDoStampSvg(opts: CanDoStampOptions): { svg: string; inset: number; layout: CanDoStampLayout } {
  const hue = CAN_DO_GROUND_HUE[opts.toy];
  if (!hue) throw new RangeError(`art: no toy called ${String(opts.toy)}`);
  const layout = canDoStampLayout(opts.width, opts.textScale ?? 1);
  const { width, height, window: w } = layout;
  const night = opts.scheme === 'dark';
  const steps = HUES.light[hue];
  const paper = CAN_DO_PAPER[opts.scheme];
  const sky = night ? mix(steps.tint, steps.wash, 0.66) : steps.tint;
  const table = night ? mix(steps.wash, steps.base, 0.18) : steps.wash;
  const glowHue = night ? HUES.dark[hue].base : steps.base;
  const reach = night ? 8 : 14;
  const strength = night ? 0.4 : 0.5;
  const frame = stampBox(width, height, strength, reach);
  const outline = stampOutline(width, height, stampShapeFor(width));
  const id = prefixFor(opts.idPrefix, 'can-do-stamp', opts.toy, opts.scheme, width, height);
  const glow = stampGlow(reach)
    .map((ring) => `<path d="${outline}" fill="none" stroke="${glowHue}" stroke-width="${ring.width}" stroke-linejoin="round" stroke-opacity="${n3(ring.opacity * strength)}"/>`)
    .join('');
  const r = num(w.width * 0.09);
  const pane = `<rect x="${num(w.x)}" y="${num(w.y)}" width="${num(w.width)}" height="${num(w.height)}" rx="${r}"/>`;
  // The window: a pale sky over a table the toy stands on, and a fine printed frame round it.
  const scene =
    `<clipPath id="${id}w">${pane}</clipPath>` +
    `<g clip-path="url(#${id}w)"><rect x="${num(w.x)}" y="${num(w.y)}" width="${num(w.width)}" height="${num(w.height)}" fill="${sky}"/>` +
    `<rect x="${num(w.x)}" y="${num(w.y + w.height * 0.64)}" width="${num(w.width)}" height="${num(w.height * 0.36)}" fill="${table}"/></g>` +
    `<rect x="${num(w.x - 3)}" y="${num(w.y - 3)}" width="${num(w.width + 6)}" height="${num(w.height + 6)}" rx="${num(w.width * 0.11)}" fill="none" stroke="${steps.base}" stroke-opacity="0.35" stroke-width="1"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(frame.width)}" height="${num(frame.height)}" viewBox="0 0 ${num(frame.width)} ${num(frame.height)}" aria-hidden="true" focusable="false">` +
    `<g transform="translate(${frame.inset} ${frame.inset})">${glow}<path d="${outline}" fill="${paper}"/>${scene}</g></svg>`;
  return { svg, inset: frame.inset, layout };
}
