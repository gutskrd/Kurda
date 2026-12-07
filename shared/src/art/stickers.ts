/**
 * The stickers a sheet may carry (letter-paper.ts `STICKERS`): small, plump pictures cut from vinyl, each a few flat
 * forms with at most one patch of light and one of shade, inside a white die-cut edge that keeps it clear on any paper,
 * with one soft shade under it where it lifts off the page. Drawn in a 100-unit square with the picture centred, so an
 * app places a sticker by its centre and width and turns it about that centre. No ids, so any number share a page.
 */
import { escapeXml, n, n2 } from './svg.js';
import type { StickerKind } from '../letter-paper.js';

/** The square every sticker is drawn in. */
export const STICKER_BOX = 100;
/** How far the white edge reaches past the picture. */
const CUT = 4.6;

/** One form: a filled shape, or a line with round ends; `soft` is its own opacity, for a patch of light. */
interface Form {
  d: string;
  fill?: string;
  line?: number;
  soft?: number;
  /** Left out of the die-cut, for marks that lie inside the picture anyway. */
  inner?: boolean;
}

const fill = (d: string, color: string, soft?: number): Form => ({ d, fill: color, soft, inner: true });
const body = (d: string, color: string): Form => ({ d, fill: color });
const line = (d: string, color: string, width: number, inner = true): Form => ({ d, fill: color, line: width, inner });

// ───────────────────────────────────────────────────────────── shapes

const circle = (cx: number, cy: number, r: number): string => ellipse(cx, cy, r, r);

