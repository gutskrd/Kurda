/**
 * The stickers a sheet or a picture may carry (letter-paper.ts `STICKERS`), drawn after the owner's reference: thick
 * vinyl stickers, each a few chunky forms shaded gently from light to deep, inside a rim in a pale tint of the
 * sticker's own colour that stands on a deeper edge, with a soft shade under the whole. The app's own things (the loader's
 * white deer, the streak's flame, the Zêr coin, gifts, the letters' pigeon), Kurdish ones (tea, the tembûr,
 * Newroz, a kilim) and a few for any mood. Drawn in a 100-unit square with the picture centred, so an app places a sticker by its centre and
 * width and turns it about that centre. Gradient ids carry the sticker's name, so copies of one share identical ones.
 */
import { escapeXml, n, n2 } from './svg.js';
import { ZER_COIN, ZER_OUTLINE, zerFace } from './currency.js';
import { deerMarkPath } from './deer-mark.js';
import type { DrawnSticker, StickerKind } from '../letter-paper.js';
import { PAINTED_STICKERS, paintedLabel, type PaintedSticker } from '../stickers.js';

/** The square every sticker is drawn in. */
export const STICKER_BOX = 100;
/** How far the rim reaches past the picture, all round. */
const RIM = 5.6;
/** How much of the square the picture and its rim fill. */
const FIT = 0.9;
/** How large the deer mark is drawn from its 100 square (it fills 88 of it, top to bottom), and the Zêr coin from its 120 canvas. */
const MARK = 0.864;
const COIN = 0.7;

/** A flat colour, or a run from one colour at the top to another at the bottom of the form. */
type Paint = string | readonly [top: string, bottom: string];

/** One form: a shape, or a line with round ends when `line` is its width; `soft` is its opacity. */
interface Form {
  d: string;
  paint: Paint;
  line?: number;
  soft?: number;
  /** Inside the picture: left out of the rim. */
  inner?: boolean;
  transform?: string;
  /** The scale `transform` draws it at, so its rim is grown as wide as every other form's. */
  grow?: number;
  /** A finished drawing set in as it is (the Zêr coin's face), in place of `d` and `paint`. */
  raw?: string;
}

interface Sticker {
  /** The rim, from its top to its bottom, and the deeper edge it stands on. */
  rim: readonly [string, string];
  deep: string;
  forms: Form[];
  /** A shape the inner forms are cut to, for a picture inside a round badge. */
  clip?: string;
  /** The whole sticker turned, in degrees, for a long thing best laid on a slant. */
  turn?: number;
}

const shape = (d: string, paint: Paint, more: Partial<Form> = {}): Form => ({ d, paint, ...more });
const mark = (d: string, paint: Paint, more: Partial<Form> = {}): Form => ({ d, paint, inner: true, ...more });
const stroke = (d: string, paint: string, width: number, inner = true): Form => ({ d, paint, line: width, inner });
const drawn = (markup: string, transform?: string): Form => ({ d: '', paint: 'none', inner: true, raw: markup, transform });
const glint = (cx: number, cy: number, rx: number, ry: number, deg = -35, soft = 0.55): Form => mark(tilted(cx, cy, rx, ry, deg), '#ffffff', { soft });

// ───────────────────────────────────────────────────────────── shapes

const circle = (cx: number, cy: number, r: number): string => ellipse(cx, cy, r, r);

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
}

/** An ellipse turned `deg` degrees about its centre. */
function tilted(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  const p = (x: number, y: number): string => `${n(cx + x * Math.cos(a) - y * Math.sin(a))} ${n(cy + x * Math.sin(a) + y * Math.cos(a))}`;
  const arc = `A${n(rx)} ${n(ry)} ${n(deg)} 0 1`;
  return `M${p(-rx, 0)}${arc} ${p(0, -ry)}${arc} ${p(rx, 0)}${arc} ${p(0, ry)}${arc} ${p(-rx, 0)}Z`;
}

function rounded(x: number, y: number, w: number, h: number, r: number): string {
  return (
    `M${n(x + r)} ${n(y)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}V${n(y + h - r)}` +
    `A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}H${n(x + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}` +
    `V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}Z`
  );
}

/** A rounded rectangle's outline left open, so it is drawn as a line round the shape rather than filled. */
const frame = (x: number, y: number, w: number, h: number, r: number): string => rounded(x, y, w, h, r).slice(0, -1);

