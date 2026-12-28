/**
 * What the colouring pictures are made of: a thick round outline round a few large shapes on bare paper, as in a first
 * colouring book. A picture is its layers from the back to the front, each a shape to be painted, ink, or a small thing
 * that is painted already.
 */
import { curve, polygon } from '../gift-paint.js';
import { n, type Pt } from '../svg.js';

/** The paper every picture is drawn on. */
export const SHEET = { width: 340, height: 380 } as const;

/** What the outlines are drawn in. */
export const OUTLINE = '#241a18';

/** Moved to `x`, `y` and drawn `s` times as large; the outline keeps its width. */
export interface Placing {
  x: number;
  y: number;
  s: number;
}

export type Layer =
  /** A shape of a part; a part may have several (a pair of wings). */
  | { part: string; d: string; at?: Placing }
  /** Something painted already. */
  | { fill: string; d: string; at?: Placing }
  /** Lines of ink on what is under them, as wide as the picture's outline unless they say otherwise. */
  | { ink: string; width?: number; at?: Placing };

export const round = (points: readonly Pt[]): string => curve(points, true);
export const open = (points: readonly Pt[]): string => curve(points, false);
export const straight = polygon;

/** An ellipse, turned `deg` degrees. */
export function oval(cx: number, cy: number, rx: number, ry = rx, deg = 0): string {
  const a = (deg * Math.PI) / 180;
  const [dx, dy] = [Math.cos(a) * rx, Math.sin(a) * rx];
  const arc = `A${n(rx)} ${n(ry)} ${n(deg)} 0 1 `;
  return `M${n(cx - dx)} ${n(cy - dy)}${arc}${n(cx + dx)} ${n(cy + dy)}${arc}${n(cx - dx)} ${n(cy - dy)}Z`;
}

