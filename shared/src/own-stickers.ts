/**
 * Stickers people make themselves, from a photo or by drawing one. Such a sticker is named `own:` and its id wherever one of
 * the app's own is named by its kind, and its picture is read from the server at `ownStickerPath`, which stops answering once
 * the sticker is deleted or taken down. Only who made it can stick or send it.
 *
 * A photo is cut in the server from what the phone sends with it: one of a few shapes, or the line a finger drew round
 * something. Both are drawn from here, so what is seen while making it is what comes out.
 */
import { PEEKING, isStickerKind, type StickerKind } from './stickers.js';

export type OwnSticker = `own:${string}`;
/** What can stand on a page or in a message: one of the app's, or one somebody made. */
export type AnySticker = StickerKind | OwnSticker;

const OWN = /^own:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const isOwnSticker = (kind: unknown): kind is OwnSticker => typeof kind === 'string' && OWN.test(kind);
export const isAnySticker = (kind: unknown): kind is AnySticker => isStickerKind(kind) || isOwnSticker(kind);
export const ownSticker = (id: string): OwnSticker => `own:${id}`;
export const ownStickerId = (sticker: OwnSticker): string => sticker.slice('own:'.length);
/** The edge a sticker looks in from, if it does. */
export const peeksFrom = (kind: AnySticker): 'left' | 'right' | 'bottom' | undefined => (isStickerKind(kind) ? PEEKING[kind] : undefined);
/** Where the server answers with its picture. */
export const ownStickerPath = (sticker: OwnSticker): string => `/stickers/${ownStickerId(sticker)}`;

/** How many a person keeps, and makes in a day. */
export const OWN_STICKERS_MAX = 100;
export const OWN_STICKERS_A_DAY = 20;

/** One of a person's own as only they are told of it. */
export interface MadeSticker {
  sticker: OwnSticker;
  /** Its picture while a person checks it, on a link only its maker gets; null once everybody can see it. */
  url: string | null;
  /** Not to be used yet. */
  checking: boolean;
}

/** The side of the square a cut is drawn in, in its own units; a drawn sticker's sheet is as wide as a page, so it is the same. */
export const CUT_BOX = 1000;
/** The ready shapes a photo can be cut in. */
export const CUT_SHAPES = ['round', 'square', 'heart', 'flower', 'stamp'] as const;
export type CutShape = (typeof CUT_SHAPES)[number];
/** A shape, or the points of a line drawn round something: x, y, x, y… */
export type StickerCut = CutShape | readonly number[];

/** The most points a line is sent with, and the least of the square it must go round for there to be a sticker. */
export const CUT_POINTS_MAX = 160;
const CUT_LEAST = 0.01;

const n = (v: number): string => String(Math.round(v * 10) / 10);

function areaOf(points: readonly number[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length;
    twice += points[i]! * points[j + 1]! - points[j]! * points[i + 1]!;
  }
  return Math.abs(twice) / 2;
}

/** How far a point is from the straight way between two others. */
function away(points: readonly number[], at: number, from: number, to: number): number {
  const [x, y, ax, ay] = [points[at * 2]!, points[at * 2 + 1]!, points[from * 2]!, points[from * 2 + 1]!];
  const [dx, dy] = [points[to * 2]! - ax, points[to * 2 + 1]! - ay];
  const long = dx * dx + dy * dy;
  const share = long === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long));
  return Math.hypot(x - ax - share * dx, y - ay - share * dy);
}