const poly = (pts: readonly (readonly [number, number])[]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;

/** A star of `points` points between two radii, its first point straight up. */
function starPoints(cx: number, cy: number, outer: number, inner: number, points: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/** A four-pointed twinkle, its points pinched in to the centre. */
function twinkle(cx: number, cy: number, r: number): string {
  const q = r * 0.12;
  return `M${n(cx)} ${n(cy - r)}Q${n(cx + q)} ${n(cy - q)} ${n(cx + r)} ${n(cy)}Q${n(cx + q)} ${n(cy + q)} ${n(cx)} ${n(cy + r)}Q${n(cx - q)} ${n(cy + q)} ${n(cx - r)} ${n(cy)}Q${n(cx - q)} ${n(cy - q)} ${n(cx)} ${n(cy - r)}Z`;
}

/** The disc at (cx, cy) radius r with the disc at (bx, by) radius rb taken out; the circles must cross. */
function crescent(cx: number, cy: number, r: number, bx: number, by: number, rb: number): string {
  const d = Math.hypot(bx - cx, by - cy);
  const a = (r * r - rb * rb + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r * r - a * a));
  const [ux, uy] = [(bx - cx) / d, (by - cy) / d];
  const [mx, my] = [cx + a * ux, cy + a * uy];
  const p1 = [mx + h * uy, my - h * ux] as const;
  const p2 = [mx - h * uy, my + h * ux] as const;
  return `M${n(p1[0])} ${n(p1[1])}A${n(r)} ${n(r)} 0 1 0 ${n(p2[0])} ${n(p2[1])}A${n(rb)} ${n(rb)} 0 0 1 ${n(p1[0])} ${n(p1[1])}Z`;
}

/** A pointed leaf or petal from `a` to `b`, `wide` across at its widest. */
function leaf(ax: number, ay: number, bx: number, by: number, wide: number): string {
  const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
  const len = Math.hypot(bx - ax, by - ay);
  const [nx, ny] = [-(by - ay) / len, (bx - ax) / len];
  const w = wide * 0.75;
  return `M${n(ax)} ${n(ay)}Q${n(mx + nx * w)} ${n(my + ny * w)} ${n(bx)} ${n(by)}Q${n(mx - nx * w)} ${n(my - ny * w)} ${n(ax)} ${n(ay)}Z`;
}

/** A heart with its point at the bottom, `w` wide, its top at `top`. */
function heart(cx: number, top: number, w: number): string {
  const s = w / 70;
  const p = (x: number, y: number): string => `${n(cx + x * s)} ${n(top + y * s)}`;
  return `M${p(0, 66)}C${p(-28, 46)} ${p(-38, 30)} ${p(-34, 16)}C${p(-30, 2)} ${p(-12, -2)} ${p(0, 12)}C${p(12, -2)} ${p(30, 2)} ${p(34, 16)}C${p(38, 30)} ${p(28, 46)} ${p(0, 66)}Z`;
}

/** A diamond on its point, its corners rounded. */
function diamond(cx: number, cy: number, r: number, round: number): string {
  const k = round / Math.SQRT2;
  return (
    `M${n(cx - k)} ${n(cy - r + k)}Q${n(cx)} ${n(cy - r)} ${n(cx + k)} ${n(cy - r + k)}L${n(cx + r - k)} ${n(cy - k)}Q${n(cx + r)} ${n(cy)} ${n(cx + r - k)} ${n(cy + k)}` +
    `L${n(cx + k)} ${n(cy + r - k)}Q${n(cx)} ${n(cy + r)} ${n(cx - k)} ${n(cy + r - k)}L${n(cx - r + k)} ${n(cy + k)}Q${n(cx - r)} ${n(cy)} ${n(cx - r + k)} ${n(cy - k)}Z`
  );
}

/** A diamond in stairs, as a weaver makes one: `steps` stairs from its top to its widest row, each `s` high and wide. */
function stepped(cx: number, cy: number, steps: number, s: number): string {
  const right: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const x = cx + (i + 0.5) * s;
    right.push([x, cy - (steps - i) * s], [x, cy - (steps - i - 1) * s]);
  }
  const half = [...right, ...right.slice(0, -1).reverse().map(([x, y]): [number, number] => [x, 2 * cy - y])];
  return poly([...half, ...half.slice().reverse().map(([x, y]): [number, number] => [2 * cx - x, y])]);
}

const GOLD: Paint = ['#ffe17a', '#f2a51d'];
const LEAF: Paint = ['#7fd66b', '#3f9f4a'];

// ───────────────────────────────────────────────────────────── the stickers

