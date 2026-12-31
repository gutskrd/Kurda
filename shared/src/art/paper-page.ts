/**
 * A page of paper at any size: the whole screen on Home, a tile on a profile, the sheet a post is written on. The paper
 * is the writer's (letter-paper.ts), its rules run where the words' lines run, and what is printed on it keeps to the
 * head and the foot, clear of the words. Drawn from rectangles and paths alone, as the letter sheet is.
 */
import { EDGE_DEEP, PAPER_EDGE, PAPER_MARGIN_X, PAPER_PRINT, PAPER_W, isDarkTone, luminance, paperColors, printBelow } from '../letter-paper.js';
import type { LetterPaper, PaperTone } from '../letter-paper.js';
import { WANDER, paperEdge } from './paper-edge.js';
import { paperSpecks, specksSvg } from './paper-specks.js';
import { mix, n, n3, seeded } from './svg.js';

export interface PaperPageOptions {
  paper: LetterPaper;
  /** The page in points. */
  width: number;
  height: number;
  /** The distance between the words' lines and the baseline of the first, in points; `above` rules the page over it too, where no title stands. */
  lines?: { step: number; from: number; above?: boolean };
  /** What lies over the page's head and foot, in points: the print keeps clear of it. */
  top?: number;
  bed?: number;
  /** The strip on the reading end's side where buttons stand. */
  rail?: number;
  /** How much further the page goes on past each side, for one that is seen wider while it grows. */
  beside?: number;
  /** The size of the corner turned up at the page's foot, in points. */
  fold?: number;
  /** The page is read from the right, so what is printed on it is turned round. */
  mirrored?: boolean;
  /** A typewriter's coarse paper: how far in from its sides the page is free of words, in page units. */
  flecked?: number;
}

/** A phone's page, on which print is drawn a little larger than on a sheet, and larger still on a tile. */
const PHONE = 390;
const PHONE_PRINT = 1.36;
const TILE_PRINT = 2;
/** A sheet no wider than this, in points, is a sample to choose a paper by. */
const SAMPLE = 60;
const printScale = (width: number): number => Math.min(TILE_PRINT, Math.max(1, PHONE_PRINT * (PHONE / width) ** 0.4));
/** On a sample a sheet's edge is what is being chosen, so it is drawn larger still. */
const edgeScale = (width: number): number => (width <= SAMPLE ? 3 : printScale(width));

/** How far in from the page's head and foot a sheet's edge lies, in page units. */
function edgeRoom(paper: Pick<LetterPaper, 'edge'>, width: number): { head: number; foot: number } {
  const scale = edgeScale(width);
  return paper.edge ? { head: PAPER_EDGE[paper.edge].head * scale, foot: PAPER_EDGE[paper.edge].foot * scale } : { head: 0, foot: 0 };
}

/**
 * How far in from a page's head and foot what is painted on its paper begins and ends, in points: a little past the sheet,
 * so a torn edge laid over it (`paperPageEdgeSvg`) never wanders off it.
 */
export function paperSheetRoom(paper: Pick<LetterPaper, 'edge'>, width: number): { head: number; foot: number } {
  const cut = edgeRoom(paper, width);
  const past = paper.edge ? (WANDER + 3) * edgeScale(width) : 0;
  return { head: ((cut.head - past) * width) / PAPER_W, foot: ((cut.foot - past) * width) / PAPER_W };
}

/** The room a paper's edge and print take at the head and the foot of a page this wide, in points. */
export function paperPrintRoom(paper: Pick<LetterPaper, 'style' | 'edge'>, width: number): { head: number; foot: number } {
  const print = PAPER_PRINT[paper.style] ?? { head: 0, foot: 0 };
  const cut = edgeRoom(paper, width);
  const deep = paper.edge ? EDGE_DEEP[paper.edge] : { head: 0, foot: 0 };
  const [scale, edge] = [printScale(width), edgeScale(width)];
  const head = cut.head + Math.max(print.head * scale + printBelow(paper) * edge, deep.head * edge);
  const foot = cut.foot + Math.max(print.foot * scale, deep.foot * edge);
  return { head: (head * width) / PAPER_W, foot: (foot * width) / PAPER_W };
}

