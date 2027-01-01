/**
 * How drawn paint looks and is laid on a sheet, the same on the phone, the website, the console and the server: the shapes
 * a brush and a felt tip leave behind them, the filled shapes of the bucket, and the order all of it is painted in.
 * Everything is in page units (letter-paper.ts). The phone draws with these on its own thread, so they are worklets.
 */
import { mix } from './art/svg.js';
import type { PaperStroke } from './letter-paper.js';

/** How hard a line was pressed at each of its points, a letter from a to z a point: z is the tool's whole width. */
const PRESSES = 26;
/** The width at a point as a share of the tool's. */
export function pressAt(press: string, i: number): number {
  'worklet';
  const at = press.charCodeAt(i) - 96;
  return at >= 1 && at <= PRESSES ? at / PRESSES : 1;
}
export function pressMark(share: number): string {
  'worklet';
  return String.fromCharCode(96 + Math.max(1, Math.min(PRESSES, Math.round(share * PRESSES))));
}
export const isPress = (press: unknown, points: number): press is string => typeof press === 'string' && press.length === points && /^[a-z]+$/.test(press);

/** A line walked at even steps along its curve: x, y and the share of the width at each, one after another. */
export function walkLine(p: readonly number[], press: string | undefined, step: number): number[] {
  'worklet';
  const count = Math.floor(p.length / 2);
  const share = (i: number): number => (press === undefined ? 1 : pressAt(press, i));
  const out: number[] = [p[0]!, p[1]!, share(0)];
  if (count < 2) return out;
  let [ax, ay, aw] = [p[0]!, p[1]!, share(0)];
  for (let i = 1; i < count; i++) {
    const last = i === count - 1;
    // Through each point to the middle of the next step, and straight to the end.
    const [cx, cy, cw] = [p[i * 2]!, p[i * 2 + 1]!, share(i)];
    const [bx, by, bw] = last ? [cx, cy, cw] : [(cx + p[i * 2 + 2]!) / 2, (cy + p[i * 2 + 3]!) / 2, (cw + share(i + 1)) / 2];
    const long = last ? Math.hypot(bx - ax, by - ay) : Math.hypot(cx - ax, cy - ay) + Math.hypot(bx - cx, by - cy);
    const steps = Math.max(1, Math.ceil(long / step));
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      if (last) out.push(ax + (bx - ax) * t, ay + (by - ay) * t, aw + (bw - aw) * t);
      else out.push(u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by, u * u * aw + 2 * u * t * cw + t * t * bw);
    }
    [ax, ay, aw] = [bx, by, bw];
  }
  return out;
}

/** What a path is drawn into: a picture's text, or the phone's own path. */
export interface PathPen {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  quadTo(cx: number, cy: number, x: number, y: number): unknown;
  close(): unknown;
}

const tenth = (v: number): string => {
  'worklet';
  const x = Math.round(v * 10) / 10;
  return String(Object.is(x, -0) ? 0 : x);
};

/** A path written out as text, to a tenth of a page unit. */
export function pathText(draw: (to: PathPen) => void): string {
  const parts: string[] = [];
  draw({
    moveTo: (x, y) => parts.push(`M${tenth(x)} ${tenth(y)}`),
    lineTo: (x, y) => parts.push(`L${tenth(x)} ${tenth(y)}`),
    quadTo: (cx, cy, x, y) => parts.push(`Q${tenth(cx)} ${tenth(cy)} ${tenth(x)} ${tenth(y)}`),
    close: () => parts.push('Z'),
  });
  return parts.join('');
}

/** A number from 0 to 1 that belongs to a number, the same each time, so a line looks the same wherever it is drawn. */
function chance(seed: number): number {
  'worklet';
  const h = Math.sin(seed * 127.1) * 43758.5453;
  return h - Math.floor(h);
}
/** The same between the numbers, turning gently from one to the next. */
function drift(at: number): number {
  'worklet';
  const i = Math.floor(at);
  const f = at - i;
  const u = f * f * (3 - 2 * f);
  return chance(i) * (1 - u) + chance(i + 1) * u;
}

/** The smaller turn from one way to another. */
function turnTo(from: number, to: number): number {
  'worklet';
  let turn = to - from;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn;
}
/** The way a walk goes at its step `i`. */
function wayAt(walk: readonly number[], i: number): number {
  'worklet';
  const last = walk.length / 3 - 1;
  const a = Math.max(0, Math.min(i, last - 1));
  return last === 0 ? 0 : Math.atan2(walk[a * 3 + 4]! - walk[a * 3 + 1]!, walk[a * 3 + 3]! - walk[a * 3]!);
}