const ART: Readonly<Record<DrawnSticker, () => Sticker>> = {
  // ── Hevalo's own

  hevalo: () => {
    // The loader's white deer (deer-mark.ts) cut out on his own and edged in the accent greens; his eyes, the mark's
    // two holes, are painted in the green on a whole white body, so nothing under the sticker shows through them.
    const [body = '', ...eyes] = deerMarkPath().split(/(?=M)/);
    const at = `translate(${n(50 - 50 * MARK)} ${n(50 - 50 * MARK)}) scale(${MARK})`;
    return {
      rim: ['#3ddc78', '#00863b'],
      deep: '#05602d',
      forms: [shape(body, ['#ffffff', '#e6efea'], { transform: at, grow: MARK }), mark(eyes.join(''), ['#2bc566', '#078a40'], { transform: at })],
    };
  },
  streak: () => ({
    rim: ['#ffe9d6', '#ffd2b0'],
    deep: '#e0612a',
    forms: [
      shape('M50 10C59 24 79 34 77 60C76 77 65 89 50 89C35 89 23 78 23 61C23 47 31 41 35 30C39 36 41 42 44 45C44 33 46 21 50 10Z', ['#ffb648', '#ff5833']),
      mark('M50 44C57 54 65 61 64 72C63 81 57 87 50 87C43 87 37 82 37 73C37 64 46 57 50 44Z', ['#fff2a6', '#ffc23a']),
      glint(36, 52, 3.4, 8, 20),
    ],
  }),
  zer: () => {
    // The Zêr coin itself (currency.ts), its face and edge centred in the square, its outline standing in the rim.
    const { cx, cy, r, drop } = ZER_COIN;
    const mid = cy + drop / 2;
    const at = (y: number): number => 50 + (y - mid) * COIN;
    return {
      rim: ['#fff4cc', '#ffdf8a'],
      deep: '#c27c0e',
      forms: [
        shape(circle(50, at(cy + drop), (r + 1.6) * COIN), ZER_OUTLINE),
        shape(circle(50, at(cy), (r + 1.6) * COIN), ZER_OUTLINE),
        drawn(zerFace('stk-zer-deer'), `translate(${n(50 - cx * COIN)} ${n(50 - mid * COIN)}) scale(${COIN})`),
      ],
    };
  },
  gift: () => ({
    rim: ['#ffe3e9', '#ffc9d4'],
    deep: '#d6466a',
    forms: [
      shape('M50 37C42 22 27 22 29 32C31 39 42 39 50 37Z', GOLD),
      shape('M50 37C58 22 73 22 71 32C69 39 58 39 50 37Z', GOLD),
      shape(rounded(23, 47, 54, 37, 5), ['#ff6f84', '#e23a5c']),
      shape(rounded(18, 36, 64, 15, 4.5), ['#ff8c9d', '#f04f6c']),
      mark(rounded(45, 36, 10, 48, 1.5), ['#ffe48a', '#f5ae25']),
      mark(rounded(23, 51, 54, 3.4, 1.7), '#c52f50', { soft: 0.45 }),
      mark(circle(50, 36.5, 4.6), ['#ffd75a', '#f09c1a']),
      glint(28, 41, 5, 2, -8),
    ],
  }),
  chest: () => ({
    rim: ['#ffeedb', '#f7d7b2'],
    deep: '#a5612c',
    forms: [
      shape('M17 50V40C17 26 30 21 50 21C70 21 83 26 83 40V50Z', ['#e19a5d', '#b26a35']),
      shape(rounded(17, 47, 66, 35, 5), ['#c9824a', '#97552a']),
      mark(rounded(25, 21.6, 7, 60.4, 2), ['#ffe07a', '#f0a81c']),
      mark(rounded(68, 21.6, 7, 60.4, 2), ['#ffe07a', '#f0a81c']),
      mark(rounded(17, 46, 66, 6.4, 2), ['#ffe07a', '#f0a81c']),
      mark(rounded(42, 41, 16, 19, 4), ['#fff0a8', '#f4b22e']),
      mark('M50 46.5A3 3 0 1 1 49.9 46.5ZM48.6 50H51.4L52.2 55H47.8Z', '#7a4416'),
      glint(31, 30, 6, 2.4, -12),
    ],
  }),
  pigeon: () => {
    // The letter hangs from its corner, which is held between the two halves of the beak.
    const held = 'rotate(22 75.5 39.4)';
    return {
      rim: ['#eef3fc', '#d4e0f4'],
      deep: '#7b8fb8',
      forms: [
        shape('M24 66L8 80L29 77Z', ['#8d9fc4', '#6a7ea8']),
        shape(ellipse(40, 60, 27, 21), ['#c9d5ea', '#93a6ca']),
        shape(circle(58, 36.5, 13.6), ['#cdd8ec', '#a3b4d4']),
        mark('M46 45C49 54 56 58 65 57C60 62 51 62 46 57Z', ['#8fe3c2', '#9b82e3']),
        mark('M20 60C26 50 40 48 51 53C59 57 62 65 59 71C50 75 36 75 27 71C22 68 18 64 20 60Z', ['#a7b7d8', '#7d91bb']),
        shape(rounded(75.5, 39.4, 19, 13.2, 2.2), ['#ffffff', '#eef1f7'], { transform: held }),
        mark('M76.4 40.4L85 46.6L93.6 40.4', '#c6cfdf', { line: 1.5, transform: held }),
        mark(heart(85, 43.8, 6.4), '#ef4d5c', { transform: held }),
        shape('M69.8 40.2L77.6 41.4L70 43.8Z', ['#e98a3e', '#c96a26']),
        shape('M69.4 35.2Q76.6 35.6 80.4 39.8Q74.8 40.9 69.8 41.2Z', ['#ffb862', '#f2903c']),
        mark(circle(61.4, 32.6, 2.8), '#2f3247'),
        mark(circle(62.3, 31.8, 1), '#ffffff'),
        stroke('M36 80V88', '#f0868d', 2.8, false),
        stroke('M46 80V88', '#f0868d', 2.8, false),
      ],
    };
  },
  book: () => ({
    rim: ['#e5ecff', '#c8d5ff'],
    deep: '#3b52cf',
    forms: [
      shape('M50 33C40 27 24 27 11 31V81C24 77 40 77 50 83C60 77 76 77 89 81V31C76 27 60 27 50 33Z', ['#6a87ff', '#3d56d8']),
      mark('M50 30C41 24 27 24 16 27V75C27 72 41 72 50 77Z', ['#ffffff', '#e3eaf8']),
      mark('M50 30C59 24 73 24 84 27V75C73 72 59 72 50 77Z', ['#f8fbff', '#dbe4f5']),
      stroke('M22 38C30 36 38 36 44 39', '#b7c6e6', 2.2),
      stroke('M22 47C30 45 38 45 44 48', '#b7c6e6', 2.2),
      stroke('M22 56C30 54 38 54 44 57', '#b7c6e6', 2.2),
      stroke('M56 39C62 36 70 36 78 38', '#b7c6e6', 2.2),
      stroke('M56 48C62 45 70 45 78 47', '#b7c6e6', 2.2),
      mark('M68 25H76V45L72 41L68 45Z', ['#ff7a8c', '#e23a5c']),
    ],
  }),
  trophy: () => ({
    rim: ['#fff3c9', '#ffe08f'],
    deep: '#c98411',
    forms: [
      stroke('M31 29C17 29 17 49 33 48', '#f2b52a', 5.4, false),
      stroke('M69 29C83 29 83 49 67 48', '#f2b52a', 5.4, false),
      shape('M28 20H72V35C72 52 61 60 50 60C39 60 28 52 28 35Z', GOLD),
      shape(rounded(45, 58, 10, 12, 2), ['#f6c13c', '#dc8f12']),
      shape(rounded(31, 69, 38, 13, 4), ['#8f63f7', '#5b33c8']),
      mark(rounded(39, 73, 22, 4.6, 2.3), '#c8b4ff', { soft: 0.7 }),
      mark(poly(starPoints(50, 38, 9, 4, 5)), '#fff4c2'),
      glint(35, 30, 3, 7, 10),
    ],
  }),

  // ── Kurdish

  tea: () => {
    // A tulip glass of deep red tea with a gilded lip, on a saucer with a sugar cube beside it, as tea is poured at home.
    const glass = 'M33 19H67C66.4 30 59 37.6 59 48.6C59 57.6 66.4 62.6 66.4 70C66.4 76.4 60 79.6 50 79.6C40 79.6 33.6 76.4 33.6 70C33.6 62.6 41 57.6 41 48.6C41 37.6 33.6 30 33 19Z';
    return {
      rim: ['#fff0e6', '#ffd6c0'],
      deep: '#c0502c',
      forms: [
        shape(ellipse(50, 80.5, 37, 10.5), ['#ffffff', '#dde4ef']),
        mark(ellipse(50, 79.4, 24, 6), ['#e9eef6', '#f7f9fc']),
        stroke('M16.6 83.6C26 90.6 74 90.6 83.4 83.6', '#d8a334', 1.6),
        shape(glass, ['#fbfdff', '#e8eef5']),
        mark('M35.2 23.4H64.8C63.6 33.6 57 39.6 57 48.6C57 58 64.2 62.8 64.2 70C64.2 74.8 59 77.6 50 77.6C41 77.6 35.8 74.8 35.8 70C35.8 62.8 43 58 43 48.6C43 39.6 36.4 33.6 35.2 23.4Z', ['#e65c2c', '#8e1d11']),
        mark(ellipse(50, 23.4, 14.8, 1.9), ['#f7a061', '#ea7a3f']),
        stroke(glass.slice(0, -1), '#c7d2de', 1.1),
        stroke('M33.2 19.6H66.8', '#e2ab36', 2.2),
        glint(39.4, 63.5, 1.5, 6.4, 8, 0.75),
        glint(38.6, 31.5, 1.1, 3.6, -18, 0.7),
        mark(rounded(68.6, 73.4, 8.6, 7.4, 1.8), ['#ffffff', '#dfe3ea']),
        mark(rounded(68.6, 73.4, 8.6, 2.6, 1.3), '#ffffff'),
      ],
    };
  },
  saz: () => ({
    rim: ['#ffeedc', '#ffd8b4'],
    deep: '#ad5d1d',
    turn: -38,
    forms: [
      shape(rounded(46.4, 6, 7.2, 52, 3.6), ['#94521f', '#6a3510']),
      shape(rounded(43.5, 3, 13, 13, 3.5), ['#7a4216', '#5a2b0b']),
      shape('M50 52C65 52 73 64 71 76C69 87 59 94 50 94C41 94 31 87 29 76C27 64 35 52 50 52Z', ['#f6ab5c', '#b75d1c']),
      mark(circle(50, 73, 5.4), '#5a2a0c'),
      mark(rounded(43, 84, 14, 3, 1.5), '#5a2a0c'),
      stroke('M48.6 9V84.5', '#fbe9cc', 0.9),
      stroke('M51.4 9V84.5', '#fbe9cc', 0.9),
      stroke('M46.4 22H53.6M46.4 31H53.6M46.4 39H53.6M46.4 46H53.6', '#c98d55', 1.1),
      shape(circle(41.5, 7, 2.6), '#f2c36b'),
      shape(circle(58.5, 7, 2.6), '#f2c36b'),
      shape(circle(41.5, 13, 2.6), '#f2c36b'),
      shape(circle(58.5, 13, 2.6), '#f2c36b'),
      glint(39, 68, 3, 7, 25),
    ],
  }),
  narcissus: () => {
    const petal = (i: number, len: number, wide: number): string => {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      return leaf(50 + Math.cos(a) * 5, 42 + Math.sin(a) * 5, 50 + Math.cos(a) * len, 42 + Math.sin(a) * len, wide);
    };
    return {
      rim: ['#e7f8dc', '#c8ecb3'],
      deep: '#4e9d40',
      forms: [
        shape(leaf(48, 92, 28, 62, 11), LEAF),
        shape(leaf(52, 92, 72, 64, 10), LEAF),
        stroke('M50 64Q50 80 50 92', '#4c9c46', 5, false),
        ...[0, 1, 2, 3, 4, 5].map((i) => shape(petal(i, 32, 22), ['#ffffff', '#f2e9cf'])),
        mark(circle(50, 42, 12.5), ['#ffd35a', '#ff9b20']),
        mark(circle(50, 42, 7.6), ['#ff9a2e', '#e8721a']),
        mark(circle(50, 42, 3.6), '#ffe27a'),
      ],
    };
  },
  pomegranate: () => ({
    rim: ['#ffe1e5', '#ffc6ce'],
    deep: '#c62f4a',
    forms: [
      shape(leaf(59, 24, 84, 12, 13), LEAF),
      shape('M40 29L37 15L45 20L50 11L55 20L63 15L60 29Z', ['#ef4d63', '#b8233e']),
      shape(circle(50, 57, 31), ['#ff6b6b', '#d22a4a']),
      mark(crescent(50, 57, 31, 43, 49, 30), '#b31f3c', { soft: 0.45 }),
      glint(36, 46, 7, 4.2, -40),
      mark(circle(44, 39, 1.8), '#ffffff', { soft: 0.8 }),
    ],
  }),
  mountains: () => ({
    rim: ['#e0efff', '#c3dbfb'],
    deep: '#4673c6',
    clip: circle(50, 50, 36),
    forms: [
      shape(circle(50, 50, 36), ['#5aa6f2', '#c7e6ff']),
      mark(circle(66, 34, 8.5), ['#fff09a', '#ffc53a']),
      mark(poly([[4, 84], [36, 34], [56, 62], [68, 48], [98, 84]]), ['#8496f4', '#4b5bd0']),
      mark('M36 34L27.6 47L33 45L37 49L41 44.5L44.6 47.4Z', '#ffffff'),
      mark('M68 48L62.4 56.4L66 55.4L69 58L72 54.6L74.4 55.4Z', '#ffffff'),
      mark('M8 90C20 70 36 68 52 74C66 68 82 68 94 90Z', ['#73d68e', '#3a9f5a']),
    ],
  }),
  newroz: () => ({
    rim: ['#ffe8cf', '#ffd1a3'],
    deep: '#cf531e',
    forms: [
      shape(rounded(16, 72, 68, 11, 5.5), ['#a8662f', '#7a4219'], { transform: 'rotate(-14 50 77.5)' }),
      shape(rounded(16, 72, 68, 11, 5.5), ['#b8743a', '#86491d'], { transform: 'rotate(14 50 77.5)' }),
      shape('M50 8C56 22 72 30 72 50C72 58 69 64 64 69C66 60 63 54 58 50C59 60 55 68 50 72C45 68 41 60 42 50C37 54 34 60 36 69C31 64 28 58 28 50C28 36 38 30 42 20C44 26 46 30 48 32C48 22 49 15 50 8Z', ['#ffcf45', '#ff4f2a']),
      mark('M50 34C55 44 62 50 61 60C60 67 56 71 50 72C44 71 40 67 39 60C38 50 45 44 50 34Z', ['#fff4b0', '#ffc23a']),
      glint(37, 46, 2.4, 6, 20, 0.5),
    ],
  }),
  kilim: () => {
    // A small woven rug: a cream line and a blue band round a red ground, the stepped medallion, its fringe over the rim.
    const threads = Array.from({ length: 11 }, (_, i) => 26 + i * 4.8);
    return {
      rim: ['#fdeee0', '#f5d3b4'],
      deep: '#a72a36',
      forms: [
        shape(rounded(23, 18, 54, 64, 2.4), ['#e5504f', '#b3263b']),
        stroke(threads.map((x) => `M${n(x)} 13.6V18M${n(x)} 82V86.4`).join(''), '#dfb27c', 1.7),
        stroke(frame(26.4, 21.4, 47.2, 57.2, 1.4), '#f6e6cb', 1.3),
        stroke(frame(30, 25, 40, 50, 1.2), '#26438f', 3),
        mark(stepped(50, 50, 4, 4), ['#fbeed6', '#f1dcb8']),
        mark(stepped(50, 50, 3, 3.3), ['#3354a8', '#22397a']),
        mark(diamond(50, 50, 5.6, 1), ['#ffd257', '#f0a91f']),
        mark(diamond(50, 50, 2, 0.4), '#c32e3f'),
        mark(diamond(50, 30.4, 2.8, 0.6), '#f2b632'),
        mark(diamond(50, 69.6, 2.8, 0.6), '#f2b632'),
      ],
    };
  },
  rose: () => ({
    rim: ['#ffe1e7', '#ffc7d1'],
    deep: '#c22d4b',
    forms: [
      stroke('M50 64Q49 78 50 92', '#46a050', 5, false),
      shape(leaf(49, 80, 26, 70, 14), LEAF),
      shape(leaf(51, 76, 74, 64, 13), LEAF),
      shape('M50 14C66 14 78 24 78 40C78 56 66 66 50 66C34 66 22 56 22 40C22 24 34 14 50 14Z', ['#ff6f84', '#d42e52']),
      mark('M50 24C60 24 67 31 67 40C67 49 60 55 51 55C43 55 37 50 37 43C37 37 41 33 47 33C52 33 55 36 55 40', '#a8173c', { line: 3, inner: true }),
      mark('M30 34C34 52 46 60 62 60', '#a8173c', { line: 2.6, inner: true, soft: 0.6 }),
      glint(33, 28, 6, 2.6, -35),
    ],
  }),

  // ── for any mood

  heart: () => ({
    rim: ['#ffe2e8', '#ffc4d0'],
    deep: '#de4f74',
    forms: [shape(heart(50, 17, 74), ['#ff7d92', '#e5325b']), glint(30, 32, 7.4, 4.4), mark(circle(40.6, 26.6, 2.2), '#ffffff', { soft: 0.8 })],
  }),
  star: () => {
    const pts = starPoints(50, 54, 40, 18.5, 5);
    return {
      rim: ['#fff6d2', '#ffe28e'],
      deep: '#e09f16',
      forms: [shape(poly(pts), ['#ffe36e', '#ffad1c'], { line: 7 }), mark(poly(starPoints(50, 54, 21, 10, 5)), '#fff1a8', { soft: 0.6 }), glint(40, 40, 5.4, 2.8, -40)],
    };
  },
  sparkle: () => ({
    rim: ['#fff7d9', '#ffe7a8'],
    deep: '#eaa531',
    forms: [
      shape(twinkle(42, 50, 36), ['#ffe680', '#ffb22a']),
      shape(twinkle(78, 74, 14), ['#ffc8df', '#ff6fa8']),
      shape(twinkle(78, 24, 11), ['#c4e5ff', '#5fb0ff']),
      glint(36, 44, 2.6, 5, -45),
    ],
  }),
  moon: () => ({
    rim: ['#8d98ea', '#6470d0'],
    deep: '#2b3080',
    forms: [
      shape(circle(50, 50, 36), ['#3f4cb0', '#212a70']),
      mark(crescent(46, 52, 25, 59, 42, 21), ['#ffe58a', '#f6b42c']),
      mark(poly(starPoints(70, 66, 6, 2.4, 4)), '#fff3c2'),
      mark(poly(starPoints(68, 30, 4.4, 1.8, 4)), '#fff3c2'),
      mark(circle(30, 30, 1.6), '#fff3c2'),
      mark(circle(76, 48, 1.3), '#fff3c2'),
    ],
  }),
  rainbow: () => {
    const band = (r: number): string => `M${n(50 - r)} 70A${n(r)} ${n(r)} 0 0 1 ${n(50 + r)} 70`;
    const puff = (cx: number): string =>
      `M${n(cx - 14)} 80C${n(cx - 17)} 73 ${n(cx - 10)} 66 ${n(cx - 4)} 69C${n(cx - 2)} 61 ${n(cx + 8)} 61 ${n(cx + 10)} 68C${n(cx + 16)} 67 ${n(cx + 19)} 75 ${n(cx + 14)} 80Z`;
    return {
      rim: ['#eaf5ff', '#cde3fb'],
      deep: '#7ea9df',
      forms: [
        stroke(band(34), '#ff6577', 8.4, false),
        stroke(band(25.6), '#ffab45', 8.4),
        stroke(band(17.2), '#ffd84a', 8.4),
        stroke(band(8.8), '#58c9a4', 8.4),
        shape(puff(20), ['#ffffff', '#d7e7fa']),
        shape(puff(80), ['#ffffff', '#d7e7fa']),
      ],
    };
  },
  cloud: () => ({
    rim: ['#d2e8ff', '#a8cffa'],
    deep: '#5f95d6',
    forms: [
      shape('M22 72C11 72 7 63 8 57C9 49 16 45 23 46C23 34 33 27 43 29C49 18 66 17 73 29C83 29 91 38 89 48C95 52 95 62 91 67C88 71 84 72 80 72Z', ['#ffffff', '#d3e6fa']),
      glint(36, 40, 7, 3.4, -20, 0.9),
      mark(circle(29, 59, 3.6), '#ffaec4', { soft: 0.85 }),
      mark(circle(71, 59, 3.6), '#ffaec4', { soft: 0.85 }),
      stroke('M40 55Q44 59 48 55', '#41506e', 2.8),
      stroke('M52 55Q56 59 60 55', '#41506e', 2.8),
    ],
  }),
};