const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
const stroke = (d: string, colour: string, width: number, round = false): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${n(width)}"${round ? ' stroke-linecap="round" stroke-linejoin="round"' : ''}/>`;
const at = (x: number, y: number, s: number, turn: number, inner: string): string => `<g transform="translate(${n(x)} ${n(y)})${turn ? ` rotate(${n(turn)})` : ''} scale(${n3(s)})">${inner}</g>`;

/** The colours a paper is printed in. */
interface PrintInks {
  red: string;
  deep: string;
  green: string;
  leaf: string;
  light: string;
  /** Three washes of the sheet itself, faintest first. */
  wash: readonly [string, string, string];
}

function printInks(tone: PaperTone, sheet: string): PrintInks {
  const dark = isDarkTone(tone);
  const toward = dark ? (luminance(sheet) < 0.03 ? '#9db4d8' : '#ffffff') : '#2c4a5a';
  const wash = [0.08, 0.14, 0.21].map((share) => mix(sheet, toward, dark ? share * 0.8 : share)) as [string, string, string];
  if (tone === 'pomegranate' || tone === 'clay') return { red: '#f0d9ae', deep: mix(sheet, '#000000', 0.32), green: '#dcae6c', leaf: '#e6c48e', light: '#f6e7c6', wash };
  if (dark) return { red: '#d8604f', deep: mix(sheet, '#000000', 0.34), green: '#7fb08c', leaf: '#a3c79a', light: '#efdcb2', wash };
  return { red: '#b93a33', deep: '#8a2b27', green: '#3f6f4c', leaf: '#5f8f58', light: '#f6e6c4', wash };
}

/** A stepped diamond, as woven. */
function diamond(x: number, y: number, r: number): string {
  const s = r / 3;
  let d = `M${n(x - s / 2)} ${n(y - r)}`;
  for (const [dx, dy] of [[s, 0], [0, s], [s, 0], [0, s], [s, 0], [0, 2 * s], [-s, 0], [0, s], [-s, 0], [0, s], [-s, 0], [0, -s], [-s, 0], [0, -s], [-s, 0], [0, -2 * s], [s, 0], [0, -s], [s, 0]] as const) d += dx ? `h${n(dx)}` : `v${n(dy)}`;
  return `${d}Z`;
}

/** The end of a kilim laid across the head: a stripe, teeth, a row of diamonds, teeth and a stripe. */
function kilim(inks: PrintInks, tone: PaperTone, w: number): string {
  const dark = isDarkTone(tone);
  const field = dark ? inks.deep : '#8a2b27';
  const second = dark ? inks.green : '#2f6b5f';
  const light = inks.light;
  const count = Math.max(4, Math.round(w / 92));
  const each = w / count;
  let teeth = '';
  for (const [y, way] of [[24, 1], [104, -1]] as const) {
    teeth += `M0 ${y}`;
    const half = each / 8;
    for (let i = 0; i < count * 4; i += 1) teeth += `l${n(half)} ${11 * way}l${n(half)} ${-11 * way}`;
    teeth += 'Z';
  }
  const row = (r: number, which: (i: number) => boolean): string => Array.from({ length: count }, (_, i) => i).filter(which).map((i) => diamond(each * (i + 0.5), 64, r)).join('');
  return [
    path(`M0 0H${n(w)}V8H0Z`, second),
    path(`M0 14H${n(w)}V114H0Z`, field),
    path(teeth, light),
    path(row(27, (i) => i % 2 === 0), light),
    path(row(27, (i) => i % 2 === 1), dark ? inks.red : '#d58a3c'),
    path(row(15, () => true), dark ? field : second),
    path(row(6, () => true), light),
    path(`M0 120H${n(w)}V128H0Z`, second),
  ].join('');
}