/** A closed run of points as a shape. They lie so close that straight between them is round. */
function drawEdge(to: PathPen, p: readonly number[]): void {
  'worklet';
  to.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) to.lineTo(p[i]!, p[i + 1]!);
  to.close();
}

/** The same with fewer points, rounded through the middles between them. */
function drawSmooth(to: PathPen, p: readonly number[]): void {
  'worklet';
  const n = p.length;
  to.moveTo((p[n - 2]! + p[0]!) / 2, (p[n - 1]! + p[1]!) / 2);
  for (let i = 0; i < n; i += 2) {
    const next = (i + 2) % n;
    to.quadTo(p[i]!, p[i + 1]!, (p[i]! + p[next]!) / 2, (p[i + 1]! + p[next + 1]!) / 2);
  }
  to.close();
}

/** The widest a turn is taken in one, so that a brush rolls round a corner. */
const ROLL = 0.45;
const CAP = 7;

/**
 * The shape a round brush paints along a walk, as wide at each step as it was pressed there. Its edges wander by `wander`
 * of its half width, as a hand's do. The shape crosses itself where the line does: fill it whole.
 */
export function drawRibbon(to: PathPen, walk: readonly number[], width: number, wander = 0): void {
  'worklet';
  const count = walk.length / 3;
  const half = width / 2;
  const left: number[] = [];
  const right: number[] = [];
  const start = wayAt(walk, 0);
  let way = start;
  let run = 0;
  const seed = walk[0]! + walk[1]! * 3;
  for (let i = 0; i < count; i++) {
    const [x, y] = [walk[i * 3]!, walk[i * 3 + 1]!];
    if (i > 0) run += Math.hypot(x - walk[i * 3 - 3]!, y - walk[i * 3 - 2]!);
    const r = walk[i * 3 + 2]! * half;
    const [a, b] = wander === 0 ? [r, r] : [r * (1 + (drift(run / 14 + seed) - 0.5) * wander), r * (1 + (drift(run / 14 + seed + 70) - 0.5) * wander)];
    const turn = turnTo(way, wayAt(walk, i));
    const steps = Math.max(1, Math.ceil(Math.abs(turn) / ROLL));
    for (let k = 1; k <= steps; k++) {
      const side = way + (turn * k) / steps + Math.PI / 2;
      left.push(x + Math.cos(side) * a, y + Math.sin(side) * a);
      right.push(x - Math.cos(side) * b, y - Math.sin(side) * b);
    }
    way += turn;
  }
  const end = walk[count * 3 - 1]! * half;
  for (let k = 1; k < CAP; k++) {
    const side = way + Math.PI / 2 - (Math.PI * k) / CAP;
    left.push(walk[count * 3 - 3]! + Math.cos(side) * end, walk[count * 3 - 2]! + Math.sin(side) * end);
  }
  for (let i = right.length - 2; i >= 0; i -= 2) left.push(right[i]!, right[i + 1]!);
  const first = walk[2]! * half;
  for (let k = 1; k < CAP; k++) {
    const side = start - Math.PI / 2 - (Math.PI * k) / CAP;
    left.push(walk[0]! + Math.cos(side) * first, walk[1]! + Math.sin(side) * first);
  }
  drawEdge(to, left);
}

/** A long sliver along a walk from step `from` to step `last`, `off` its middle and `half` wide at most, both in half widths of the line. */
function drawSliver(to: PathPen, walk: readonly number[], width: number, from: number, last: number, off: number, half: number, back: boolean): void {
  'worklet';
  const parts = Math.max(4, Math.ceil((last - from) / 3));
  const near: number[] = [];
  const far: number[] = [];
  for (let k = 0; k <= parts; k++) {
    const at = Math.min(walk.length / 3 - 1, Math.round(from + ((last - from) * k) / parts));
    const side = wayAt(walk, at) + Math.PI / 2;
    const r = (walk[at * 3 + 2]! * width) / 2;
    const thick = half * Math.max(0, Math.sin((Math.PI * k) / parts)) ** 0.6 * (0.75 + 0.5 * drift(k * 0.7 + from + off * 9));
    const middle = off + (drift(k * 0.45 + off * 31 + from) - 0.5) * 0.08;
    const [cos, sin, x, y] = [Math.cos(side) * r, Math.sin(side) * r, walk[at * 3]!, walk[at * 3 + 1]!];
    near.push(x + cos * (middle - thick), y + sin * (middle - thick));
    far.push(x + cos * (middle + thick), y + sin * (middle + thick));
  }
  const all: number[] = back ? near : far;
  const other = back ? far : near;
  for (let i = other.length - 2; i >= 0; i -= 2) all.push(other[i]!, other[i + 1]!);
  drawSmooth(to, all);
}

