/**
 * The road certificate's sheet, drawn as a security printer would: ivory paper; a woven band of fine green lines round
 * it, mitred at each corner; an emblem over the title; a faint lace rosette
 * behind the words whose curves are worked out from the certificate's own number, so no two sheets share one; the
 * signature on its line, signed on Hevalo's behalf; the QR code that opens the page checking it; and the wax seal on its green silk
 * ribbon, pressed with the road's apples (one, two, or three in gold) round a ring of the sun's 21 rays. The words are
 * the apps' (shared `CERTIFICATE_LINES`), laid over the sheet, so every language and name is set in real type. The paper
 * is the same by day and by night.
 */
import type { CertificateTier } from '../certificate.js';
import { drawHevalo } from '../characters/hevalo.js';
import { giftLoopParts } from './gift-art.js';
import { laurel } from './paint.js';
import type { Metal } from './palette.js';
import { applePath, sealApples } from '../lesson-rounds.js';
import { qrModules } from '../qr.js';
import { PATH_WAX, type PathWaxColours } from './path-land.js';
import { escapeXml, mix, n, n2, prefixFor, seeded, type Pt } from './svg.js';
import { ellipsePath, fill, smoothPath, stroke } from './valley.js';

/** The sheet's own units: A4 lying down. */
export const CERTIFICATE_SHEET = { width: 1400, height: 990 } as const;

/** The paper and its inks; the words are set in `text`, `title` and `soft`. */
export const CERTIFICATE_INK = {
  paper: '#f8f2e3',
  margin: '#efe5cd',
  lace: '#e4e3cf',
  green: '#2d5a45',
  red: '#9a3128',
  gold: '#c8922c',
  text: '#2b241b',
  title: '#24493a',
  soft: '#6b604f',
  /** the signature's blue-black, as a fountain pen writes */
  pen: '#1f2d4a',
} as const;

/** Where the seal is pressed and how large, and where the QR code sits, on the sheet. */
export const CERTIFICATE_SEAL = { cx: 700, cy: 758, r: 86 } as const;
export const CERTIFICATE_QR = { cx: 1070, cy: 772, size: 124 } as const;
/** Where the emblem stands over the title: its middle and the radius of its medallion. */
const EMBLEM = { cx: 700, cy: 184, r: 60 } as const;

/** The medallion's gold: its face, the light along its upper left and the shade along its lower right. */
const GOLD = { face: '#cf9a35', light: '#f1d283', shade: '#a87420', deep: '#7a5214' } as const;

/** The mortarboard: black cloth, its board a step lighter on top, and a gold tassel. */
const CAP = { top: '#36393c', side: '#222426', edge: '#17191a', sheen: '#575c61' } as const;

const BAND = { outer: 30, inner: 74 } as const;

/**
 * The signature, a deer in one line, traced from the hand-drawn original as the centre of its pen line: drawn
 * on a box `width` by `height`, with a pen `stroke` wide.
 */
const SIGNATURE = {
  width: 91.0,
  height: 200,
  stroke: 2.3,
  d: 'M9.4 0C9.4 0.3 9.4 1.1 9.5 1.7C9.6 2.2 8.9 0.6 10 3.1C11.2 5.6 14.6 12.9 16.4 16.6C18.3 20.4 19.2 22.3 21.1 25.7C23.1 29.1 25.6 33.4 27.9 36.9C30.2 40.5 33.6 44.9 35 47.2C36.4 49.5 35.3 48.8 36.2 50.6C37.2 52.3 39.4 55.7 40.6 57.7C41.8 59.6 41.5 59.2 43.7 62.3C46 65.4 51.1 72.3 54.1 76.3C57.1 80.3 59.6 83.4 61.9 86.3C64.2 89.1 65.9 91.2 68 93.5C70.1 95.8 71 97 74.4 100.3C77.9 103.6 86 111 88.6 113.3C91.1 115.6 89.2 113.8 89.5 113.9C89.7 114 89.9 114.1 90.1 114C90.3 113.9 90.6 113.8 90.7 113.4C90.9 113.1 90.9 116 91 111.9C91 107.8 91 92.8 90.8 88.6C90.7 84.4 90.4 87.3 90 86.8C89.6 86.3 89.2 86 88.4 85.7C87.7 85.5 86.5 85.2 85.7 85.3C84.8 85.3 84.1 85.5 83.4 85.9C82.7 86.3 82.7 86.3 81.7 87.6C80.6 88.8 78.1 91.9 77.1 93.3C76.1 94.6 76 94.9 75.6 95.6C75.2 96.4 74.9 96.6 74.6 97.8C74.3 99 73.9 100.9 73.8 102.8C73.7 104.8 73.2 105.8 74 109.5C74.8 113.2 77.3 120.5 78.5 125.1C79.6 129.7 80.4 134.5 80.9 137.3C81.4 140 81.3 139.4 81.4 141.7C81.4 144.1 81.3 149.6 81.3 151.4C81.2 153.3 81.1 152.2 80.9 152.6C80.7 152.9 81.1 152.7 80.2 153.5C79.2 154.2 77.5 155.3 75.3 157C73.1 158.8 69.2 162.1 67.1 163.9C65 165.8 63.9 167 62.9 168.2C61.9 169.3 61.8 169.6 61.1 170.8C60.4 172 59.7 173.3 58.8 175.4C58 177.5 56.8 181.5 56.1 183.2C55.4 184.9 54.9 184.4 54.6 185.9C54.2 187.4 54.1 189.7 54 192C53.9 194.4 54 198.7 54 200M35.7 48.1C36.1 48.2 36.7 48 37.7 48.6C38.7 49.2 40 50.5 41.6 51.5C43.2 52.5 45.8 54.2 47.5 54.8C49.1 55.5 50.3 55.4 51.4 55.5C52.6 55.6 53.7 55.5 54.4 55.4C55.1 55.4 55.6 55.2 55.9 55.1C56.2 54.9 56.2 54.8 56.3 54.6C56.4 54.3 56.6 54.9 56.4 53.5C56.2 52.2 55.7 48.7 55 46.4C54.4 44.2 53 41.2 52.4 39.9C51.8 38.6 51.9 39 51.5 38.6C51.2 38.2 50.8 37.8 50.3 37.5C49.8 37.3 49 37.1 48.5 37.2C48 37.2 47.7 37.6 47.5 38C47.3 38.3 47.2 38.8 47.3 39.5C47.3 40.1 47.5 41 47.8 41.8C48.1 42.5 48 42.5 48.9 43.9C49.8 45.2 51.9 48.4 53.1 49.8C54.2 51.2 55.3 51.7 55.9 52.5C56.6 53.4 55.5 53.1 57.1 54.9C58.8 56.7 63.7 61.5 65.8 63.4C67.8 65.3 68.3 65.5 69.6 66.5C70.9 67.5 72.4 68.7 73.5 69.2C74.7 69.8 75.3 69.9 76.6 70.1C77.9 70.2 80.1 70.2 81.2 70.1C82.4 70.1 83 70 83.7 69.8C84.3 69.7 84.7 69.6 85 69.3C85.4 68.9 85.6 68.6 85.7 68C85.8 67.4 85.9 67.2 85.8 65.5C85.7 63.9 85.3 59.8 85 58.2C84.7 56.7 84.7 57.3 83.8 56.2C83 55.1 80.6 52.4 79.9 51.6M54.6 185C54.5 184.6 54.2 184.4 54 183C53.9 181.6 54 178 54 176.6C53.9 175.3 53.9 175.3 53.7 174.6C53.5 173.9 53.3 173.1 53 172.4C52.6 171.6 53 171.6 51.6 170C50.1 168.4 46.4 164.5 44.2 162.6C42.1 160.8 39.8 159.8 38.5 159.1C37.2 158.3 36.9 158.4 36.3 158.2C35.7 158 36 158 34.7 157.9C33.4 157.9 29.9 157.8 28.4 157.9C26.8 157.9 26.6 158 25.5 158.3C24.4 158.6 23.4 158.9 21.9 159.7C20.3 160.5 17.5 162.1 16.1 163.1C14.6 164.2 14.3 164.6 13.1 165.9C11.9 167.2 10.3 169.2 9 171C7.7 172.8 6.3 175 5.3 176.7C4.3 178.4 3.6 180.3 3 181.2C2.5 182.2 2.1 182.2 1.9 182.3C1.6 182.5 1.5 182.3 1.4 182C1.3 181.7 1.1 181.2 1.1 180.5C1.1 179.8 1.1 178.8 1.4 177.7C1.6 176.5 2.4 175.1 2.8 173.6C3.2 172 3.4 171.5 3.5 168.4C3.7 165.2 3.7 157.5 3.6 154.8C3.5 152.1 3.5 153 3.1 152C2.7 151.1 1.5 149.9 1 149.1C0.5 148.3 0.5 148.2 0.3 147.3C0.1 146.3 -0 144.3 0 143.1C0.1 141.9 0.2 140.8 0.5 139.9C0.8 139.1 1 138.8 1.8 137.9C2.6 137 4.3 135.6 5.4 134.4C6.5 133.2 6.9 132.3 8.5 130.6C10 128.9 13.1 125.8 14.7 124.5C16.2 123.1 16.6 123.1 17.7 122.6C18.9 122 20.4 121.6 21.4 121.3C22.4 121 20.9 120.9 23.8 120.8C26.7 120.6 34.3 120.4 38.9 120.3C43.5 120.2 49.2 120.3 51.6 120.3C54.1 120.3 53.1 120.3 53.7 120.4C54.3 120.5 54.8 120.6 55.2 120.8C55.7 121.1 56.1 121.4 56.5 121.8C57 122.2 57.5 122.9 57.9 123.4C58.2 123.9 58.5 124.3 58.7 124.7C59 125.2 59.1 125.5 59.3 126.2C59.4 126.9 59.5 126.5 59.5 128.7C59.5 130.8 59.5 137.1 59.5 139.3C59.5 141.4 59.4 141 59.2 141.7C59.1 142.4 58.9 142.8 58.5 143.5C58.1 144.2 57.4 145.2 56.9 145.8C56.3 146.5 55.7 146.9 55 147.4C54.3 147.8 54.3 148 52.5 148.5C50.7 149.1 46.9 150 44.1 150.8C41.3 151.7 37.4 152.8 35.5 153.6C33.6 154.3 33.7 154.5 32.8 155.3C31.9 156.1 30.9 157 29.9 158.3C29 159.6 28.1 161.6 27.2 163.2C26.2 164.7 24.9 166.2 24.2 167.5C23.5 168.7 23.1 169.8 22.8 170.7C22.5 171.7 22.6 170.2 22.5 173.1C22.5 176.1 22.5 185.8 22.5 188.3',
} as const;