/** The points of a line that matter to its shape: those further than `off` from the line without them. */
function thinned(points: readonly number[], off: number): number[] {
  const count = points.length / 2;
  const kept = new Set([0, count - 1]);
  const spans: Array<[number, number]> = [[0, count - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [from, to] = span;
    let [far, most] = [-1, off];
    for (let i = from + 1; i < to; i += 1) {
      const d = away(points, i, from, to);
      if (d > most) [far, most] = [i, d];
    }
    if (far < 0) continue;
    kept.add(far);
    spans.push([from, far], [far, to]);
  }
  return [...kept].sort((a, b) => a - b).flatMap((i) => [points[i * 2]!, points[i * 2 + 1]!]);
}

/** A finger's line as it is sent: whole numbers inside the square, and no more points than its shape needs. */
export function cutLine(drawn: readonly number[]): number[] {
  const inside = drawn.map((v) => Math.min(CUT_BOX, Math.max(0, Math.round(v))));
  if (inside.length < 6) return inside;
  let points = inside;
  for (let off = 1.5; ; off *= 1.6) {
    points = thinned(inside, off);
    if (points.length / 2 <= CUT_POINTS_MAX) return points;
  }
}

/** Whether a line goes round enough to be a sticker. */
export const cutsSomething = (line: readonly number[]): boolean => line.length >= 6 && areaOf(line) >= CUT_BOX * CUT_BOX * CUT_LEAST;

/** A cut as it is written in an address, and read back: null for anything that is not one. */
export const writeCut = (cut: StickerCut): string => (typeof cut === 'string' ? cut : `line:${cut.join('.')}`);
export function readCut(written: unknown): StickerCut | null {
  if (typeof written !== 'string') return null;
  if ((CUT_SHAPES as readonly string[]).includes(written)) return written as CutShape;
  if (!/^line:\d{1,4}(\.\d{1,4})+$/.test(written)) return null;
  const line = written.slice('line:'.length).split('.').map(Number);
  return line.length % 2 === 0 && line.length / 2 <= CUT_POINTS_MAX && line.every((v) => v <= CUT_BOX) && cutsSomething(line) ? line : null;
}

/** The line as a closed curve: through the middle of each step, bending at its points, as a hand draws. */
function curved(line: readonly number[]): string {
  const count = line.length / 2;
  const at = (i: number): [number, number] => [line[(i % count) * 2]!, line[(i % count) * 2 + 1]!];
  const middle = (i: number): string => `${n((at(i)[0] + at(i + 1)[0]) / 2)} ${n((at(i)[1] + at(i + 1)[1]) / 2)}`;
  let d = `M${middle(0)}`;
  for (let i = 1; i <= count; i += 1) d += `Q${n(at(i)[0])} ${n(at(i)[1])} ${middle(i)}`;
  return `${d}Z`;
}

/** `count` petals round the middle of the square, the first pointing up: arcs that bulge by `round` between points `far` out. */
function ringed(count: number, far: number, round: number): string {
  const spot = (i: number): string => {
    const turn = ((i - 0.5) / count) * Math.PI * 2 - Math.PI / 2;
    return `${n(CUT_BOX / 2 + far * Math.cos(turn))} ${n(CUT_BOX / 2 + far * Math.sin(turn))}`;
  };
  let d = `M${spot(0)}`;
  for (let i = 1; i <= count; i += 1) d += `A${n(round)} ${n(round)} 0 0 1 ${spot(i)}`;
  return `${d}Z`;
}

/** A postage stamp: small round bites along all four sides. */
function stamped(): string {
  const [from, bites] = [70, 10];
  const step = (CUT_BOX - from * 2) / bites;
  const bite = step * 0.3;
  const side = (dx: number, dy: number): string => {
    let d = '';
    for (let i = 0; i < bites; i += 1) {
      const straight = step / 2 - bite;
      d += `l${n(dx * straight)} ${n(dy * straight)}a${n(bite)} ${n(bite)} 0 0 0 ${n(dx * bite * 2)} ${n(dy * bite * 2)}l${n(dx * straight)} ${n(dy * straight)}`;
    }
    return d;
  };
  return `M${from} ${from}${side(1, 0)}${side(0, 1)}${side(-1, 0)}${side(0, -1)}Z`;
}

const SHAPE_PATHS: Readonly<Record<CutShape, string>> = {
  round: 'M500 50A450 450 0 0 1 500 950A450 450 0 0 1 500 50Z',
  square: 'M200 70H800A130 130 0 0 1 930 200V800A130 130 0 0 1 800 930H200A130 130 0 0 1 70 800V200A130 130 0 0 1 200 70Z',
  heart: 'M500 930C420 862 40 620 40 335C40 180 155 70 290 70C385 70 460 125 500 205C540 125 615 70 710 70C845 70 960 180 960 335C960 620 580 862 500 930Z',
  flower: ringed(6, 330, 178),
  stamp: stamped(),
};

/** What is kept of the photo, as a path in a square of `CUT_BOX`. */
export const cutPath = (cut: StickerCut): string => (typeof cut === 'string' ? SHAPE_PATHS[cut] : curved(cut));
