/**
 * How a sheet of paper ends at its head and foot: torn, torn out of a spiral pad, perforated like a stamp, or straight and
 * taped down. The ground the sheet lies on is drawn over its two ends, so nothing has to be clipped and whatever is
 * painted on the paper (letter-paper.ts `PAPER_FEEL`) ends with it.
 */
import { PAPER_W, isDarkTone, paperColors } from '../letter-paper.js';
import type { LetterPaper, PaperEdge } from '../letter-paper.js';
import { mix, n, seeded } from './svg.js';

export interface PaperEdgePlace {
  /** Where the sheet begins and ends, in page units; without a foot it goes on past what is drawn. */
  head: number;
  foot?: number;
  /** The page's own ends, and its sides where it is seen wider. */
  height: number;
  left?: number;
  right?: number;
  scale?: number;
}

const path = (d: string, fill: string, opacity = 1): string => `<path d="${d}" fill="${fill}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ''}/>`;

/** How much darker than a pale sheet its ground is: enough for small teeth and holes to be seen. */
const GROUND = 0.26;
/** How far a tear wanders, and how wide its white fibres show, in page units. */
export const WANDER = 11;
const RIM = 9;

/** A slow wander with quicker ones on it, between about -1 and 1, the same for the same seed. */
function wander(seed: string): (at: number) => number {
  const r = seeded(seed);
  const waves = [0.0085, 0.021, 0.055, 0.12].map((quick, i) => ({ quick: quick * (0.8 + r() * 0.4), start: r() * 6.3, tall: [0.5, 0.26, 0.16, 0.1][i]! }));
  return (at) => waves.reduce((sum, { quick, start, tall }) => sum + Math.sin(at * quick + start) * tall, 0);
}