/** The press below which a brush was too quick to leave paint all across. */
const DRY = 0.72;
/** Bristles that part, side by side. */
const PARTINGS = 7;
/** A quick line shorter than this many steps stays whole. */
const LEAST_DRY = 12;

/**
 * Where the hand was quick the bristles part and leave long gaps, as holes in the ribbon: they run the other way round.
 * A slow line has none, so what is drawn with care is covered whole.
 */
export function drawPartings(to: PathPen, walk: readonly number[], width: number): void {
  'worklet';
  const count = walk.length / 3;
  const seed = Math.round(walk[0]! + walk[1]!);
  let from = 0;
  while (from < count) {
    if (walk[from * 3 + 2]! >= DRY) {
      from += 1;
      continue;
    }
    let last = from;
    while (last < count && walk[last * 3 + 2]! < DRY) last += 1;
    const long = last - from;
    for (let k = 0; long >= LEAST_DRY && k < PARTINGS; k++) {
      const off = -0.78 + (k * 1.56) / (PARTINGS - 1) + (chance(seed + k * 3.1) - 0.5) * 0.16;
      let at = from + Math.floor(long * chance(seed + k * 7.7) * 0.6);
      while (at < last - 6) {
        const end = Math.min(last, at + 5 + Math.floor(long * (0.2 + chance(at + k) * 0.5)));
        const quick = Math.min(1, Math.max(0, (DRY - walk[Math.floor((at + end - 1) / 2) * 3 + 2]!) / 0.35));
        drawSliver(to, walk, width, at, end - 1, off, (0.025 + 0.085 * quick) * (0.6 + chance(k * 5 + at) * 0.8), true);
        at = end + 2 + Math.floor(long * chance(at * 3 + k) * 0.3);
      }
    }
    from = last;
  }
}

/** The marks the bristles leave in the paint, `light` or a shade deeper: where across the line, how wide, and which part of its length. */
const BRISTLES: Readonly<Record<'light' | 'deep', readonly (readonly [off: number, half: number, from: number, to: number])[]>> = {
  deep: [
    [-0.6, 0.15, 0.02, 0.7],
    [0.33, 0.13, 0.05, 0.9],
  ],
  light: [
    [-0.09, 0.11, 0.1, 0.62],
    [0.71, 0.09, 0.2, 0.86],
  ],
};
export function drawBristles(to: PathPen, walk: readonly number[], width: number, which: 'light' | 'deep'): void {
  'worklet';
  const last = walk.length / 3 - 1;
  if (last < LEAST_DRY) return;
  for (const [off, half, from, end] of BRISTLES[which]) drawSliver(to, walk, width, Math.round(last * from), Math.round(last * end), off, half, false);
}

/** How a felt tip is cut: as long as this and as thick, in widths of its line, and leaning this way. */
const TIP = { long: 1.2, thick: 0.5, lean: -0.9 };

/** The shape a slanted felt tip draws along a walk: broad one way and slim the other. It crosses itself where the line does. */
export function drawFelt(to: PathPen, walk: readonly number[], width: number): void {
  'worklet';
  const [ux, uy] = [Math.cos(TIP.lean), Math.sin(TIP.lean)];
  const r = (width * TIP.thick) / 2;
  const reach = (width * TIP.long) / 2 - r;
  const count = walk.length / 3;
  const edge: number[] = [];
  const right: number[] = [];
  // The tip's own edge farthest out on a side: round at both its ends, straight between.
  const out = (into: number[], i: number, side: number): void => {
    const [nx, ny] = [Math.cos(side), Math.sin(side)];
    const end = nx * ux + ny * uy >= 0 ? reach : -reach;
    into.push(walk[i * 3]! + ux * end + nx * r, walk[i * 3 + 1]! + uy * end + ny * r);
  };
  const start = wayAt(walk, 0);
  let way = start;
  for (let i = 0; i < count; i++) {
    const turn = turnTo(way, wayAt(walk, i));
    const steps = Math.max(1, Math.ceil(Math.abs(turn) / ROLL));
    for (let k = 1; k <= steps; k++) {
      const side = way + (turn * k) / steps + Math.PI / 2;
      out(edge, i, side);
      out(right, i, side + Math.PI);
    }
    way += turn;
  }
  for (let k = 1; k < CAP * 2; k++) out(edge, count - 1, way + Math.PI / 2 - (Math.PI * k) / (CAP * 2));
  for (let i = right.length - 2; i >= 0; i -= 2) edge.push(right[i]!, right[i + 1]!);
  for (let k = 1; k < CAP * 2; k++) out(edge, 0, start - Math.PI / 2 - (Math.PI * k) / (CAP * 2));
  drawEdge(to, edge);
}