/** Ridges in washes of the paper itself, faint enough to write over; `y` grows down from the highest peak. */
function ridges(inks: PrintInks, w: number): string {
  const over = (d: string): string => `${d}V212H0Z`;
  const s = w / 1000;
  const x = (v: number): string => n(v * s);
  return [
    path(over(`M0 96L${x(90)} 40 ${x(150)} 74 ${x(262)} 0 ${x(352)} 62 ${x(430)} 34 ${x(560)} 108 ${x(668)} 46 ${x(740)} 82 ${x(838)} 22 ${x(930)} 78 ${n(w)} 52`), inks.wash[0]),
    path(over(`M0 150C${x(90)} 104 ${x(170)} 98 ${x(290)} 136S${x(520)} 168 ${x(640)} 120 ${x(860)} 92 ${n(w)} 138`), inks.wash[1]),
    path(over(`M0 188C${x(160)} 160 ${x(330)} 196 ${x(520)} 180S${x(840)} 156 ${n(w)} 186`), inks.wash[2]),
  ].join('');
}

const leaf = (x: number, y: number, s: number, turn: number, fill: string): string => at(x, y, s, turn, path('M0 0C5-17 20-29 52-30 48-7 31 7 0 0Z', fill));
const fruit = (x: number, y: number, s: number, turn: number, inks: PrintInks): string =>
  at(x, y, s, turn, path('M-7 32l-6 17 9-5 4 8 4-8 9 5-6-17Z', inks.deep) + path('M-36 0a36 36 0 1 0 72 0a36 36 0 1 0-72 0Z', inks.red) + path('M-36 0a36 36 0 0 0 56 30C-3 31-23 15-24-27A36 36 0 0 0-36 0Z', mix(inks.red, inks.deep, 0.45)));

/** A pomegranate bough reaching in from the head's far corner. */
function bough(inks: PrintInks, wood: string): string {
  const leaves = [[-46, 14, 1, 142], [-92, 34, 1.05, 206], [-128, 52, 1.1, 132], [-168, 74, 1, 196], [-196, 96, 1, 118], [-70, 26, 0.9, 60], [-150, 66, 0.9, 74], [-206, 108, 0.86, 172], [-24, 2, 0.9, 96]] as const;
  return [
    stroke('M20 -10C-40 12-90 22-206 108', wood, 7, true),
    stroke('M-112 44C-104 72-106 84-112 98', wood, 4.5, true),
    ...leaves.map(([x, y, s, turn], i) => leaf(x, y, s, turn, i % 2 ? inks.leaf : inks.green)),
    fruit(-114, 130, 1, 4, inks),
    fruit(-40, 78, 0.72, -8, inks),
    stroke('M-42 14C-38 34-38 42-40 54', wood, 4, true),
  ].join('');
}

/** One tulip on its stem, standing on 0. */
const tulip = (x: number, y: number, s: number, lean: number, petal: string, shade: string, green: string): string =>
  at(x, y, s, lean, [
    stroke('M0 0C4-36 2-70 0-104', green, 6, true),
    path('M1-8C22-26 34-52 30-84 10-66 0-40 1-8Z', green),
    path('M0-6C-16-20-26-40-24-64-8-50-1-30 0-6Z', green),
    path('M0-92C-24-92-32-116-27-148L-12-132 0-154 12-132 27-148C32-116 24-92 0-92Z', petal),
    path('M0-92C-11-104-12-126 0-154 12-126 11-104 0-92Z', shade),
  ].join(''));

/** Tulips along the foot, thinning out before `edge`, where buttons stand. */
function tulips(inks: PrintInks, w: number, edge: number): string {
  const r = seeded('paper-tulips');
  const out: string[] = [];
  const reds = [inks.red, mix(inks.red, inks.light, 0.42)] as const;
  for (let x = 26, i = 0; x < edge - 20; x += 46 + r() * 34, i += 1) {
    const size = 0.72 + r() * 0.5;
    const petal = reds[i % 3 === 1 ? 1 : 0];
    out.push(tulip(x, 196, size, -8 + r() * 16, petal, mix(petal, inks.deep, 0.3), i % 2 ? inks.green : inks.leaf));
  }
  return out.join('');
}

/** Every `step` from `start` in both directions within `from`…`to`. */
function every(start: number, step: number, from: number, to: number): number[] {
  const out: number[] = [];
  for (let v = start - Math.floor((start - from) / step) * step; v <= to; v += step) out.push(v);
  return out;
}