/** Where the signature stands on its line: its middle, its foot and its height. */
const SIGNED = { cx: 330, foot: 806, height: 168 } as const;

/** The ribbon: deep green silk with a fine gold line near each edge, a step darker where it turns under the seal. */
const RIBBON = { face: '#2b5c45', shade: '#1d4232', edge: '#d3a53e' } as const;

// ─────────────────────────────────────────────────────────── lines

/** A point relative to another, each first rounded as written, so a long run of relative steps never drifts. */
function rel(from: Pt, to: Pt): string {
  const r = (v: number): number => Math.round(v * 10) / 10;
  return `${n(r(to[0]) - r(from[0]))} ${n(r(to[1]) - r(from[1]))}`;
}

/**
 * Waves along one side of the band, as security printers lay them: `strands` sines a quarter wave apart, each one cubic
 * per quarter wave. The side holds a whole number of quarter waves, so its weave reads the same from either corner and
 * meets the next side's as a mirror image on the mitre; it runs on `over` past each end, to be cut there.
 */
function run(from: Pt, to: Pt, amp: number, wave: number, strands: number, over: number): string {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const len = Math.hypot(dx, dy);
  const u: Pt = [dx / len, dy / len];
  const v: Pt = [-u[1], u[0]];
  const count = Math.max(1, Math.round((4 * len) / wave));
  const q = len / count;
  const k = (2 * Math.PI) / (4 * q);
  const extra = Math.ceil(over / q);
  const at = (s: number, t: number): Pt => [from[0] + u[0] * s + v[0] * t, from[1] + u[1] * s + v[1] * t];
  let d = '';
  for (let i = 0; i < strands; i++) {
    const phase = (i * 2 * Math.PI) / strands;
    const y = (s: number): number => amp * Math.sin(k * s + phase);
    const slope = (s: number): number => amp * k * Math.cos(k * s + phase);
    let here = at(-extra * q, y(-extra * q));
    d += `M${n(here[0])} ${n(here[1])}`;
    for (let j = -extra; j < count + extra; j++) {
      const [s0, s1] = [j * q, (j + 1) * q];
      const c1 = at(s0 + q / 3, y(s0) + (slope(s0) * q) / 3);
      const c2 = at(s1 - q / 3, y(s1) - (slope(s1) * q) / 3);
      const end = at(s1, y(s1));
      d += `c${rel(here, c1)} ${rel(here, c2)} ${rel(here, end)}`;
      here = end;
    }
  }
  return d;
}

/**
 * Closed curves round a centre whose radius swells and falls `lobes` times, `strands` of them turned evenly apart, each
 * written as one cubic per quarter lobe from its exact slope, so the lace stays small however fine it is.
 */
function lace(cx: number, cy: number, r: number, amp: number, lobes: number, strands: number, turn = 0): string {
  let d = '';
  const steps = lobes * 4;
  const h = (2 * Math.PI) / steps;
  for (let i = 0; i < strands; i++) {
    const phase = turn + (i * 2 * Math.PI) / strands;
    const at = (a: number): { p: Pt; v: Pt } => {
      const rho = r + amp * Math.sin(lobes * a + phase);
      const drho = amp * lobes * Math.cos(lobes * a + phase);
      return { p: [cx + rho * Math.cos(a), cy + rho * Math.sin(a)], v: [drho * Math.cos(a) - rho * Math.sin(a), drho * Math.sin(a) + rho * Math.cos(a)] };
    };
    let here = at(0);
    d += `M${n(here.p[0])} ${n(here.p[1])}`;
    for (let j = 1; j <= steps; j++) {
      const next = at(j * h);
      const c1: Pt = [here.p[0] + (here.v[0] * h) / 3, here.p[1] + (here.v[1] * h) / 3];
      const c2: Pt = [next.p[0] - (next.v[0] * h) / 3, next.p[1] - (next.v[1] * h) / 3];
      d += `c${rel(here.p, c1)} ${rel(here.p, c2)} ${rel(here.p, next.p)}`;
      here = next;
    }
    d += 'Z';
  }
  return d;
}

/** A rectangle's outline as a path, for the rules round the sheet. */
const rect = (x: number, y: number, w: number, h: number): string => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;

/** A diamond standing on its tip, `r` from its middle to each point. */
const diamond = (cx: number, cy: number, r: number): string => `M${n(cx)} ${n(cy - r)}L${n(cx + r)} ${n(cy)}L${n(cx)} ${n(cy + r)}L${n(cx - r)} ${n(cy)}Z`;