/** Paint that catches on the paper's high spots only: on this share of it, fading over `soft` to either side, the tooth repeating every `size` page units. */
export interface Grain {
  cover: number;
  soft: number;
  size: number;
}

/** One pass of a tool: the shape it leaves, how wide it is laid and how thickly, over what of the paper, and whether in the colour itself. */
export interface InkPass {
  shape: 'line' | 'ribbon' | 'felt' | 'bristles' | 'area';
  width: number;
  opacity: number;
  grain?: Grain;
  shade?: 'light' | 'deep';
}
/** A stroke as far as its paint goes. */
export type InkStroke = Pick<PaperStroke, 'tool' | 'width' | 'points' | 'press' | 'hand'>;

const WAX = { soft: 0.2, size: 300 };
const LEAD = { soft: 0.24, size: 150 };
const WATER = { cover: 0.5, soft: 0.7, size: 1700 };

/**
 * Every pass of paint a tool lays down, bottom first. A crayon presses hardest in the middle, so its edges catch only on
 * the paper's highest spots; a pencil does the same, finer. Water carries its colour thinly, a little deeper where it stood.
 */
export function inkPasses({ tool, width: w }: Pick<InkStroke, 'tool' | 'width'>): InkPass[] {
  'worklet';
  switch (tool) {
    case 'crayon':
      return [
        { shape: 'line', width: w * 1.08, opacity: 0.9, grain: { cover: 0.4, ...WAX } },
        { shape: 'line', width: w * 0.95, opacity: 0.9, grain: { cover: 0.7, ...WAX } },
        { shape: 'line', width: w * 0.8, opacity: 0.92, grain: { cover: 0.93, ...WAX } },
      ];
    case 'pencil':
      return [
        { shape: 'line', width: w * 1.1, opacity: 0.85, grain: { cover: 0.5, ...LEAD } },
        { shape: 'line', width: w * 0.66, opacity: 0.8, grain: { cover: 0.8, ...LEAD } },
      ];
    case 'marker':
      return [{ shape: 'felt', width: w, opacity: 0.84 }];
    case 'brush':
      return [
        { shape: 'ribbon', width: w, opacity: 1 },
        { shape: 'bristles', width: w, opacity: 0.42, shade: 'deep' },
        { shape: 'bristles', width: w, opacity: 0.42, shade: 'light' },
      ];
    case 'watercolour':
      return [
        { shape: 'line', width: w, opacity: 0.3 },
        { shape: 'line', width: w * 0.93, opacity: 0.2 },
        { shape: 'line', width: w * 0.7, opacity: 0.1 },
        { shape: 'line', width: w * 0.96, opacity: 0.17, grain: WATER },
      ];
    case 'fill':
      return [{ shape: 'area', width: 0, opacity: 1 }];
    default:
      return [{ shape: 'line', width: w, opacity: 1 }];
  }
}

/** How finely a line is walked, as a share of its width and at the least in page units. */
const WALK = 0.14;
const LEAST_STEP = 3;
/** How far a brush's edges wander, as a share of its half width. */
const WANDER = 0.05;