/** A box with round corners. */
export function slab(x: number, y: number, w: number, h: number, r: number): string {
  const c = `a${n(r)} ${n(r)} 0 0 1 `;
  return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${c}${n(r)} ${n(r)}v${n(h - 2 * r)}${c}${n(-r)} ${n(r)}h${n(2 * r - w)}${c}${n(-r)} ${n(-r)}v${n(2 * r - h)}${c}${n(r)} ${n(-r)}Z`;
}

/** Round puffs from each point to the next, clockwise round a shape: a fleece. */
export function cloud(at: readonly Pt[], puff = 0.56): string {
  const [first] = at;
  return `M${n(first![0])} ${n(first![1])}${at
    .map(([x, y], i) => {
      const [tx, ty] = at[(i + 1) % at.length]!;
      const r = Math.hypot(tx - x, ty - y) * puff;
      return `A${n(r)} ${n(r)} 0 0 1 ${n(tx)} ${n(ty)}`;
    })
    .join('')}Z`;
}

/** Points along an ellipse, the first at `from` degrees. */
export const ring = (cx: number, cy: number, rx: number, ry: number, count: number, from = 0): Pt[] =>
  Array.from({ length: count }, (_, i): Pt => {
    const a = ((from + (i * 360) / count) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });

/** Round puffs along an ellipse: a cloud, the crown of a tree. */
export const puffs = (cx: number, cy: number, rx: number, ry: number, count: number, from = 0, puff = 0.56): string => cloud(ring(cx, cy, rx, ry, count, from), puff);

/** The part of an upright ellipse between two heights, its edges bent as on a round thing. */
export function belt(cx: number, cy: number, rx: number, ry: number, top: number, bottom: number, sag = 12): string {
  const x = (y: number): number => rx * Math.sqrt(1 - ((y - cy) / ry) ** 2);
  const [a, b] = [x(top), x(bottom)];
  return `M${n(cx - a)} ${n(top)}Q${n(cx)} ${n(top + 2 * sag)} ${n(cx + a)} ${n(top)}A${n(rx)} ${n(ry)} 0 0 1 ${n(cx + b)} ${n(bottom)}Q${n(cx)} ${n(bottom + 2 * sag)} ${n(cx - b)} ${n(bottom)}A${n(rx)} ${n(ry)} 0 0 1 ${n(cx - a)} ${n(top)}Z`;
}

/** One band of a rainbow: the half ring between two circles. */
export const arch = (cx: number, cy: number, outer: number, inner: number): string =>
  `M${n(cx - outer)} ${n(cy)}A${n(outer)} ${n(outer)} 0 0 1 ${n(cx + outer)} ${n(cy)}L${n(cx + inner)} ${n(cy)}A${n(inner)} ${n(inner)} 0 0 0 ${n(cx - inner)} ${n(cy)}Z`;

/** Points all round an ellipse, `long` beyond it: the spines of a hedgehog. */
export function spiky(cx: number, cy: number, rx: number, ry: number, count: number, long: number, from = -90): string {
  const inner = ring(cx, cy, rx, ry, count, from + 180 / count);
  return straight(ring(cx, cy, rx + long, ry + long, count, from).flatMap((p, i) => [p, inner[i]!]));
}

/** A star with five points. */
export const star = (cx: number, cy: number, r: number): string => spiky(cx, cy, r * 0.5, r * 0.5, 5, r * 0.5);

/** Petals round a middle, each a shape of its own so that they lie over one another. */
export const petals = (part: string, cx: number, cy: number, count: number, reach: number, rx: number, ry: number, from = -90): Layer[] =>
  Array.from({ length: count }, (_, i) => {
    const deg = from + (i * 360) / count;
    const a = (deg * Math.PI) / 180;
    return { part, d: oval(cx + Math.cos(a) * reach, cy + Math.sin(a) * reach, rx, ry, deg) };
  });

/** The same shape on the other side of the line down the middle; for paths that name every point outright. */
export function flipped(d: string, middle = SHEET.width / 2): string {
  return d.replace(/([MLHCQA])([^MLHVCQAZ]*)/g, (_, command: string, rest: string) => {
    const v = rest.trim().split(/[\s,]+|(?<=\d)(?=-)/).map(Number);
    if (command === 'A') return `A${v[0]} ${v[1]} ${-v[2]!} ${v[3]} ${1 - v[4]!} ${n(2 * middle - v[5]!)} ${v[6]}`;
    return command + v.map((x, i) => (i % 2 ? x : n(2 * middle - x))).join(' ');
  });
}

/** A shape and its mirror image, one part. */
export const both = (d: string, middle?: number): string => d + flipped(d, middle);

/** Several layers as one thing somewhere else on the sheet, or in another size. */
export const put = (layers: readonly Layer[], x: number, y: number, s = 1): Layer[] => layers.map((layer) => ({ ...layer, at: { x, y, s } }));

/** The pink of a cheek. */
export const BLUSH = '#ff8fae';

/** A small friendly face: two eyes `apart` from each other, a glint in each, pink cheeks, and a smile between them. */
export function face(x: number, y: number, apart: number, eye = 10, smile = eye * 1.1): Layer[] {
  const h = apart / 2;
  return [
    { fill: BLUSH, d: oval(x - h - eye * 0.7, y + eye * 1.9, eye * 0.95, eye * 0.6) + oval(x + h + eye * 0.7, y + eye * 1.9, eye * 0.95, eye * 0.6) },
    { fill: OUTLINE, d: oval(x - h, y, eye, eye * 1.16) + oval(x + h, y, eye, eye * 1.16) },
    { fill: '#ffffff', d: oval(x - h + eye * 0.3, y - eye * 0.42, eye * 0.32) + oval(x + h + eye * 0.3, y - eye * 0.42, eye * 0.32) },
    { ink: `M${n(x - smile)} ${n(y + eye * 0.7)}C${n(x - smile * 0.8)} ${n(y + eye * 0.7 + smile * 1.15)} ${n(x + smile * 0.8)} ${n(y + eye * 0.7 + smile * 1.15)} ${n(x + smile)} ${n(y + eye * 0.7)}`, width: Math.max(4, eye * 0.5) },
  ];
}

/** Two shut eyes and a smile: somebody asleep. */
export function asleep(x: number, y: number, apart: number, eye = 10): Layer[] {
  const h = apart / 2;
  const lid = (cx: number): string => `M${n(cx - eye)} ${n(y)}C${n(cx - eye * 0.7)} ${n(y + eye)} ${n(cx + eye * 0.7)} ${n(y + eye)} ${n(cx + eye)} ${n(y)}`;
  return [{ ink: lid(x - h) + lid(x + h), width: Math.max(3.6, eye * 0.42) }];
}