/** What each sticker shows, said to a screen reader until an app passes a translated name. */
export const STICKER_LABELS: Readonly<Record<StickerKind, string>> = {
  ...(Object.fromEntries(PAINTED_STICKERS.map((kind) => [kind, paintedLabel(kind)])) as Record<PaintedSticker, string>),
  hevalo: 'Hevalo the deer',
  streak: 'A streak flame',
  zer: 'A Zêr coin',
  gift: 'A gift',
  chest: 'A treasure chest',
  pigeon: 'A pigeon with a letter',
  book: 'An open book',
  trophy: 'A trophy',
  tea: 'A glass of tea',
  saz: 'A tembûr',
  narcissus: 'A narcissus',
  pomegranate: 'A pomegranate',
  mountains: 'Mountains',
  newroz: 'The Newroz fire',
  kilim: 'A kilim motif',
  rose: 'A rose',
  heart: 'A heart',
  star: 'A star',
  sparkle: 'Sparkles',
  moon: 'The moon and stars',
  rainbow: 'A rainbow',
  cloud: 'A smiling cloud',
};

export interface StickerOptions {
  kind: DrawnSticker;
  /** The width and height it is shown at. */
  size?: number;
  /** The accessible name; without one the sticker is decorative and hidden, as it is on a page being read. */
  title?: string;
}