/** Draws one pass of a stroke into a path: a line to be stroked `width` wide, or a shape to be filled. */
export function drawPass(to: PathPen, { shape, width, shade }: InkPass, { points: p, press }: InkStroke): void {
  'worklet';
  if (shape === 'line') {
    const count = Math.floor(p.length / 2);
    to.moveTo(p[0]!, p[1]!);
    for (let i = 1; i < count - 1; i++) to.quadTo(p[i * 2]!, p[i * 2 + 1]!, (p[i * 2]! + p[i * 2 + 2]!) / 2, (p[i * 2 + 1]! + p[i * 2 + 3]!) / 2);
    // A dot is a line too short to see, with its round ends.
    if (count === 1) to.lineTo(p[0]! + 0.1, p[1]!);
    else to.lineTo(p[count * 2 - 2]!, p[count * 2 - 1]!);
    return;
  }
  if (shape === 'area') {
    to.moveTo(p[0]!, p[1]!);
    for (let i = 2; i + 1 < p.length; i += 2) to.lineTo(p[i]!, p[i + 1]!);
    to.close();
    return;
  }
  const walk = walkLine(p, shape === 'felt' ? undefined : press, Math.max(LEAST_STEP, width * WALK));
  if (shape === 'felt') drawFelt(to, walk, width);
  else if (shape === 'bristles') drawBristles(to, walk, width, shade ?? 'deep');
  else {
    drawRibbon(to, walk, width, WANDER);
    drawPartings(to, walk, width);
  }
}

/** A pass's colour: the paint's own, or a shade of it where the bristles went. */
export const passColor = (color: string, { shade }: Pick<InkPass, 'shade'>): string => (shade === 'light' ? mix(color, '#ffffff', 0.12) : shade === 'deep' ? mix(color, '#1a1030', 0.1) : color);

/** Strokes painted one over the other, and the erasers' lines that then go over them alone. */
export interface InkGroup<S> {
  strokes: S[];
  rubs: S[];
}

export type InkBox = readonly [left: number, top: number, right: number, foot: number];
/** The box round a stroke's points, with the width of its line. */
export function boxOf({ points: p, width }: Pick<InkStroke, 'points' | 'width'>): InkBox {
  let [left, top, right, foot] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < p.length; i += 2) {
    [left, right] = [Math.min(left, p[i]!), Math.max(right, p[i]!)];
    [top, foot] = [Math.min(top, p[i + 1]!), Math.max(foot, p[i + 1]!)];
  }
  const reach = width * 0.7;
  return [left - reach, top - reach, right + reach, foot + reach];
}

/** The box round everything a drawing leaves on its sheet; null when it leaves nothing. An eraser only takes away. */
export function drawnBox(strokes: readonly Pick<InkStroke, 'tool' | 'points' | 'width'>[]): InkBox | null {
  const boxes = strokes.filter(({ tool }) => tool !== 'eraser').map(boxOf);
  if (boxes.length === 0) return null;
  return boxes.reduce((all, one) => [Math.min(all[0], one[0]), Math.min(all[1], one[1]), Math.max(all[2], one[2]), Math.max(all[3], one[3])]);
}

export const meet = (a: InkBox, b: InkBox): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Whether two lines are by the same person; a line that says nothing is by the first. */
export const sameHand = (a: Pick<InkStroke, 'hand'>, b: Pick<InkStroke, 'hand'>): boolean => (a.hand ?? 0) === (b.hand ?? 0);

/**
 * A drawing in the order it is painted. Paint poured from the bucket lies under every line, as in a colouring book, whenever
 * it was poured; an eraser takes away what its own hand drew before it, so what was drawn after it stands in a group of its own.
 */
export function inkGroups<S extends InkStroke>(strokes: readonly S[]): InkGroup<S>[] {
  const rubs = strokes.flatMap((stroke, at) => (stroke.tool === 'eraser' ? [{ stroke, at, box: boxOf(stroke) }] : []));
  const groups: (InkGroup<S> & { key: string })[] = [];
  const lay = (stroke: S, at: number): void => {
    const box = rubs.length > 0 ? boxOf(stroke) : null;
    const over = box ? rubs.filter((rub) => rub.at > at && sameHand(rub.stroke, stroke) && meet(rub.box, box)) : rubs;
    const key = over.map((rub) => rub.at).join(' ');
    const last = groups[groups.length - 1];
    if (last?.key === key) last.strokes.push(stroke);
    else groups.push({ key, strokes: [stroke], rubs: over.map((rub) => rub.stroke) });
  };
  strokes.forEach((stroke, at) => stroke.tool === 'fill' && lay(stroke, at));
  strokes.forEach((stroke, at) => stroke.tool !== 'fill' && stroke.tool !== 'eraser' && lay(stroke, at));
  return groups.map(({ strokes: own, rubs: over }) => ({ strokes: own, rubs: over }));
}