export interface PrintPlace {
  /** Where the head's print begins and the foot's print stands, in page units. */
  head: number;
  foot: number;
  /** Nothing in colour is printed past here along the foot, where buttons stand. */
  edge?: number;
  scale?: number;
}

/** What is printed on a paper, on a page `PAPER_W` across; nothing on a ruled or plain one. */
export function paperPrint({ style, tone }: Pick<LetterPaper, 'style' | 'tone'>, { head, foot, edge = PAPER_W, scale = 1 }: PrintPlace): string {
  const print = PAPER_PRINT[style];
  if (!print) return '';
  const inks = printInks(tone, paperColors({ style, tone, ink: 'charcoal' }).sheet);
  const w = PAPER_W / scale;
  const put = (x: number, y: number, inner: string): string => `<g transform="translate(${n(x)} ${n(y)}) scale(${n3(scale)})">${inner}</g>`;
  if (style === 'kilim') return put(0, head, kilim(inks, tone, w));
  if (style === 'pomegranate') return put(PAPER_W, head, bough(inks, isDarkTone(tone) ? '#c79a68' : '#7b5236'));
  if (style === 'tulips') return put(0, foot - 196 * scale, tulips(inks, w, edge / scale));
  return put(0, foot - 210 * scale, ridges(inks, w));
}

/** The ends of a page's sheet alone, to lay over whatever is painted on its paper; null for a sheet without an edge. */
export function paperPageEdgeSvg({ paper, width, height, top = 0, bed = 0, beside = 0, mirrored = false }: PaperPageOptions): string | null {
  if (!paper.edge || !(width > 0) || !(height > 0)) return null;
  const unit = PAPER_W / width;
  return pageDocument(edgeOf(paper, width, height, top, bed, beside), width, height, beside, mirrored, unit);
}

function edgeOf(paper: LetterPaper, width: number, height: number, top: number, bed: number, beside: number): string {
  const unit = PAPER_W / width;
  const cut = edgeRoom(paper, width);
  const h = height * unit;
  return paperEdge(paper, { head: top * unit + cut.head, foot: h - bed * unit - cut.foot, height: h, left: -beside * unit, right: PAPER_W + beside * unit, scale: edgeScale(width) });
}

function pageDocument(inner: string, width: number, height: number, beside: number, mirrored: boolean, unit: number, over = ''): string {
  const turned = mirrored ? `<g transform="translate(${PAPER_W} 0) scale(-1 1)">${inner}</g>` : inner;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width + 2 * beside)}" height="${n(height)}" viewBox="${n(-beside * unit)} 0 ${n(PAPER_W + 2 * beside * unit)} ${n(height * unit)}">${turned}${over}</svg>`;
}

/** Whether a page is its paper's colour and nothing more, so that it need not be drawn over a ground of that colour. */
export const isPlainSheet = ({ paper, fold = 0, flecked }: Pick<PaperPageOptions, 'paper' | 'fold' | 'flecked'>, edged = true): boolean =>
  paper.style === 'plain' && flecked === undefined && (paper.edge ? !edged : fold <= 0);