/** A torn line from side to side: a point every few units along a wandering line, each a hair off it. */
function tear(seed: string, y: number, left: number, right: number, scale: number): [number, number][] {
  const r = seeded(seed);
  const line = wander(seed);
  const out: [number, number][] = [];
  for (let x = left; ; x += (7 + r() * 9) * scale) {
    const at = Math.min(x, right);
    out.push([at, y + (line(at / scale) * WANDER + (r() - 0.5) * 3.4) * scale]);
    if (at === right) return out;
  }
}
const along = (points: readonly (readonly [number, number])[]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');

/** Everything drawn at one end; `way` is 1 at the head, -1 at the foot, and `end` the page's own end there. */
interface End {
  y: number;
  way: 1 | -1;
  end: number;
  left: number;
  right: number;
  scale: number;
  ground: string;
  white: string;
  shadow: number;
}

const cover = ({ end, left, right }: End, line: string): string => `${line}L${n(right)} ${n(end)}H${n(left)}Z`;
/** The sheet's shadow on its ground, a soft band just outside its end. */
const shade = ({ y, way, left, right, scale, shadow }: End, off = 0): string =>
  [5, 2.4].map((wide) => `<path d="M${n(left)} ${n(y - way * (off + wide / 2) * scale)}H${n(right)}" fill="none" stroke="#000000" stroke-opacity="${shadow}" stroke-width="${n(wide * scale)}"/>`).join('');

function torn(e: End): string {
  const { y, way, left, right, scale } = e;
  const line = tear(`paper-torn-${way}`, y, left, right, scale);
  const wide = wander(`paper-rim-${way}`);
  const r = seeded(`paper-rim-${way}`);
  // The paper parts in two layers, so its white inside shows as a band of uneven width along the tear.
  const inner = line.map(([x, at]) => [x, at + way * scale * (RIM * (1 + wide(x / scale + 300) * 0.75) + (r() - 0.5) * 2.4)] as const);
  const rim = `${along(line)}${along([...inner].reverse()).replace('M', 'L')}Z`;
  const under = line.map(([x, at]) => [x, at - way * 3 * scale] as const);
  return (
    path(cover(e, along(line)), e.ground) +
    `<path d="${along(under)}" fill="none" stroke="#000000" stroke-opacity="${e.shadow * 1.5}" stroke-width="${n(6 * scale)}" stroke-linejoin="round"/>` +
    path(rim, e.white)
  );
}

function straight(e: End): string {
  return path(cover(e, `M${n(e.left)} ${n(e.y)}H${n(e.right)}`), e.ground) + shade(e);
}

/** A row of holes from a spiral pad, each torn through to the end. */
function holes(e: End): string {
  const { y, way, left, right, scale } = e;
  const step = 52 * scale;
  const count = Math.max(1, Math.round((right - left) / step));
  const each = (right - left) / count;
  const r = seeded('paper-holes');
  let d = '';
  for (let i = 0; i < count; i += 1) {
    const x = left + each * (i + 0.5);
    const [deep, half] = [y + way * 31 * scale, 9.5 * scale];
    const [a, b, lean] = [(3 + r() * 5) * scale, (3 + r() * 5) * scale, (r() - 0.5) * 7 * scale];
    d += `M${n(x - half)} ${n(deep)}a${n(half)} ${n(half)} 0 1 0 ${n(2 * half)} 0a${n(half)} ${n(half)} 0 1 0 ${n(-2 * half)} 0Z`;
    d += `M${n(x - a + lean)} ${n(y - way)}L${n(x - 2.4 * scale)} ${n(deep - way * half * 0.7)}H${n(x + 2.4 * scale)}L${n(x + b + lean)} ${n(y - way)}Z`;
  }
  return straight(e) + path(d, e.ground);
}

/** Perforations: half rounds bitten out of the end, with the sheet's shadow following its teeth. */
function stamp(e: End): string {
  const { y, way, left, right, scale } = e;
  const count = Math.max(4, Math.round((right - left) / (46 * scale)));
  const each = (right - left) / count;
  const r = each * 0.31;
  const teeth = (at: number, round: number): string => {
    const flat = n((each - 2 * round) / 2);
    return cover(e, `M${n(left)} ${n(at)}${`h${flat}a${n(round)} ${n(round)} 0 0 ${way === 1 ? 0 : 1} ${n(2 * round)} 0h${flat}`.repeat(count)}`);
  };
  return path(teeth(y, r), mix(e.ground, '#000000', e.shadow * 1.6)) + path(teeth(y - way * 3.4 * scale, r - 1.6 * scale), e.ground);
}

/** A strip of paper tape across the sheet's end, its own ends snipped in small teeth. */
function taped(e: End, dark: boolean): string {
  const { y, scale, left, right } = e;
  const [half, deep, teeth] = [118 * scale, 27 * scale, 5];
  const tooth = (2 * deep) / teeth;
  const side = (way: 1 | -1): string => Array.from({ length: teeth }, () => `l${n(-5 * scale * way)} ${n((tooth / 2) * way)}l${n(5 * scale * way)} ${n((tooth / 2) * way)}`).join('');
  const strip = `M${n(-half)} ${n(-deep)}H${n(half)}${side(1)}H${n(-half)}${side(-1)}Z`;
  const colour = dark ? '#e6d3a6' : '#d9b98a';
  return (
    straight(e) +
    `<g transform="translate(${n((left + right) / 2)} ${n(y + 4 * scale)}) rotate(-2.4)">` +
    `<g transform="translate(${n(1.5 * scale)} ${n(4 * scale)})">${path(strip, '#000000', 0.12)}</g>` +
    path(strip, colour, 0.9) +
    `<path d="M${n(-half)} ${n(-deep * 0.42)}H${n(half)}M${n(-half)} ${n(deep * 0.5)}H${n(half)}" stroke="#ffffff" stroke-opacity="0.28" stroke-width="${n(3 * scale)}"/></g>`
  );
}

/** The ground a sheet with an edge lies on. */
export function edgeGround({ tone }: Pick<LetterPaper, 'tone'>): string {
  const { sheet } = paperColors({ style: 'plain', tone, ink: 'charcoal' });
  return isDarkTone(tone) ? mix(sheet, '#000000', 0.42) : mix(sheet, '#4a3a28', GROUND);
}

/** A sheet's two ends, drawn over it; empty for one cut straight at the page's own ends. */
export function paperEnds(paper: Pick<LetterPaper, 'tone' | 'edge'>, { head, foot, height, left = 0, right = PAPER_W, scale = 1 }: PaperEdgePlace): { head: string; foot: string } {
  const edge: PaperEdge | undefined = paper.edge;
  if (!edge) return { head: '', foot: '' };
  const dark = isDarkTone(paper.tone);
  const { sheet } = paperColors({ style: 'plain', tone: paper.tone, ink: 'charcoal' });
  const common = { left, right, scale, ground: edgeGround(paper), white: mix(sheet, '#ffffff', dark ? 0.55 : 0.8) };
  const top: End = { ...common, y: head, way: 1, end: 0, shadow: dark ? 0.12 : 0.045 };
  const low: End | null = foot === undefined ? null : { ...common, y: foot, way: -1, end: height, shadow: dark ? 0.2 : 0.085 };
  if (edge === 'torn') return { head: torn(top), foot: low ? torn(low) : '' };
  if (edge === 'stamp') return { head: stamp(top), foot: low ? stamp(low) : '' };
  return { head: edge === 'holes' ? holes(top) : taped(top, dark), foot: low ? straight(low) : '' };
}

/** Both ends as one drawing. */
export function paperEdge(paper: Pick<LetterPaper, 'tone' | 'edge'>, place: PaperEdgePlace): string {
  const { head, foot } = paperEnds(paper, place);
  return head + foot;
}
