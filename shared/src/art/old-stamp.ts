/**
 * An old postage stamp, used and kept: the shared stamp shape (stamp.ts) on paper gone cream with age and toned at its
 * edges, a cover printed in ink that has faded, a glyph left in the paper's colour, a few foxing spots, and a postmark
 * struck across one upper corner. It is drawn whole as one picture the size of `stampBox`, with room under the cover
 * (`stampSize`) for the word each app prints itself. A seed picks the spots and the postmark, so a stamp is always
 * drawn the same and a row of them differs.
 */
import { HUES, isHueName, type HueName, type HueScheme } from '../hues.js';
import { STAMP_GLOW_REACH, STAMP_NIGHT_REACH, stampBox, stampGlow, stampOutline, stampShapeFor, stampSize } from './stamp.js';
import { mix, n2 as num, n3, prefixFor, seeded } from './svg.js';

/** An old stamp's colours in a scheme: the paper, the ink its word is printed in, and its glow. */
export interface OldStampLook {
  paper: string;
  ink: string;
  glow: string;
  reach: number;
  strength: number;
}

/** Paper yellowed with the years; by night a step quieter, as a game stamp's is. */
const PAPER = { light: '#f1e3c3', dark: '#e4d2ab' } as const;

/** The brown the years leave: the edges' toning, the foxing and the cover's fading. */
const AGE = '#a7834f';
const FOXING = '#9a6a3a';

/** A postmark's ink, a worn blue-black, and how much of it took. */
const POSTMARK = { ink: '#2a2d45', opacity: 0.5 } as const;

/** The word's ink: a deep sepia that keeps 7:1 on the paper in both schemes (old-stamp.test.ts). */
const INK = '#3a2817';

export function oldStampLook(scheme: HueScheme): OldStampLook {
  return scheme === 'light'
    ? { paper: PAPER.light, ink: INK, glow: '#c4a06a', reach: STAMP_GLOW_REACH, strength: 0.3 }
    : { paper: PAPER.dark, ink: INK, glow: '#d9b878', reach: STAMP_NIGHT_REACH, strength: 0.34 };
}

/** A cover's colour once its ink has faded: drawn toward the age's brown, then a little toward the paper. */
export function fadedInk(hue: HueName): string {
  return mix(mix(HUES.light[hue].base, AGE, 0.28), PAPER.light, 0.14);
}

export interface OldStampOptions {
  width: number;
  scheme: HueScheme;
  hue: HueName;
  /** The glyph on the cover, as path data in a square of `glyphBox` (an icon from the apps' own set). */
  glyph: readonly string[];
  glyphBox: number;
  /** The reader's text size, which makes room for the word as a game stamp does. */
  textScale?: number;
  /** Picks the spots and the postmark. */
  seed: string;
  /** Which upper corner the postmark is struck over; the seed picks when it is not given. */
  postmark?: 'left' | 'right';
  idPrefix?: string;
}