function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  return `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
}

/** An ellipse turned `deg` degrees about its centre, as a path of four arcs. */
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

/**
 * A crescent: the disc at (cx, cy) radius r with the disc at (bx, by) radius rb taken out of it. The two circles must
 * cross; the lit edge runs the long way round the first.
 */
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

/** A pointed leaf from `a` to `b`, `wide` across at its middle, curving the same way on both sides. */
function leafShape(ax: number, ay: number, bx: number, by: number, wide: number): string {
  const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
  const len = Math.hypot(bx - ax, by - ay);
  const [nx, ny] = [-(by - ay) / len, (bx - ax) / len];
  const w = wide * 0.75;
  return `M${n(ax)} ${n(ay)}Q${n(mx + nx * w)} ${n(my + ny * w)} ${n(bx)} ${n(by)}Q${n(mx - nx * w)} ${n(my - ny * w)} ${n(ax)} ${n(ay)}Z`;
}

/** A heart with its point at the bottom, `w` wide, its top at `top`. */
function heartShape(cx: number, top: number, w: number): string {
  const s = w / 70;
  const p = (x: number, y: number): string => `${n(cx + x * s)} ${n(top + y * s)}`;
  return `M${p(0, 66)}C${p(-28, 46)} ${p(-38, 30)} ${p(-34, 16)}C${p(-30, 2)} ${p(-12, -2)} ${p(0, 12)}C${p(12, -2)} ${p(30, 2)} ${p(34, 16)}C${p(38, 30)} ${p(28, 46)} ${p(0, 66)}Z`;
}

/** A small glint of light: a soft white oval, turned along the form it lies on. */
const glint = (cx: number, cy: number, rx: number, ry: number, deg = -35, soft = 0.9): Form => fill(tilted(cx, cy, rx, ry, deg), '#ffffff', soft);

// ───────────────────────────────────────────────────────────── the stickers

const ART: Readonly<Record<StickerKind, () => Form[]>> = {
  heart: () => [
    body(heartShape(50, 18, 74), '#f2546a'),
    fill(`M50 84C61 76 72 66 79 55C75 64 65 74 50 84Z`, '#cf3653'),
    glint(30, 33, 7.5, 4.5),
    fill(circle(40, 28, 2.2), '#ffffff', 0.9),
  ],
  star: () => {
    const pts = starPoints(50, 53, 39, 18, 5);
    return [
      { d: poly(pts), fill: '#ffc93c', line: 7 },
      fill(poly([[50, 53], pts[4]!, pts[5]!, pts[6]!]), '#f4a521'),
      fill(poly([[50, 53], pts[6]!, pts[7]!, pts[8]!]), '#f4a521'),
      glint(39, 41, 5.5, 3.2, -40),
    ];
  },
  sparkle: () => [
    body('M44 14Q48 44 78 48Q48 52 44 84Q40 52 10 48Q40 44 44 14Z', '#ffcf3f'),
    fill('M44 48Q48 52 44 84Q40 52 44 48Z', '#f3ab25'),
    fill('M44 48Q48 52 78 48Q48 44 44 48Z', '#f3ab25'),
    body('M77 58Q79 70 90 72Q79 74 77 86Q75 74 64 72Q75 70 77 58Z', '#ff8fb3'),
    body('M76 14Q77.5 22 85 23.5Q77.5 25 76 33Q74.5 25 67 23.5Q74.5 22 76 14Z', '#8fc8ff'),
  ],
  sun: () => {
    const rays: Form[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      rays.push(line(`M${n(50 + c * 29)} ${n(50 + s * 29)}L${n(50 + c * 39)} ${n(50 + s * 39)}`, i % 2 === 0 ? '#ff9f2e' : '#ffbe3b', 7.5, false));
    }
    return [...rays, body(circle(50, 50, 24), '#ffc83a'), fill(crescent(50, 50, 24, 44, 44, 23), '#f7a928'), glint(41, 41, 6.5, 4)];
  },
  moon: () => [
    body(crescent(46, 52, 33, 63, 40, 27), '#ffd76a'),
    fill(crescent(46, 52, 33, 52, 45, 30), '#f2b73f'),
    glint(26, 48, 3.4, 7, 15),
    body(poly(starPoints(76, 70, 9, 4, 4)), '#fff1b3'),
    body(poly(starPoints(82, 30, 6, 2.6, 4)), '#fff1b3'),
  ],
  cloud: () => {
    const shape = `M22 70C12 70 8 62 9 56C10 48 17 44 24 45C24 33 34 26 44 28C50 18 66 17 73 28C83 28 91 37 89 47C95 51 95 60 91 65C88 69 84 70 80 70Z`;
    return [
      body(shape, '#eef6ff'),
      fill(`M9.5 58C12 66 18 70 22 70H80C84 70 88 69 91 65C92 63 92.5 61 93 59C88 63 82 63 78 63H24C17 63 12 61 9.5 58Z`, '#c9def4'),
      glint(36, 39, 7, 3.6, -20, 1),
      fill(circle(28, 57, 3.6), '#ffb3c7', 0.85),
      fill(circle(72, 57, 3.6), '#ffb3c7', 0.85),
      line('M41 54Q44 57 47 54', '#4a5a78', 2.6),
      line('M53 54Q56 57 59 54', '#4a5a78', 2.6),
    ];
  },
  rainbow: () => {
    const band = (r: number): string => `M${n(50 - r)} 70A${n(r)} ${n(r)} 0 0 1 ${n(50 + r)} 70`;
    const puff = (cx: number): string => `M${n(cx - 13)} 76C${n(cx - 15)} 70 ${n(cx - 9)} 65 ${n(cx - 4)} 67C${n(cx - 2)} 61 ${n(cx + 7)} 61 ${n(cx + 9)} 67C${n(cx + 14)} 66 ${n(cx + 17)} 72 ${n(cx + 13)} 76Z`;
    return [
      line(band(35), '#ff6b78', 7.6, false),
      line(band(27.5), '#ffad47', 7.6),
      line(band(20), '#ffd84a', 7.6),
      line(band(12.5), '#5fc8a8', 7.6),
      body(puff(16), '#f4f9ff'),
      body(puff(84), '#f4f9ff'),
      fill(`M${n(3)} 76H29C28 74 26 73 24 73.5H6C5 74 4 75 3 76Z`, '#d3e4f6'),
      fill(`M${n(71)} 76H97C96 74 94 73 92 73.5H74C73 74 72 75 71 76Z`, '#d3e4f6'),
    ];
  },
  narcissus: () => {
    const petals: Form[] = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      petals.push(body(leafShape(50 + c * 6, 44 + s * 6, 50 + c * 33, 44 + s * 33, 22), '#fffaf0'));
    }
    const shadeOf = (i: number): Form => {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      return fill(leafShape(50 + c * 10, 44 + s * 10, 50 + c * 32, 44 + s * 32, 8), '#f1e3bf');
    };
    return [
      line('M50 70Q49 80 46 92', '#5aa651', 5, false),
      body(leafShape(46, 92, 30, 66, 9), '#6cbf5e'),
      ...petals,
      ...[0, 1, 2, 3, 4, 5].map(shadeOf),
      body(circle(50, 44, 12.5), '#ffb63a'),
      fill(circle(50, 44, 8), '#f08a24'),
      fill(circle(50, 44, 4.2), '#ffd24d'),
    ];
  },
  tulip: () => [
    line('M50 56Q51 74 50 92', '#4f9e4c', 5.2, false),
    body('M50 90C44 84 30 76 22 60C34 62 44 70 50 82Z', '#62b85a'),
    body('M50 92C56 82 66 72 78 66C74 78 62 88 50 92Z', '#4f9e4c'),
    body('M28 26C34 32 40 34 44 30C46 22 50 16 50 16C50 16 54 22 56 30C60 34 66 32 72 26C76 42 72 60 50 62C28 60 24 42 28 26Z', '#ff5f6d'),
    fill('M50 16C54 22 56 30 56 30C60 34 66 32 72 26C76 42 72 60 50 62C58 52 58 34 50 16Z', '#df3d55'),
    glint(35, 41, 3.4, 7.5, 10),
  ],
  leaf: () => [
    body(leafShape(22, 80, 80, 18, 46), '#62bf6a'),
    fill(`M22 80Q${n(64)} ${n(66)} 80 18Q${n(70)} ${n(56)} 22 80Z`, '#46a057'),
    line('M24 78Q50 52 76 22', '#d8f5c8', 2.6),
    line('M44 57L36 46', '#d8f5c8', 2),
    line('M54 46L46 35', '#d8f5c8', 2),
    line('M44 57L56 60', '#d8f5c8', 2),
    line('M55 45L67 47', '#d8f5c8', 2),
    line('M22 80L14 88', '#7b5a3a', 4.2, false),
  ],
  pomegranate: () => [
    body('M42 24L40 15L46 19L50 12L54 19L60 15L58 24Z', '#c23048'),
    body(circle(50, 55, 32), '#e8445a'),
    fill(crescent(50, 55, 32, 41, 46, 31), '#c4304a'),
    body('M40 27H60L58 32H42Z', '#c23048'),
    glint(35, 44, 7, 4.4, -40),
    fill(circle(45, 36, 2), '#ffffff', 0.85),
    body(leafShape(60, 25, 82, 14, 12), '#62b85a'),
  ],
  cherries: () => [
    line('M33 62Q40 34 62 18', '#5d8a3c', 3.6, false),
    line('M67 66Q66 40 62 18', '#5d8a3c', 3.6, false),
    body(leafShape(62, 18, 86, 26, 14), '#62b85a'),
    fill(leafShape(62, 18, 86, 26, 4), '#46a057'),
    body(circle(32, 68, 16), '#e93a4f'),
    fill(crescent(32, 68, 16, 27, 63, 15.5), '#c4253f'),
    glint(26, 62, 4.2, 2.6),
    body(circle(67, 71, 16), '#f04d5e'),
    fill(crescent(67, 71, 16, 62, 66, 15.5), '#c4253f'),
    glint(61, 65, 4.2, 2.6),
  ],
  tea: () => [
    body(ellipse(50, 83, 36, 8.5), '#ffffff'),
    fill(ellipse(50, 83, 36, 8.5), '#e9eef6'),
    fill(ellipse(50, 81.5, 30, 6), '#ffffff'),
    line(`M${n(14.8)} 84A36 8.5 0 0 0 ${n(85.2)} 84`, '#5b86e0', 2.4),
    body('M31 22H69C68 34 61 41 61 50C61 60 68 66 66 77C62 81 38 81 34 77C32 66 39 60 39 50C39 41 32 34 31 22Z', '#fbf3ea'),
    fill('M37 38H63C61 43 58 46 58 51C58 60 64 66 62.5 74.5C59 77.5 41 77.5 37.5 74.5C36 66 42 60 42 51C42 46 39 43 37 38Z', '#d8551f'),
    fill('M50 38H63C61 43 58 46 58 51C58 60 64 66 62.5 74.5C60 76.5 55 77.2 50 77.3Z', '#b8401a'),
    fill(rounded(31, 20, 38, 4.4, 2.2), '#e3c98f'),
    glint(41.5, 54, 1.8, 7, 8, 0.75),
    line('M44 15Q40 10 44 6', '#c9d7ea', 2.4, false),
    line('M55 15Q59 10 55 5', '#c9d7ea', 2.4, false),
  ],
  butterfly: () => [
    body(tilted(33, 36, 17, 21, -25), '#a58bf0'),
    body(tilted(67, 36, 17, 21, 25), '#a58bf0'),
    body(tilted(36, 66, 13, 15, 25), '#ff8fb3'),
    body(tilted(64, 66, 13, 15, -25), '#ff8fb3'),
    fill(tilted(32, 34, 8, 10, -25), '#c9b5ff'),
    fill(tilted(68, 34, 8, 10, 25), '#c9b5ff'),
    fill(circle(36, 68, 4.4), '#ffd166'),
    fill(circle(64, 68, 4.4), '#ffd166'),
    body(rounded(46.5, 30, 7, 46, 3.5), '#3d3a5c'),
    line('M48 31Q42 20 38 17', '#3d3a5c', 2.2, false),
    line('M52 31Q58 20 62 17', '#3d3a5c', 2.2, false),
    body(circle(38, 17, 2.4), '#3d3a5c'),
    body(circle(62, 17, 2.4), '#3d3a5c'),
  ],
  bee: () => [
    body(tilted(40, 30, 11, 15, -25), '#dff1ff'),
    body(tilted(60, 28, 11, 15, 22), '#dff1ff'),
    fill(tilted(40, 30, 5, 9, -25), '#ffffff'),
    fill(tilted(60, 28, 5, 9, 22), '#ffffff'),
    body('M83 58L91 60L83 63Z', '#3b3324'),
    body(ellipse(52, 58, 31, 23), '#ffc83a'),
    fill('M37 37.5C41 36 45 35.4 47 35.3V80.7C45 80.6 41 80 37 78.5Z', '#3b3324'),
    fill('M58 35.4C61 35.7 64 36.6 66 37.6V78.4C64 79.4 61 80.3 58 80.6Z', '#3b3324'),
    fill(crescent(52, 58, 31, 47, 51, 30), '#f0a62a'),
    body(circle(27, 58, 13), '#3b3324'),
    fill(circle(23, 55, 2.6), '#ffffff'),
    fill(circle(22, 63, 3), '#ff9eb5', 0.8),
    line('M22 46Q18 38 13 36', '#3b3324', 2.2, false),
    body(circle(13, 36, 2.4), '#3b3324'),
  ],
  mountains: () => [
    body(circle(70, 32, 11), '#ffc83a'),
    body(poly([[8, 80], [36, 30], [52, 56], [64, 42], [92, 80]]), '#6a86d8'),
    fill(poly([[36, 30], [52, 56], [44, 80], [8, 80]]), '#6a86d8'),
    fill(poly([[36, 30], [52, 56], [46, 80], [40, 80]]), '#4d69bd'),
    fill(poly([[64, 42], [92, 80], [72, 80]]), '#4d69bd'),
    fill('M36 30L28 44.4L33 42L37 46L41 41.5L44.8 45.8Z', '#ffffff'),
    fill('M64 42L58 50L62 49L65 52L68 48.5L70.5 50.2Z', '#ffffff'),
    body('M4 80C18 70 32 72 50 77C66 72 82 70 96 80Z', '#6cbf5e'),
    fill(rounded(4, 78, 92, 6, 3), '#4fa250'),
  ],
  envelope: () => [
    body(rounded(12, 26, 76, 52, 7), '#fff2d6'),
    fill('M12.5 74L42 52L58 52L87.5 74C86 76.5 84 78 81 78H19C16 78 14 76.5 12.5 74Z', '#f4dfb0'),
    fill('M12.8 30C14 27.5 16 26 19 26H81C84 26 86 27.5 87.2 30L54 55C51.6 56.8 48.4 56.8 46 55Z', '#f9e6bd'),
    line('M14 31L46 55C48.4 56.8 51.6 56.8 54 55L86 31', '#e2c483', 2),
    body(circle(50, 56, 11.5), '#e8454f'),
    fill(heartShape(50, 50, 13), '#ff8a92'),
  ],
  pigeon: () => [
    body('M30 72L18 84L36 80Z', '#7f93b4'),
    body(ellipse(52, 60, 28, 22), '#a9bad6'),
    fill('M34 63C40 56 52 54 62 58C70 61 74 68 72 74C64 78 50 78 40 75C34 72 32 67 34 63Z', '#8ea2c4'),
    body(circle(70, 38, 15), '#a9bad6'),
    fill('M57 46C60 54 66 57 74 56C70 60 62 60 57 56Z', '#7fc7a7'),
    fill('M58 49C61 55 67 57.5 73 57C69 59.4 62 59 58 55.6Z', '#b48bd8', 0.8),
    body('M84 37L93 40L84 43Z', '#f5a35a'),
    fill(circle(75, 35, 3.2), '#2f3247'),
    fill(circle(76, 34, 1.1), '#ffffff'),
    fill(circle(69, 43, 3), '#ffb0c0', 0.75),
    line('M48 82V90', '#f08a8f', 2.8, false),
    line('M58 82V90', '#f08a8f', 2.8, false),
  ],
};

/** What each sticker shows, said to a screen reader until an app passes a translated name. */
export const STICKER_LABELS: Readonly<Record<StickerKind, string>> = {
  heart: 'A heart',
  star: 'A star',
  sparkle: 'Sparkles',
  sun: 'The sun',
  moon: 'The moon and stars',
  cloud: 'A smiling cloud',
  rainbow: 'A rainbow',
  narcissus: 'A narcissus',
  tulip: 'A tulip',
  leaf: 'A leaf',
  pomegranate: 'A pomegranate',
  cherries: 'Cherries',
  tea: 'A glass of tea',
  butterfly: 'A butterfly',
  bee: 'A bee',
  mountains: 'Mountains',
  envelope: 'A sealed letter',
  pigeon: 'A pigeon',
};

export interface StickerOptions {
  kind: StickerKind;
  /** The width and height it is shown at. */
  size?: number;
  /** The accessible name; without one the sticker is decorative and hidden, as it is on a page being read. */
  title?: string;
}

const closed = (f: Form): boolean => f.d.trimEnd().endsWith('Z');

/** The forms' outline grown by `extra` all round: the die-cut, and the shade under it. */
function grown(forms: readonly Form[], paint: string, extra: number): string {
  return forms
    .filter((f) => !f.inner)
    .map((f) => {
      const width = n((f.line ?? 0) + extra);
      return `<path d="${f.d}" fill="${closed(f) ? paint : 'none'}" stroke="${paint}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join('');
}