/** A page of paper, without its words, as an SVG document; `edged` false leaves its ends for `paperPageEdgeSvg`. */
export function paperPageSvg({ paper, width, height, lines, top = 0, bed = 0, rail = 0, beside = 0, fold = 0, mirrored = false, flecked }: PaperPageOptions, edged = true): string {
  if (!(width > 0) || !(height > 0)) throw new RangeError(`a page needs a size, got ${width} by ${height}`);
  const colors = paperColors(paper);
  const unit = PAPER_W / width;
  const h = height * unit;
  const [out, all] = [beside * unit, PAPER_W + 2 * beside * unit];
  const [left, right] = [-out, PAPER_W + out];
  const scale = printScale(width);
  // Lines keep a hair's width on a tile rather than thinning out of sight, and on a sample they are what is being chosen.
  const cut = edgeRoom(paper, width);
  const print = { head: top * unit + cut.head + printBelow(paper) * edgeScale(width), foot: h - bed * unit - cut.foot };
  const hair = Math.min(2.4, Math.max(1, (PHONE / width) ** 0.85));
  const sample = width <= SAMPLE;
  const fine = sample ? 11 : hair;
  const step = (lines?.step ?? PLAIN_STEP) * unit;
  const from = (lines?.from ?? top + PLAIN_STEP * 1.5) * unit;
  const row = (y: number): string => `M${n(left)} ${n(y)}h${n(all)}`;
  const dark = isDarkTone(paper.tone);
  const parts = [`<rect x="${n(left)}" y="0" width="${n(all)}" height="${n(h)}" fill="${colors.sheet}"/>`];
  const lined = paper.style === 'lined' || paper.style === 'margin';
  if (lined) parts.push(stroke(every(from, step, lines && lines.above === false ? from - 1 : top * unit + step * 0.6, h).map(row).join(''), colors.rule, 2 * fine));
  if (paper.style === 'margin') parts.push(stroke(`M${n(PAPER_MARGIN_X * 0.36 * Math.min(1.7, scale))} 0V${n(h)}`, colors.margin, 2.5 * fine));
  if (paper.style === 'grid') {
    const columns = every(PAPER_W / 2, step / 2, left, right).map((x) => `M${n(x)} 0V${n(h)}`);
    parts.push(stroke([...every(from, step / 2, 0, h).map(row), ...columns].join(''), colors.grid, 1.5 * fine));
  }
  if (paper.style === 'dotted') {
    // Each column of dots is one dashed line with round ends.
    const cell = step / 2;
    const start = from - Math.floor(from / cell) * cell;
    const columns = every(PAPER_W / 2, cell, left + cell / 3, right - cell / 3).map((x) => `M${n(x)} ${n3(start)}V${n(h)}`);
    parts.push(`<path d="${columns.join('')}" fill="none" stroke="${colors.dot}" stroke-width="${n(5.4 * fine)}" stroke-linecap="round" stroke-dasharray="0.1 ${n3(cell - 0.1)}"/>`);
  }
  if (out > 0 && PAPER_PRINT[paper.style] && paper.style !== 'pomegranate') {
    // Seen wider, a print that runs from edge to edge goes on past both.
    for (const way of [-1, 1]) parts.push(`<g transform="translate(${way * PAPER_W} 0)">${paperPrint(paper, { ...print, scale })}</g>`);
  }
  parts.push(paperPrint(paper, { ...print, edge: PAPER_W - rail * unit, scale }));
  if (paper.style === 'mountains' && print.foot < h) parts.push(path(`M${n(left)} ${n(print.foot - 1)}h${n(all)}V${n(h)}H${n(left)}Z`, printInks(paper.tone, colors.sheet).wash[2]));
  if (paper.edge) {
    if (edged) parts.push(edgeOf(paper, width, height, top, bed, beside));
  } else if (fold > 0) {
    const f = fold * unit;
    const [x, y] = [PAPER_W - f, h - f];
    parts.push(
      path(`M${n(x)} ${n(h)}L${PAPER_W} ${n(y)}V${n(h)}Z`, mix(colors.sheet, '#000000', dark ? 0.42 : 0.24)),
      path(`M${n(x)} ${n(h)}L${PAPER_W} ${n(y)}H${n(x + f * 0.16)}Q${n(x)} ${n(y)} ${n(x)} ${n(y + f * 0.16)}Z`, mix(colors.sheet, dark ? '#ffffff' : '#000000', dark ? 0.2 : 0.09)),
    );
  }
  if (flecked === undefined) return pageDocument(parts.join(''), width, height, beside, mirrored, unit);
  // The grain is the sheet's own, whichever way the page is read, and spread over all of it where it goes on past its sides.
  const grain = specksSvg(paperSpecks(colors, (h * PAPER_W) / all, flecked));
  return pageDocument(parts.join(''), width, height, beside, mirrored, unit, out > 0 ? `<g transform="translate(${n(-out)} 0) scale(${n3(all / PAPER_W)})">${grain}</g>` : grain);
}

/** How far apart a page without words is ruled, in points. */
const PLAIN_STEP = 30;