/** An old stamp as one picture `stampBox` in size, the stamp `inset` from each side; `height` is the stamp's own. */
export function oldStampSvg(opts: OldStampOptions): { svg: string; height: number; pad: number; art: number } {
  const { width, scheme, hue, glyph, glyphBox } = opts;
  if (!isHueName(hue)) throw new RangeError(`art: no hue called ${String(hue)}`);
  if (!(glyphBox > 0) || glyph.length === 0) throw new RangeError('art: an old stamp needs a glyph');
  const look = oldStampLook(scheme);
  const { height, pad, art } = stampSize(width, false, opts.textScale ?? 1);
  const box = stampBox(width, height, look.strength, look.reach);
  const outline = stampOutline(width, height, stampShapeFor(width));
  const rnd = seeded(`old-stamp:${opts.seed}`);
  const id = prefixFor(opts.idPrefix, 'old-stamp', opts.seed, scheme, hue, width, height);
  const cover = fadedInk(hue);

  const glow = stampGlow(look.reach)
    .map((ring) => `<path d="${outline}" fill="none" stroke="${look.glow}" stroke-width="${ring.width}" stroke-linejoin="round" stroke-opacity="${n3(ring.opacity * look.strength)}"/>`)
    .join('');

  // The paper darkens along its edges and most in its corners: three faint layers outside ever deeper rounded boxes.
  const toning = [2.5, 5.5, 9.5]
    .map((inset) => `<path d="M-4 -4H${num(width + 4)}V${num(height + 4)}H-4Z${wornBox(width, height, inset, rnd)}" fill="${AGE}" fill-rule="evenodd" fill-opacity="0.08"/>`)
    .join('');

  // The cover, printed square-cornered as old stamps were, inside a fine printed frame of the same ink.
  const r = num(art * 0.06);
  const frame = `<rect x="${num(pad - 3.5)}" y="${num(pad - 3.5)}" width="${num(art + 7)}" height="${num(art + 7)}" rx="${num(art * 0.08)}" fill="none" stroke="${cover}" stroke-width="1.1" stroke-opacity="0.75"/>`;
  const plate = `<rect x="${num(pad)}" y="${num(pad)}" width="${num(art)}" height="${num(art)}" rx="${r}" fill="${cover}"/>`;
  // Its one highlight, a broad paler plane across the top corner, kept to the cover.
  const light =
    `<clipPath id="${id}c"><rect x="${num(pad)}" y="${num(pad)}" width="${num(art)}" height="${num(art)}" rx="${r}"/></clipPath>` +
    `<circle cx="${num(pad + art * 0.18)}" cy="${num(pad - art * 0.02)}" r="${num(art * 0.6)}" fill="${look.paper}" fill-opacity="0.13" clip-path="url(#${id}c)"/>`;
  // Where the ink wore through to the paper: a few small flecks near the cover's edges.
  let worn = '';
  for (let i = 0; i < 9; i++) {
    const edge = rnd() < 0.5;
    const x = pad + (edge ? (rnd() < 0.5 ? rnd() * 0.12 : 0.88 + rnd() * 0.12) : rnd()) * art;
    const y = pad + (edge ? rnd() : rnd() < 0.5 ? rnd() * 0.12 : 0.88 + rnd() * 0.12) * art;
    worn += `<circle cx="${num(x)}" cy="${num(y)}" r="${num(0.5 + rnd() * 1.1)}"/>`;
  }
  const flecks = `<g fill="${look.paper}" fill-opacity="0.55" clip-path="url(#${id}c)">${worn}</g>`;

  // The glyph left in the paper's colour, as if the plate printed round it.
  const size = art * 0.54;
  const k = size / glyphBox;
  const mark = `<g transform="translate(${num(pad + (art - size) / 2)} ${num(pad + (art - size) / 2)}) scale(${n3(k)})" fill="${look.paper}">${glyph.map((d) => `<path d="${d}"/>`).join('')}</g>`;

  // Foxing: a few brown spots in the margins, where damp found the paper.
  let spots = '';
  for (let i = 0; i < 5; i++) {
    const side = Math.floor(rnd() * 4);
    const along = 0.12 + rnd() * 0.76;
    const into = 3 + rnd() * (pad - 6);
    const x = side === 0 ? into : side === 1 ? width - into : along * width;
    const y = side === 2 ? into : side === 3 ? height - into : along * height;
    spots += `<circle cx="${num(x)}" cy="${num(y)}" r="${num(0.7 + rnd() * 1.3)}"/>`;
  }
  const foxing = `<g fill="${FOXING}" fill-opacity="0.32">${spots}</g>`;

  // The postmark: two rings over one upper corner of the cover and wavy lines running off across it, kept to the paper.
  const right = opts.postmark ? opts.postmark === 'right' : rnd() < 0.5;
  const cx = pad + (right ? art * 0.8 : art * 0.2);
  const cy = pad + art * (0.16 + rnd() * 0.06);
  const ring = art * 0.3;
  const turn = (rnd() - 0.5) * 30;
  let waves = '';
  const lane = art * 0.11;
  const wave = art * 0.075;
  for (let i = -1; i <= 1; i++) {
    const y = cy + i * lane;
    const from = right ? cx - ring - art * 0.06 : cx + ring + art * 0.06;
    const step = right ? -wave : wave;
    let d = `M${num(from)} ${num(y)}`;
    for (let j = 0; j < 5; j++) d += `q${num(step / 2)} ${num(j % 2 ? wave * 0.55 : -wave * 0.55)} ${num(step)} 0`;
    waves += d;
  }
  const postmark =
    `<clipPath id="${id}p"><path d="${outline}"/></clipPath>` +
    `<g clip-path="url(#${id}p)" fill="none" stroke="${POSTMARK.ink}" stroke-opacity="${POSTMARK.opacity}" stroke-linecap="round">` +
    `<g transform="rotate(${n3(turn)} ${num(cx)} ${num(cy)})">` +
    `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(ring)}" stroke-width="1.6"/>` +
    `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(ring * 0.7)}" stroke-width="1"/>` +
    `<path d="M${num(cx - ring * 0.62)} ${num(cy - ring * 0.14)}H${num(cx + ring * 0.62)}M${num(cx - ring * 0.62)} ${num(cy + ring * 0.14)}H${num(cx + ring * 0.62)}" stroke-width="1"/>` +
    `<path d="${waves}" stroke-width="1.4"/></g></g>`;

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(box.width)}" height="${num(box.height)}" viewBox="0 0 ${num(box.width)} ${num(box.height)}" aria-hidden="true">` +
    `<g transform="translate(${box.inset} ${box.inset})">${glow}<path d="${outline}" fill="${look.paper}"/>` +
    `<g clip-path="url(#${id}p)">${toning}</g>${foxing}${frame}${plate}${light}${flecks}${mark}${postmark}</g></svg>`;
  return { svg, height, pad, art };
}

/**
 * A box `inset` inside the stamp whose corners are cut round and whose edges waver a little: what lies outside it is
 * the band the years have toned. Its sides are a superellipse's, square in the middle and rounding into the corners.
 */
function wornBox(width: number, height: number, inset: number, rnd: () => number): string {
  const cx = width / 2;
  const cy = height / 2;
  const rx = width / 2 - inset;
  const ry = height / 2 - inset;
  const count = 32;
  const pts = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = 1 + (rnd() - 0.5) * 0.025;
    return [cx + Math.sign(c) * Math.abs(c) ** 0.5 * rx * k, cy + Math.sign(s) * Math.abs(s) ** 0.5 * ry * k] as const;
  });
  // Through the midpoints, each corner a control point: a smooth closed curve.
  const mid = (a: readonly [number, number], b: readonly [number, number]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  const start = mid(pts[count - 1]!, pts[0]!);
  let d = `M${num(start[0])} ${num(start[1])}`;
  for (let i = 0; i < count; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % count]!);
    d += `Q${num(p[0])} ${num(p[1])} ${num(m[0])} ${num(m[1])}`;
  }
  return `${d}Z`;
}