// ─────────────────────────────────────────────────────────── parts

/**
 * The band round the sheet: a margin a shade deeper than the paper, a fine rule, the weave, and a heavier rule with a
 * fine one inside it. Each side's weave is cut on the corner's mitre, where it meets its neighbour's mirror image, as a
 * framer joins a moulding.
 */
function band(clip: (d: string) => string): string {
  const { width: W, height: H } = CERTIFICATE_SHEET;
  const { green } = CERTIFICATE_INK;
  const { outer: o, inner: i } = BAND;
  const half = (i - o) / 2;
  // corner k of the sheet (clockwise from the top left), `inset` in from both its edges
  const at = (k: number, inset: number): Pt => [k === 1 || k === 2 ? W - inset : inset, k >= 2 ? H - inset : inset];
  const xy = (p: Pt): string => `${n(p[0])} ${n(p[1])}`;
  const frame = (inset: number): string => rect(inset, inset, W - 2 * inset, H - 2 * inset);
  let out = `<path d="${rect(0, 0, W, H)}${frame(o)}" fill="${CERTIFICATE_INK.margin}" fill-rule="evenodd"/>`;
  for (let k = 0; k < 4; k++) {
    const next = (k + 1) % 4;
    const side = `M${xy(at(k, o))}L${xy(at(next, o))}L${xy(at(next, i))}L${xy(at(k, i))}Z`;
    const weave = run(at(k, o + half), at(next, o + half), half - 5, 44, 4, half);
    out += `<g clip-path="url(#${clip(side)})"><path d="${weave}" fill="none" stroke="${green}" stroke-width="0.9"/></g>`;
  }
  out += stroke([0, 1, 2, 3].map((k) => `M${xy(at(k, o))}L${xy(at(k, i))}`).join(''), green, 0.9);
  out += stroke(frame(o), green, 1.2) + stroke(frame(i), green, 2) + stroke(frame(i + 7), green, 0.7);
  return out;
}

/** The faint lace behind the words, its lobes, swell and turn worked out from the number, so each sheet's is its own. */
function underprint(code: string): string {
  const rand = seeded(`certificate|${code}`);
  const lobes = 26 + Math.floor(rand() * 10);
  const swell = 26 + rand() * 14;
  const turn = rand() * Math.PI * 2;
  const inner = 15 + Math.floor(rand() * 7);
  const { lace: ink } = CERTIFICATE_INK;
  const cx = CERTIFICATE_SHEET.width / 2;
  const cy = 470;
  return (
    `<path d="${lace(cx, cy, 300, swell, lobes, 6, turn)}" fill="none" stroke="${ink}" stroke-width="0.9"/>` +
    `<path d="${lace(cx, cy, 236, swell * 0.55, lobes * 2, 3, -turn)}" fill="none" stroke="${ink}" stroke-width="0.7"/>` +
    `<path d="${lace(cx, cy, 150, swell * 0.7, inner, 5, turn / 2)}" fill="none" stroke="${ink}" stroke-width="0.7"/>`
  );
}

/** An arc of a circle round (`cx`, `cy`), from `from` to `to` degrees clockwise from three o'clock. */
function arc(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [a0, a1] = [(from * Math.PI) / 180, (to * Math.PI) / 180];
  const large = to - from > 180 ? 1 : 0;
  return `M${n(cx + Math.cos(a0) * radius)} ${n(cy + Math.sin(a0) * radius)}A${n(radius)} ${n(radius)} 0 ${large} 1 ${n(cx + Math.cos(a1) * radius)} ${n(cy + Math.sin(a1) * radius)}`;
}

/** A gold ring from `inner` to `outer` round the emblem's middle, lit on its upper left and shaded on its lower right. */
function goldRing(inner: number, outer: number): string {
  const { cx, cy } = EMBLEM;
  const mid = (inner + outer) / 2;
  const w = outer - inner;
  return (
    `<path d="${ellipsePath(cx, cy, outer, outer)}${ellipsePath(cx, cy, inner, inner)}" fill="${GOLD.face}" fill-rule="evenodd"/>` +
    stroke(arc(cx, cy, mid, 160, 290), GOLD.light, w * 0.45) +
    stroke(arc(cx, cy, mid, 0, 110), GOLD.shade, w * 0.45) +
    stroke(ellipsePath(cx, cy, inner, inner), GOLD.deep, 0.8) +
    stroke(ellipsePath(cx, cy, outer, outer), GOLD.deep, 0.8)
  );
}

/** On Hevalo's own grid, the point that sits on the medallion's middle, and how large he is drawn. */
const SITTER = { x: 255, y: 296, k: 0.27 } as const;

/** Hevalo's drawing placed on the medallion. */
function seat(inner: string): string {
  const { cx, cy } = EMBLEM;
  const { x, y, k } = SITTER;
  return `<g transform="translate(${n(cx - x * k)} ${n(cy - y * k)}) scale(${n2(k)})">${inner}</g>`;
}

/** The medallion: a fine green ring, a gold band and a green field, with Hevalo's chest cut to the field. */
function medallion(clip: (d: string) => string, art: ReturnType<typeof drawHevalo>): string {
  const { cx, cy, r } = EMBLEM;
  const field = ellipsePath(cx, cy, r, r);
  return (
    stroke(ellipsePath(cx, cy, r + 12, r + 12), CERTIFICATE_INK.green, 0.8) +
    goldRing(r, r + 7) +
    fill(field, CERTIFICATE_INK.green) +
    stroke(ellipsePath(cx, cy, r - 4, r - 4), '#3d7058', 0.8) +
    `<g clip-path="url(#${clip(field)})">${seat(art.chest ?? art.body)}</g>`
  );
}

/** Hevalo's portrait in a gold-rimmed medallion, his antlers and ears standing out over its rim. */
function cameo(p: string, clip: (d: string) => string): string {
  const art = drawHevalo(p);
  return medallion(clip, art) + seat(art.head + art.eyes.open + art.mouths.rest + art.overlay);
}