/** The forms as painted. */
function painted(forms: readonly Form[]): string {
  return forms
    .map((f) => {
      const soft = f.soft !== undefined && f.soft < 1 ? ` opacity="${n2(f.soft)}"` : '';
      if (f.line === undefined) return `<path d="${f.d}" fill="${f.fill}"${soft}/>`;
      const inside = closed(f) ? f.fill : 'none';
      return `<path d="${f.d}" fill="${inside}" stroke="${f.fill}" stroke-width="${n(f.line)}" stroke-linecap="round" stroke-linejoin="round"${soft}/>`;
    })
    .join('');
}

/** A sticker as a whole SVG document, its white edge and soft shade included. */
export function stickerSvg({ kind, size = STICKER_BOX, title }: StickerOptions): string {
  const make = ART[kind];
  if (!make) throw new RangeError(`art: no sticker ${String(kind)}`);
  const forms = make();
  const label = title ? `<title>${escapeXml(title)}</title>` : '';
  const role = title ? ' role="img"' : ' aria-hidden="true"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(size)}" height="${n(size)}" viewBox="0 0 ${STICKER_BOX} ${STICKER_BOX}"${role}>${label}` +
    `<g opacity="0.16" transform="translate(0.6 2.2)">${grown(forms, '#3a2a18', CUT * 2 + 1.4)}</g>` +
    `<g>${grown(forms, '#ffffff', CUT * 2)}</g>` +
    painted(forms) +
    `</svg>`
  );
}

/** A sticker's drawing alone, without the document around it, to set inside another drawing at (0, 0)–(100, 100). */
export function stickerInner(kind: StickerKind): string {
  return stickerSvg({ kind }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
}