const closed = (f: Form): boolean => f.d.trimEnd().endsWith('Z') && f.line === undefined;
const place = (f: Form): string => (f.transform ? ` transform="${f.transform}"` : '');

/** The outline of the picture grown by `extra` all round, in one paint: the rim, its edge and the shade. */
function grown(forms: readonly Form[], paint: string, extra: number): string {
  return forms
    .filter((f) => !f.inner)
    .map((f) => {
      const fill = f.line === undefined ? paint : 'none';
      return `<path d="${f.d}" fill="${fill}" stroke="${paint}" stroke-width="${n((f.line ?? 0) + extra / (f.grow ?? 1))}" stroke-linecap="round" stroke-linejoin="round"${place(f)}/>`;
    })
    .join('');
}

/** The sticker as a whole SVG document: shade, edge, rim, then the picture. */
export function stickerSvg({ kind, size = STICKER_BOX, title }: StickerOptions): string {
  const make = ART[kind];
  if (!make) throw new RangeError(`art: no sticker ${String(kind)}`);
  const art = make();
  const id = (i: number | string): string => `stk-${kind}-${i}`;
  let defs = `<linearGradient id="${id('rim')}" x1="0" y1="0" x2="0" y2="${STICKER_BOX}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${art.rim[0]}"/><stop offset="1" stop-color="${art.rim[1]}"/></linearGradient>`;
  if (art.clip) defs += `<clipPath id="${id('clip')}"><path d="${art.clip}"/></clipPath>`;
  const painted = art.forms
    .map((f, i) => {
      if (f.raw !== undefined) return `<g${place(f)}>${f.raw}</g>`;
      let paint: string;
      if (typeof f.paint === 'string') paint = f.paint;
      else {
        defs += `<linearGradient id="${id(i)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f.paint[0]}"/><stop offset="1" stop-color="${f.paint[1]}"/></linearGradient>`;
        paint = `url(#${id(i)})`;
      }
      const soft = f.soft !== undefined && f.soft < 1 ? ` opacity="${n2(f.soft)}"` : '';
      const path = closed(f)
        ? `<path d="${f.d}" fill="${paint}"${soft}${place(f)}/>`
        : `<path d="${f.d}" fill="${f.d.trimEnd().endsWith('Z') && f.line !== undefined ? paint : 'none'}" stroke="${paint}" stroke-width="${n(f.line ?? 0)}" stroke-linecap="round" stroke-linejoin="round"${soft}${place(f)}/>`;
      return art.clip && f.inner ? `<g clip-path="url(#${id('clip')})">${path}</g>` : path;
    })
    .join('');
  const label = title ? `<title>${escapeXml(title)}</title>` : '';
  const role = title ? ' role="img"' : ' aria-hidden="true"';
  // Drawn a little inside the square, so the rim and its shade stay in it.
  const turn = `translate(50 50) scale(${FIT})${art.turn ? ` rotate(${n(art.turn)})` : ''} translate(-50 -50)`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(size)}" height="${n(size)}" viewBox="0 0 ${STICKER_BOX} ${STICKER_BOX}"${role}>${label}<defs>${defs}</defs>` +
    `<g transform="${turn}">` +
    `<g opacity="0.2" transform="translate(0.8 3.6)">${grown(art.forms, '#24123a', RIM * 2 + 1.6)}</g>` +
    `<g transform="translate(0 1.9)">${grown(art.forms, art.deep, RIM * 2)}</g>` +
    grown(art.forms, `url(#${id('rim')})`, RIM * 2) +
    painted +
    `</g></svg>`
  );
}

/** A sticker's drawing alone, without the document round it, to set inside another drawing at (0, 0)–(100, 100). */
export function stickerInner(kind: DrawnSticker): string {
  return stickerSvg({ kind }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
}