/** A point turned `deg` degrees about (`ox`, `oy`). */
function turn([x, y]: Pt, deg: number, ox: number, oy: number): Pt {
  const a = (deg * Math.PI) / 180;
  const [dx, dy] = [x - ox, y - oy];
  return [ox + dx * Math.cos(a) - dy * Math.sin(a), oy + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** A mortarboard set at a slant on Hevalo's head, in his own units, its tassel hanging from the right-hand corner. */
function mortarboard(): string {
  const tilt = -8;
  const [ox, oy] = [255, 150];
  const t = (x: number, y: number): string => {
    const [a, b] = turn([x, y], tilt, ox, oy);
    return `${n(a)} ${n(b)}`;
  };
  const poly = (pts: readonly (readonly [number, number])[]): string => `M${pts.map(([x, y]) => t(x, y)).join('L')}Z`;
  let out = '';
  out += `<path d="M${t(166, 136)}L${t(344, 136)}L${t(340, 194)}Q${t(255, 210)} ${t(170, 194)}Z" fill="${CAP.side}"/>`;
  out += fill(poly([[66, 124], [255, 170], [444, 124], [444, 134], [255, 181], [66, 134]]), CAP.edge);
  out += fill(poly([[255, 78], [444, 124], [255, 170], [66, 124]]), CAP.top);
  out += `<path d="M${t(66, 124)}L${t(255, 78)}L${t(444, 124)}" fill="none" stroke="${CAP.sheen}" stroke-width="3.5" stroke-linejoin="round"/>`;
  // The tassel's cord runs from the button to the right-hand corner and hangs straight down from there.
  const corner = turn([426, 128], tilt, ox, oy);
  const button = turn([255, 124], tilt, ox, oy);
  const [hx, hy] = corner;
  const drop = 70;
  out += `<path d="M${n(button[0])} ${n(button[1])}L${n(hx)} ${n(hy)}L${n(hx)} ${n(hy + drop)}" fill="none" stroke="${GOLD.face}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += fill(ellipsePath(button[0], button[1], 12, 7), GOLD.face) + fill(ellipsePath(button[0] - 2.5, button[1] - 2.5, 5, 2.8), GOLD.light);
  const top = hy + drop - 4;
  out += fill(`M${n(hx - 7)} ${n(top)}L${n(hx + 7)} ${n(top)}L${n(hx + 17)} ${n(top + 54)}L${n(hx - 17)} ${n(top + 54)}Z`, GOLD.face);
  out += fill(`M${n(hx + 2)} ${n(top)}L${n(hx + 7)} ${n(top)}L${n(hx + 17)} ${n(top + 54)}L${n(hx + 7)} ${n(top + 54)}Z`, GOLD.shade);
  out += stroke(`M${n(hx - 3)} ${n(top + 14)}L${n(hx - 7)} ${n(top + 54)}M${n(hx + 1)} ${n(top + 14)}L${n(hx + 1)} ${n(top + 54)}`, GOLD.light, 1.6);
  out += fill(`M${n(hx - 9)} ${n(top - 8)}h18v11h-18Z`, GOLD.deep);
  return out;
}

/** Hevalo in his mortarboard, winking, the antlers come up through the board. */
function graduate(p: string, clip: (d: string) => string): string {
  const art = drawHevalo(p);
  const rig = art.rig!;
  return (
    medallion(clip, art) +
    seat(rig.ears.left.art + rig.ears.right.art + rig.face + art.eyes.wink + art.mouths.grin + art.overlay + mortarboard() + rig.crown)
  );
}

/** A colour turned to gold, the apple's dark reds stretched up so its skin reads as polished gold rather than bronze. */
function gilt(colour: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const t = Math.max(0, Math.min(1, (light - 0.02) / 0.42));
  const ramp: readonly string[] = ['#6a420c', '#9a6616', '#c38a26', '#dca83a', '#ecc45a', '#f7dd8c', '#fff2c8'];
  const at = t * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(at));
  return mix(ramp[i]!, ramp[i + 1]!, at - i);
}

/** The shop's painted apple (its skin, leaf and glint) on its own, without the table it stands on. */
function paintedApple(gold: boolean): string {
  const parts = giftLoopParts('sev', 1);
  let inner = parts.layers.map((l) => l.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')).join('');
  if (gold) inner = inner.replace(/#[0-9a-fA-F]{6}\b/g, (c) => (c.toLowerCase() === '#ffffff' || c.toLowerCase() === '#fff7ec' ? c : gilt(c)));
  return inner;
}

/** A painted apple in a corded roundel. */
function appleRoundel(gold: boolean): string {
  const { cx } = EMBLEM;
  const cy = EMBLEM.cy - 6;
  const r = 66;
  const { green, paper } = CERTIFICATE_INK;
  let out = fill(ellipsePath(cx, cy, r, r), paper);
  out += stroke(lace(cx, cy, r - 8, 3, 44, 3), green, 0.7);
  out += stroke(ellipsePath(cx, cy, r, r), green, 1.6) + stroke(ellipsePath(cx, cy, r - 16, r - 16), green, 0.8);
  // The apple is painted on a square 120 across, its body's middle near (58, 66).
  const k = 1.0;
  out += `<g transform="translate(${n(cx - 57 * k)} ${n(cy - 62 * k)}) scale(${n2(k)})">${paintedApple(gold)}</g>`;
  return out;
}

/** The cup's gold, bright and warm as polished brass: its face, a light and a shine, a shade and the dark inside. */
const CUP = { face: '#f0b323', light: '#ffd65c', shine: '#fff1b8', shade: '#d18a10', deep: '#a5640a', inside: '#8a520a' } as const;

/** The wooden base under the cup: a lit top, its face and a darker foot, with a gold plate. */
const BASE = { top: '#9a6239', face: '#6f4122', foot: '#4f2c14', rim: '#c88a1c', plate: '#f4cd5e' } as const;

/** Where the trophy stands on the sheet: its middle, the top of Hevalo's antlers, and its height to the foot of the base. */
const TROPHY = { cx: 700, top: 92, height: 170 } as const;

/** A colour turned to the cup's bright gold, by how light it is among Hevalo's own colours. */
function brightGilt(colour: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number];
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const t = Math.max(0, Math.min(1, (light - 0.1) / 0.75));
  const ramp: readonly string[] = ['#8a4f06', '#c27a0c', '#e39f17', '#f3bb2c', '#ffd65c', '#ffe89a', '#fff6d6'];
  const at = t * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(at));
  return mix(ramp[i]!, ramp[i + 1]!, at - i);
}

/** A four-pointed glint, `r` from its middle to each point. */
function glint(x: number, y: number, r: number): string {
  const w = r * 0.22;
  return `M${n(x)} ${n(y - r)}Q${n(x + w)} ${n(y - w)} ${n(x + r)} ${n(y)}Q${n(x + w)} ${n(y + w)} ${n(x)} ${n(y + r)}Q${n(x - w)} ${n(y + w)} ${n(x - r)} ${n(y)}Q${n(x - w)} ${n(y - w)} ${n(x)} ${n(y - r)}Z`;
}

/**
 * Hevalo sitting in a gold trophy cup, his forelegs hooked over its rim, on a wooden base with a blank gold plate; all of
 * it on his own grid, where his face is 512 across, then set on the sheet. `gold` gilds him as a statue on the cup.
 */
function cupTrophy(p: string, clip: (d: string) => string, gold: boolean): string {
  const art = drawHevalo(p);
  const paint = (svg: string): string => (gold ? svg.replace(/#[0-9a-fA-F]{6}\b/g, brightGilt) : svg);
  const ax = 255;
  // The rim's opening, seen a little from above, and the bowl under it.
  const [rimY, rimX, rimR] = [478, 232, 34];
  const bowlFoot = 650;
  const rimLeft = ax - rimX;
  const rimRight = ax + rimX;
  const opening = ellipsePath(ax, rimY, rimX, rimR);
  const bowl = `M${rimLeft} ${rimY}C${rimLeft} ${rimY + 112} ${ax - 110} ${bowlFoot} ${ax} ${bowlFoot}C${ax + 110} ${bowlFoot} ${rimRight} ${rimY + 112} ${rimRight} ${rimY}A${rimX} ${rimR} 0 0 1 ${rimLeft} ${rimY}Z`;
  let back = '';
  // The handles, each a loop from under the rim out and back to the bowl, drawn as a thick gold line with a lit edge.
  for (const side of [-1, 1]) {
    const x0 = ax + side * (rimX - 8);
    const loop = `M${x0} ${rimY + 22}C${x0 + side * 120} ${rimY - 10} ${x0 + side * 120} ${rimY + 120} ${x0 - side * 40} ${rimY + 128}`;
    back += `<path d="${loop}" fill="none" stroke="${CUP.deep}" stroke-width="30" stroke-linecap="round"/>`;
    back += `<path d="${loop}" fill="none" stroke="${CUP.face}" stroke-width="20" stroke-linecap="round"/>`;
    back += `<path d="${loop}" fill="none" stroke="${CUP.light}" stroke-width="6" stroke-linecap="round" transform="translate(${-side * 3} -4)"/>`;
  }
  // The inside of the cup, and the back of its rim.
  back += fill(opening, CUP.inside) + stroke(arc(ax, rimY, rimX, 180, 360).replace(/A(\S+) (\S+)/, `A${rimX} ${rimR}`), CUP.light, 8);
  // Hevalo in the cup: his neck going down into it, his head over it.
  const inCup = `<g clip-path="url(#${clip(opening)})">${paint(art.chest ?? art.body)}</g>`;
  const him = paint(art.head + art.eyes.happy + art.mouths.a + art.overlay);
  // The bowl, lit down its left and shaded down its right, its rim's lip catching the light.
  let front = fill(bowl, CUP.face);
  front += `<g clip-path="url(#${clip(bowl)})">${fill(ellipsePath(ax + 190, rimY + 120, 120, 200), CUP.shade)}${fill(ellipsePath(ax - 120, rimY + 70, 34, 120), CUP.light)}${fill(ellipsePath(ax - 128, rimY + 50, 12, 70), CUP.shine)}</g>`;
  front += stroke(arc(ax, rimY, rimX, 0, 180).replace(/A(\S+) (\S+)/, `A${rimX} ${rimR}`), CUP.light, 12);
  const along = (deg: number): string => `${n(ax + Math.cos((deg * Math.PI) / 180) * (rimX - 6))} ${n(rimY + 3 + Math.sin((deg * Math.PI) / 180) * (rimR - 2))}`;
  front += stroke(`M${along(118)}A${rimX - 6} ${rimR - 2} 0 0 1 ${along(162)}`, CUP.shine, 4);
  // His forelegs over the rim, each ending in a cloven hoof against the bowl.
  for (const [x, lean] of [[162, -6], [348, 6]] as const) {
    const leg = `M${x} ${rimY - 22}L${x + lean} ${rimY + 20}`;
    front += paint(`<path d="${leg}" fill="none" stroke="#99572b" stroke-width="54" stroke-linecap="round"/>`);
    front += paint(`<path d="${leg}" fill="none" stroke="#be7b41" stroke-width="44" stroke-linecap="round"/>`);
    front += paint(fill(ellipsePath(x + lean, rimY + 42, 25, 16), '#73503a'));
    front += paint(stroke(`M${x + lean} ${rimY + 31}V${rimY + 57}`, '#4e3324', 4));
  }
  // The stem with its knop, the foot, and the base with its plate.
  const base0 = bowlFoot;
  front += fill(`M${ax - 26} ${base0 - 6}h52l-10 26h-32Z`, CUP.shade);
  front += fill(ellipsePath(ax, base0 + 28, 30, 14), CUP.face) + fill(ellipsePath(ax - 10, base0 + 24, 10, 5), CUP.light);
  front += fill(`M${ax - 14} ${base0 + 36}h28l18 30h-64Z`, CUP.shade);
  front += fill(`M${ax - 96} ${base0 + 66}h192l10 18h-212Z`, CUP.face) + fill(`M${ax - 106} ${base0 + 84}h212v8h-212Z`, CUP.deep);
  const b = base0 + 92;
  front += fill(`M${ax - 190} ${b}h380l14 16h-408Z`, BASE.top);
  front += fill(`M${ax - 204} ${b + 16}h408v108h-408Z`, BASE.face);
  front += fill(`M${ax - 204} ${b + 108}h408v16h-408Z`, BASE.foot);
  front += fill(`M${ax - 110} ${b + 40}h220v52h-220Z`, BASE.rim) + fill(`M${ax - 102} ${b + 47}h204v38h-204Z`, BASE.plate);
  // Glints round him, as on anything newly polished.
  const glints = fill(glint(-30, 130, 34) + glint(560, 330, 26) + glint(505, 40, 18) + glint(-10, 560, 16), CUP.light);
  const height = b + 124 + 10;
  const k = TROPHY.height / height;
  return `<g transform="translate(${n(TROPHY.cx - ax * k)} ${n(TROPHY.top + 10 * k)}) scale(${n2(k)})">${back}${inCup}${him}${front}${glints}</g>`;
}

/** The cup's gold as a metal, for the laurel. */
const LEAF_GOLD: Metal = { hi: CUP.shine, light: CUP.light, mid: CUP.face, dark: CUP.shade, deep: CUP.deep };

/** A colour turned to polished gold by its lightness; `lo` and `span` pick which of a drawing's lights fill the ramp. */
function goldOf(colour: string, lo: number, span: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number];
  const t = Math.max(0, Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b - lo) / span));
  const ramp: readonly string[] = ['#8a4f06', '#c27a0c', '#e39f17', '#f3bb2c', '#ffd65c', '#ffe89a', '#fff6d6'];
  const at = t * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(at));
  return mix(ramp[i]!, ramp[i + 1]!, at - i);
}

/** A wooden plinth with a blank gold plate on its face, `top` its upper edge, seen a little from above. */
function plinth(cx: number, top: number, w: number, h: number): string {
  const lip = h * 0.16;
  const foot = h * 0.14;
  let out = fill(`M${n(cx - w / 2 + 3)} ${n(top)}h${n(w - 6)}l3 ${n(lip)}h${n(-w)}Z`, BASE.top);
  out += fill(rect(cx - w / 2, top + lip, w, h - lip), BASE.face) + fill(rect(cx - w / 2, top + h - foot, w, foot), BASE.foot);
  const [pw, ph] = [w * 0.56, (h - lip - foot) * 0.56];
  const py = top + lip + (h - lip - foot - ph) / 2;
  return out + fill(rect(cx - pw / 2, py, pw, ph), BASE.rim) + fill(rect(cx - pw / 2 + 1.2, py + 1.2, pw - 2.4, ph - 2.4), BASE.plate);
}

/** Where the trophies stand: their middle, the top of the figure, the line it stands on and the plinth's height. */
const STAND = { cx: 700, top: 88, foot: 214, plinth: 34 } as const;

/** The laurel round a trophy, and the glints of new polish about it. */
function award(cy: number): { laurel: string; glints: string } {
  const { cx } = STAND;
  return {
    laurel: laurel({ cx, cy, r: 64, from: 72, to: -36, leaves: 5, len: 18, width: 6.5, m: LEAF_GOLD, edged: false }),
    glints: fill(glint(cx - 50, 100, 7) + glint(cx + 46, 94, 4) + glint(cx + 92, 186, 4.5) + glint(cx - 92, 206, 3.5), CUP.light),
  };
}

/** Hevalo himself as the trophy: cast standing in polished gold on a round gold foot, on a wooden plinth, in a laurel. */
function statueTrophy(p: string): string {
  const art = drawHevalo(p);
  const { cx, top, foot } = STAND;
  // His figure runs from his antler tips at y 1 to his hooves at 1522, about his own middle at 255.
  const k = (foot - top) / 1521;
  const him = (art.body + art.head + art.eyes.open + art.mouths.rest + art.overlay).replace(/#[0-9a-fA-F]{6}\b/g, (c) => goldOf(c, 0.1, 0.9));
  const { laurel: wreath, glints } = award(164);
  let out = wreath + plinth(cx, foot + 9, 86, STAND.plinth);
  // The round gold foot he is cast on: its rim, its lit top and the light along its front.
  out += fill(ellipsePath(cx, foot + 5, 27, 5) + rect(cx - 27, foot, 54, 5), CUP.shade) + fill(ellipsePath(cx, foot, 27, 5), CUP.face);
  out += stroke(`M${n(cx - 22)} ${n(foot + 2.6)}Q${n(cx)} ${n(foot + 6)} ${n(cx + 8)} ${n(foot + 4.6)}`, CUP.light, 1.2);
  out += `<g transform="translate(${n(cx - 255 * k)} ${n(top - k)}) scale(${n2(k)})">${him}</g>`;
  return out + glints;
}

/** The golden apple as the trophy: held in a small gold cup on a stem, on a wooden plinth, in a laurel. */
function appleTrophy(clip: (d: string) => string): string {
  const { cx, top, foot } = STAND;
  // The apple is painted on a square 120 across: its leaf's tip at y 9, its body round (57, 64) with radius 38.
  const k = 0.95;
  const [ay, by] = [top + 2, top + 2 + (64 - 9) * k];
  const { laurel: wreath, glints } = award(156);
  let out = wreath + plinth(cx, foot + 9, 86, STAND.plinth);
  // The foot, the stem and its knop, under the cup.
  out += fill(`M${n(cx - 6)} ${n(by + 42)}h12l14 ${n(foot - by - 42)}h-40Z`, CUP.shade) + fill(ellipsePath(cx, foot, 20, 4), CUP.face);
  out += fill(`M${n(cx - 4)} ${n(by + 44)}l-9 ${n(foot - by - 46)}h4Z`, CUP.light);
  out += fill(ellipsePath(cx, by + 42, 9, 4.5), CUP.face) + fill(ellipsePath(cx - 3, by + 41, 3.5, 1.8), CUP.shine);
  // Its skin is dark red, so its lights are stretched further than the leaf's to land on the same gold.
  const [skin = '', leaf = '', shine = ''] = giftLoopParts('sev', 1).layers.map((l) => l.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''));
  const gild = (svg: string, lo: number, span: number): string => svg.replace(/#[0-9a-fA-F]{6}\b/g, (c) => (/^#ff(ffff|f7ec)$/i.test(c) ? c : goldOf(c, lo, span)));
  const apple = gild(skin, 0.02, 0.42) + gild(leaf, 0.05, 0.8) + shine;
  out += `<g transform="translate(${n(cx - 57 * k)} ${n(ay - 9 * k)}) scale(${n2(k)})">${apple}</g>`;
  // The cup round the apple's lower half, its front lip catching the light.
  const [cw, cyTop, cyFoot] = [26, by + 25, by + 41];
  const cup = `M${n(cx - cw)} ${n(cyTop)}C${n(cx - cw)} ${n(cyFoot - 6)} ${n(cx - 14)} ${n(cyFoot)} ${n(cx)} ${n(cyFoot)}C${n(cx + 14)} ${n(cyFoot)} ${n(cx + cw)} ${n(cyFoot - 6)} ${n(cx + cw)} ${n(cyTop)}Q${n(cx)} ${n(cyTop + 9)} ${n(cx - cw)} ${n(cyTop)}Z`;
  out += fill(cup, CUP.face) + `<g clip-path="url(#${clip(cup)})">${fill(ellipsePath(cx + 19, cyFoot - 3, 12, 18), CUP.shade)}${fill(ellipsePath(cx - 15, cyTop + 7, 3, 6), CUP.shine)}</g>`;
  out += stroke(`M${n(cx - cw)} ${n(cyTop)}Q${n(cx)} ${n(cyTop + 9)} ${n(cx + cw)} ${n(cyTop)}`, CUP.light, 2);
  return out + glints;
}

/** Where the shield stands: its middle, the top of its corners, its height to the point and half its width. */
const SHIELD = { cx: 700, top: 96, h: 124, w: 46 } as const;

/** A heater shield: a top arched a little, straight sides for half its height, then curves meeting in a point. */
function shieldPath(cx: number, top: number, w: number, h: number): string {
  const r = Math.min(7, w * 0.16);
  const side = top + h * 0.5;
  const [l, rt, bottom] = [cx - w, cx + w, top + h];
  return (
    `M${n(l + r)} ${n(top)}Q${n(cx)} ${n(top - 7)} ${n(rt - r)} ${n(top)}Q${n(rt)} ${n(top)} ${n(rt)} ${n(top + r)}V${n(side)}` +
    `C${n(rt)} ${n(top + h * 0.78)} ${n(cx + w * 0.45)} ${n(top + h * 0.93)} ${n(cx)} ${n(bottom)}` +
    `C${n(cx - w * 0.45)} ${n(top + h * 0.93)} ${n(l)} ${n(top + h * 0.78)} ${n(l)} ${n(side)}V${n(top + r)}Q${n(l)} ${n(top)} ${n(l + r)} ${n(top)}Z`
  );
}

/**
 * Hevalo's head on a polished gold shield, its point held in a gold clasp on a wooden plinth.
 * `enamel` lays a green field under him in his own colours; without it the field is gold and he is struck in relief.
 */
function shieldTrophy(p: string, clip: (d: string) => string, enamel: boolean): string {
  const art = drawHevalo(p);
  const { cx, top, h, w } = SHIELD;
  const rim = 6;
  const outer = shieldPath(cx, top, w, h);
  const field = shieldPath(cx, top + rim, w - rim, h - rim * 2.1);
  const plinthTop = top + h + 2;
  let out = plinth(cx, plinthTop, 86, 30);
  // The rim, lit along its upper left and shaded down its right.
  out += fill(outer, CUP.face);
  out += `<g clip-path="url(#${clip(outer)})">${fill(ellipsePath(cx - w * 0.75, top + h * 0.2, w * 0.7, h * 0.55), CUP.light)}${fill(ellipsePath(cx + w * 0.95, top + h * 0.85, w * 0.8, h * 0.5), CUP.shade)}</g>`;
  out += stroke(outer, CUP.deep, 0.8);
  // The field, a slanted sheen across its upper left, with a fine line engraved inside its edge.
  const [ground, lit, line] = enamel ? [RIBBON.face, '#33664d', CUP.face] : [CUP.shade, CUP.face, CUP.light];
  const sheen = `M${n(cx - w)} ${n(top + h * 0.62)}L${n(cx - w)} ${n(top + h * 0.38)}L${n(cx - w * 0.12)} ${n(top - 8)}L${n(cx + w * 0.28)} ${n(top - 8)}Z`;
  out += fill(field, ground) + `<g clip-path="url(#${clip(field)})">${fill(sheen, lit)}</g>`;
  out += stroke(field, CUP.deep, 0.9) + stroke(shieldPath(cx, top + rim + 4, w - rim - 4, h - (rim + 4) * 2.1), line, 0.7);
  // His head on the shield's heart, a little above its middle, with the shade he throws on the field.
  const k = 0.14;
  const headOf = (a: typeof art): string => a.head + a.eyes.open + a.mouths.rest + a.overlay;
  const head = headOf(art);
  const put = (svg: string, d = 0): string => `<g transform="translate(${n(cx - 255 * k + d)} ${n(top + h * 0.45 - 230 * k + d * 1.6)}) scale(${n2(k)})">${svg}</g>`;
  // The shade is its own copy of him, so its gradients keep ids apart from his.
  const shade = headOf(drawHevalo(`${p}s-`)).replace(/#[0-9a-fA-F]{6}\b/g, enamel ? RIBBON.shade : CUP.deep);
  out += `<g clip-path="url(#${clip(field)})">${put(shade, 1)}</g>`;
  out += put(enamel ? head : head.replace(/#[0-9a-fA-F]{6}\b/g, (c) => goldOf(c, 0.1, 0.9)));
  // The gold clasp that holds the shield's point on the plinth.
  const c0 = top + h - 9;
  out += fill(`M${n(cx - 8)} ${n(c0)}h16l3 ${n(plinthTop - c0)}h-22Z`, CUP.face) + fill(`M${n(cx + 2)} ${n(c0)}h6l3 ${n(plinthTop - c0)}h-7Z`, CUP.shade);
  out += fill(rect(cx - 10, c0 - 2, 20, 3), CUP.deep) + fill(rect(cx - 6, c0 + 2, 2, plinthTop - c0 - 3), CUP.light);
  out += fill(glint(cx + w + 12, top + 6, 6) + glint(cx - w - 10, top + h * 0.55, 4) + glint(cx + w + 6, top + h * 0.7, 3), CUP.light);
  return out;
}

/** Which emblem heads the sheet, while they are compared. */
type EmblemStyle = 'cameo' | 'graduate' | 'apple' | 'red' | 'cup' | 'gold' | 'statue' | 'golden-apple' | 'shield' | 'relief';
let emblemStyle: EmblemStyle = 'cup';
export function setEmblemStyle(style: EmblemStyle): void {
  emblemStyle = style;
}

function emblem(p: string, clip: (d: string) => string): string {
  if (emblemStyle === 'graduate') return graduate(p, clip);
  if (emblemStyle === 'apple') return appleRoundel(true);
  if (emblemStyle === 'red') return appleRoundel(false);
  if (emblemStyle === 'cup') return cupTrophy(p, clip, false);
  if (emblemStyle === 'gold') return cupTrophy(p, clip, true);
  if (emblemStyle === 'statue') return statueTrophy(p);
  if (emblemStyle === 'golden-apple') return appleTrophy(clip);
  if (emblemStyle === 'shield') return shieldTrophy(p, clip, true);
  if (emblemStyle === 'relief') return shieldTrophy(p, clip, false);
  return cameo(p, clip);
}

/** The QR code in a fine frame with its corners marked, on clear paper so it scans. */
function qrBlock(url: string | undefined): string {
  const { cx, cy, size } = CERTIFICATE_QR;
  const { green, text, paper } = CERTIFICATE_INK;
  const [x0, y0] = [cx - size / 2, cy - size / 2];
  let out = fill(rect(x0 - 10, y0 - 10, size + 20, size + 20), paper) + stroke(rect(x0 - 10, y0 - 10, size + 20, size + 20), green, 0.8);
  const tick = 12;
  const corners = [[x0 - 16, y0 - 16, 1, 1], [x0 + size + 16, y0 - 16, -1, 1], [x0 + size + 16, y0 + size + 16, -1, -1], [x0 - 16, y0 + size + 16, 1, -1]] as const;
  out += stroke(corners.map(([x, y, sx, sy]) => `M${n(x + sx * tick)} ${n(y)}H${n(x)}V${n(y + sy * tick)}`).join(''), green, 1.6);
  if (!url) return out;
  const grid = qrModules(url);
  const m = size / grid.length;
  let d = '';
  grid.forEach((row, r) => {
    for (let c = 0; c < row.length; ) {
      if (!row[c]) {
        c += 1;
        continue;
      }
      let run = 1;
      while (row[c + run]) run += 1;
      d += `M${n(x0 + c * m)} ${n(y0 + r * m)}h${n(run * m)}v${n(m)}h${n(-run * m)}Z`;
      c += run;
    }
  });
  return out + `<path d="${d}" fill="${text}" shape-rendering="crispEdges"/>`;
}

/** The fine rules the name and the signature stand on, each with a small diamond at its ends. */
function rules(): string {
  const { green } = CERTIFICATE_INK;
  const line = (x0: number, x1: number, y: number): string =>
    stroke(`M${n(x0)} ${n(y)}H${n(x1)}`, green, 1) + fill(diamond(x0 - 6, y, 4) + diamond(x1 + 6, y, 4), green);
  return line(370, 1030, 510) + line(220, 440, 812);
}

/** The signature in pen, standing on its line. */
function signature(): string {
  const k = SIGNED.height / SIGNATURE.height;
  const [x, y] = [SIGNED.cx - (SIGNATURE.width * k) / 2, SIGNED.foot - SIGNED.height];
  return (
    `<g transform="translate(${n(x)} ${n(y)}) scale(${n2(k)})"><path d="${SIGNATURE.d}" fill="none" stroke="${CERTIFICATE_INK.pen}" ` +
    `stroke-width="${SIGNATURE.stroke}" stroke-linecap="round" stroke-linejoin="round"/></g>`
  );
}

// ─────────────────────────────────────────────────────────── the seal

/** The ribbon's two tails hanging from under the seal, leaning apart, each cut in a swallowtail. */
function ribbon(cx: number, cy: number, r: number): string {
  let out = '';
  for (const lean of [-1, 1]) {
    const a = (lean * 20 * Math.PI) / 180;
    const along: Pt = [Math.sin(a), Math.cos(a)];
    const across: Pt = [along[1], -along[0]];
    const [w, len, notch] = [r * 0.6, r * 1.46, r * 0.22];
    const at = (s: number, t: number): Pt => [cx + along[0] * s + across[0] * t, cy + r * 0.1 + along[1] * s + across[1] * t];
    // How far the cut end reaches `t` across the tail: furthest at the edges, least in the middle.
    const end = (t: number): number => len - notch * (1 - Math.abs(t) / (w / 2));
    const poly = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
    const strip = (t0: number, t1: number, from = 0): string => {
      const pts: Pt[] = [at(from, t0), at(end(t0), t0)];
      if (t0 < 0 && t1 > 0) pts.push(at(end(0), 0));
      pts.push(at(end(t1), t1), at(from, t1));
      return poly(pts);
    };
    out += fill(strip(-w / 2, w / 2), RIBBON.face);
    const [e0, e1] = [w * 0.34, w * 0.4];
    out += fill(strip(-e1, -e0) + strip(e0, e1), RIBBON.edge);
    // Where the tail turns under the seal, a band of its own shade.
    out += fill(poly([at(r * 0.5, -w / 2), at(r * 0.86, -w / 2), at(r * 0.86, w / 2), at(r * 0.5, w / 2)]), RIBBON.shade);
  }
  return out;
}

/**
 * The seal itself at (`cx`, `cy`), `r` across its pour: a poured disc, its edge swelling unevenly where the wax was
 * pressed out, lit along its upper left and shaded below with a gloss on its lip; pressed into it, a beaded rim, the
 * sun's 21 rays, and the field with an apple for each full round, raised as the road's seals are.
 */
function sealBody(cx: number, cy: number, r: number, tier: CertificateTier, defs: (d: string) => string): string {
  const wax: PathWaxColours = PATH_WAX[tier === 3 ? 'gold' : 'red'].light;
  const rand = seeded(`certificate-seal|${tier}`);
  const ph = Array.from({ length: 4 }, () => rand() * Math.PI * 2);
  const edge = (dx = 0, dy = 0, grow = 1): string =>
    smoothPath(
      Array.from({ length: 72 }, (_, i): Pt => {
        const a = (i / 72) * Math.PI * 2;
        const k = 1 + 0.016 * Math.sin(3 * a + ph[0]!) + 0.014 * Math.sin(5 * a + ph[1]!) + 0.009 * Math.sin(9 * a + ph[2]!) + 0.03 * Math.max(0, Math.sin(a + ph[3]!)) ** 8;
        return [cx + dx + Math.cos(a) * r * k * grow, cy + dy + Math.sin(a) * r * k * grow];
      }),
      true,
    );
  const circle = (x: number, y: number, radius: number): string => ellipsePath(x, y, radius, radius);
  // A raised form: lit by a copy moved down and right showing above it, shaded by one moved up and left showing below.
  const raised = (d: string, at: (dx: number, dy: number) => string, k: number, light: string, shade: string): string =>
    `<g clip-path="url(#${defs(d)})"><path d="${d}${at(k, k * 1.15)}" fill="${light}" fill-rule="evenodd"/><path d="${d}${at(-k, -k * 1.15)}" fill="${shade}" fill-rule="evenodd"/></g>`;
  let out = '';
  out += `<path d="${edge(3, 6)}" fill="#17242b" fill-opacity="0.18"/>`;
  out += fill(edge(1.5, 3.5), wax.shade);
  const outline = edge();
  out += fill(outline, wax.face) + raised(outline, edge, 3.2, wax.light, wax.shade);
  const arc = (radius: number, from: number, to: number): string => {
    const [a0, a1] = [(from * Math.PI) / 180, (to * Math.PI) / 180];
    return `M${n(cx + Math.cos(a0) * radius)} ${n(cy + Math.sin(a0) * radius)}A${n(radius)} ${n(radius)} 0 0 1 ${n(cx + Math.cos(a1) * radius)} ${n(cy + Math.sin(a1) * radius)}`;
  };
  out += stroke(arc(r * 0.91, 228, 282), wax.gloss, 2.2) + stroke(arc(r * 0.86, 186, 222), wax.gloss, 1.6);
  // The press: a round hollow, its wall shaded where the lip overhangs it and lit across.
  const [wall, rim, rays0, rays1, field] = [r * 0.8, r * 0.72, r * 0.66, r * 0.52, r * 0.48];
  const hollow = circle(cx, cy, wall);
  out += fill(hollow, wax.wallLight) + `<g clip-path="url(#${defs(hollow)})">${fill(circle(cx - 1.6, cy - 1.8, wall), wax.wallShade)}</g>`;
  const floor = circle(cx, cy, wall - 2.6);
  out += fill(floor, wax.field);
  // The beaded rim and the fine ring inside it.
  const beads = Array.from({ length: 44 }, (_, i) => {
    const a = (i / 44) * Math.PI * 2;
    return circle(cx + Math.cos(a) * rim, cy + Math.sin(a) * rim, r * 0.022);
  }).join('');
  const atBeads = (dx: number, dy: number): string =>
    Array.from({ length: 44 }, (_, i) => {
      const a = (i / 44) * Math.PI * 2;
      return circle(cx + dx + Math.cos(a) * rim, cy + dy + Math.sin(a) * rim, r * 0.022);
    }).join('');
  out += fill(atBeads(0.8, 0.9), wax.wallShade) + fill(atBeads(-0.6, -0.7), wax.wallLight) + fill(beads, mix(wax.face, wax.light, 0.3));
  out += stroke(circle(cx, cy, rays0 + 3), wax.wallShade, 0.9) + stroke(circle(cx + 0.5, cy + 0.6, rays0 + 3), wax.wallLight, 0.6);
  // The sun's 21 rays, raised wedges round the field.
  const rays = (dx: number, dy: number): string =>
    Array.from({ length: 21 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 21) * Math.PI * 2;
      const spread = (Math.PI / 21) * 0.62;
      const p = (rad: number, aa: number): string => `${n(cx + dx + Math.cos(aa) * rad)} ${n(cy + dy + Math.sin(aa) * rad)}`;
      return `M${p(rays1, a - spread)}L${p(rays0, a)}L${p(rays1, a + spread)}Z`;
    }).join('');
  out += fill(rays(0.9, 1), wax.wallShade) + fill(rays(-0.7, -0.8), wax.wallLight) + fill(rays(0, 0), mix(wax.face, wax.light, 0.25));
  // The field, sunk a little more, ringed by a fine line, and the apples raised in it.
  const sunk = circle(cx, cy, field);
  out += fill(sunk, wax.field) + `<g clip-path="url(#${defs(sunk)})">${fill(`${sunk}${circle(cx + 2, cy + 2.3, field)}`, mix(wax.field, wax.wallShade, 0.45)).replace('<path', '<path fill-rule="evenodd"')}</g>`;
  // The road's apple layout fills a field ringed at 0.615 of its seal; here it fills this field.
  const scale = field / 0.615;
  const apples = sealApples(tier).map((a) => ({ x: cx + a.x * scale, y: cy + a.y * scale, reach: a.r * scale }));
  const apple = (dx: number, dy: number): string => apples.map((a) => applePath(a.x + dx, a.y + dy, a.reach)).join('');
  out += `<path d="${apple(1.1, 1.3)}" fill="${wax.wallShade}"/><path d="${apple(-0.9, -1.05)}" fill="${wax.wallLight}"/>`;
  // Gold apples catch more of the light, so the gilded seal reads as the prize it is.
  out += fill(apple(0, 0), mix(wax.face, wax.light, tier === 3 ? 0.6 : 0.3));
  return out;
}

// ─────────────────────────────────────────────────────────── drawings

export interface CertificateArtOptions {
  /** The certificate's number: its lace is worked out from it. */
  code: string;
  tier: CertificateTier;
  /** The address its QR code opens; without one the frame stays empty, as in the moment before it is issued. */
  checkUrl?: string;
  /** Leave the seal and its ribbon off, for the moment they are pressed on. */
  seal?: boolean;
  /** Display width; the height follows the sheet. */
  width?: number;
  /** The accessible label; without one the sheet is decorative and hidden. */
  title?: string;
  idPrefix?: string;
}

/** The whole sheet without its words, on `CERTIFICATE_SHEET`'s units. */
export function certificateSvg(opts: CertificateArtOptions): string {
  const { width: W, height: H } = CERTIFICATE_SHEET;
  const width = opts.width ?? W;
  if (!(width > 0) || !Number.isFinite(width)) throw new RangeError(`art: width must be a positive number, got ${String(opts.width)}`);
  const prefix = prefixFor(opts.idPrefix, 'certificate', opts.code, opts.tier, opts.seal !== false, opts.checkUrl);
  let defs = '';
  let count = 0;
  const clip = (d: string): string => {
    count += 1;
    const id = `${prefix}c${count}`;
    defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    return id;
  };
  let body = fill(rect(0, 0, W, H), CERTIFICATE_INK.paper);
  body += underprint(opts.code) + band(clip) + emblem(`${prefix}h-`, clip) + rules() + signature() + qrBlock(opts.checkUrl);
  if (opts.seal !== false) {
    const { cx, cy, r } = CERTIFICATE_SEAL;
    body += ribbon(cx, cy, r) + sealBody(cx, cy, r, opts.tier, clip);
  }
  const label = opts.title ? `<title id="${prefix}t">${escapeXml(opts.title)}</title>` : '';
  const a11y = opts.title ? `role="img" aria-labelledby="${prefix}t"` : 'aria-hidden="true" focusable="false"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(width)}" height="${n2((width * H) / W)}" viewBox="0 0 ${W} ${H}" ${a11y}>` +
    `${label}${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
  );
}

/** The seal and its ribbon alone, on a square of its own, for the moment it is pressed onto the sheet. */
export function certificateSealSvg(opts: { tier: CertificateTier; size?: number; idPrefix?: string }): string {
  const size = opts.size ?? 200;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(opts.size)}`);
  const prefix = prefixFor(opts.idPrefix, 'certificate-seal', opts.tier);
  const B = 240;
  let defs = '';
  let count = 0;
  const clip = (d: string): string => {
    count += 1;
    const id = `${prefix}c${count}`;
    defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    return id;
  };
  const [cx, cy, r] = [B / 2, B * 0.42, CERTIFICATE_SEAL.r];
  const body = ribbon(cx, cy, r) + sealBody(cx, cy, r, opts.tier, clip);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${B} ${B}" aria-hidden="true" focusable="false">` +
    `${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
  );
}

/** Where the lone seal's middle sits on its square, as a share of the square, so the apps can land it on the sheet's. */
export const CERTIFICATE_SEAL_ALONE = { box: 240, cx: 0.5, cy: 0.42 } as const;
