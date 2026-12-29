import { CUT_BOX, cutLine, cutsSomething } from '@kurda/shared';

/**
 * A photo under a cut (CutPage.tsx): how large it lies in the square and where, which part of it goes up, and the line a
 * finger drew round something. The photo lies whole in the square at zoom 1, and is moved from the square's middle, in
 * points. A drawn line is kept in the photo's own pixels, so it stays on what it goes round while the photo is moved.
 */
export interface Size {
  width: number;
  height: number;
}
export interface Lie {
  zoom: number;
  x: number;
  y: number;
}
/** A part of the photo, in its pixels. */
export interface Part extends Size {
  x: number;
  y: number;
}

export const CLOSEST = 6;
/** Room left round what a finger's line goes round, as a share of it. */
const MARGIN = 0.02;
/** The least of the photo's longer side that a finger's line goes round. */
const LEAST = 0.06;

/** Points to one pixel of the photo, where it lies whole in a square `side` points wide. */
export function wholeAt(photo: Size, side: number): number {
  'worklet';
  return side / Math.max(photo.width, photo.height);
}

/** The zoom at which the photo fills the square, which a ready shape is cut from. */
export function filledAt(photo: Size): number {
  'worklet';
  return Math.max(photo.width, photo.height) / Math.min(photo.width, photo.height);
}

/** The nearest place where no more of the square is empty than has to be. */
export function heldIn(lie: Lie, photo: Size, side: number, least: number): Lie {
  'worklet';
  const zoom = Math.min(CLOSEST, Math.max(least, lie.zoom));
  const k = wholeAt(photo, side) * zoom;
  const across = Math.max(0, (photo.width * k - side) / 2);
  const down = Math.max(0, (photo.height * k - side) / 2);
  return { zoom, x: Math.min(across, Math.max(-across, lie.x)), y: Math.min(down, Math.max(-down, lie.y)) };
}

/** Closer or further by `by`, with what is under `at` (points from the square's middle) staying there. */
export function zoomedAt(lie: Lie, zoom: number, at: { x: number; y: number }): Lie {
  'worklet';
  const by = zoom / lie.zoom;
  return { zoom, x: at.x - (at.x - lie.x) * by, y: at.y - (at.y - lie.y) * by };
}

/** The pixel of the photo under a place in the square, whose corner is 0, 0. */
export function pixelAt(place: { x: number; y: number }, lie: Lie, photo: Size, side: number): [number, number] {
  'worklet';
  const k = wholeAt(photo, side) * lie.zoom;
  return [(place.x - side / 2 - lie.x) / k + photo.width / 2, (place.y - side / 2 - lie.y) / k + photo.height / 2];
}

/** What of the photo lies in the square. */
export function partInSquare(lie: Lie, photo: Size, side: number): Part {
  const k = wholeAt(photo, side) * lie.zoom;
  const width = Math.min(photo.width, side / k);
  const height = Math.min(photo.height, side / k);
  const from = (long: number, off: number, part: number): number => Math.min(long - part, Math.max(0, long / 2 - off / k - part / 2));
  return { x: from(photo.width, lie.x, width), y: from(photo.height, lie.y, height), width, height };
}

/**
 * What goes up of a photo whose line was drawn by hand: the part it goes round, and the line in that part's square, which
 * the part lies in whole and in the middle, as the server lays it. Null when the line goes round nothing.
 */
export function cutByHand(drawn: readonly number[], photo: Size): { part: Part; cut: number[] } | null {
  if (drawn.length < 6) return null;
  // Beside the photo there is nothing to cut, so the line runs along its edge there.
  const line = drawn.map((v, i) => Math.min(i % 2 === 0 ? photo.width : photo.height, Math.max(0, v)));
  let [left, top, right, foot] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < line.length; i += 2) {
    left = Math.min(left, line[i]!);
    right = Math.max(right, line[i]!);
    top = Math.min(top, line[i + 1]!);
    foot = Math.max(foot, line[i + 1]!);
  }
  const more = Math.max(right - left, foot - top) * MARGIN;
  const x = Math.max(0, left - more);
  const y = Math.max(0, top - more);
  const part = { x, y, width: Math.min(photo.width, right + more) - x, height: Math.min(photo.height, foot + more) - y };
  // A small ring on the photo is a slip of the finger, and would come out blurred.
  if (Math.max(part.width, part.height) < Math.max(photo.width, photo.height) * LEAST || part.width <= 0 || part.height <= 0) return null;
  const { k, across, down } = laidIn(part);
  const cut = cutLine(line.map((v, i) => (i % 2 === 0 ? (v - part.x) * k + across : (v - part.y) * k + down)));
  return cutsSomething(cut) ? { part, cut } : null;
}

/** The line as it will be cut, back in the photo's pixels, so what is seen is what comes out. */
export function seenLine({ part, cut }: { part: Part; cut: readonly number[] }): number[] {
  const { k, across, down } = laidIn(part);
  return cut.map((v, i) => (i % 2 === 0 ? (v - across) / k + part.x : (v - down) / k + part.y));
}

function laidIn(part: Part): { k: number; across: number; down: number } {
  const k = CUT_BOX / Math.max(part.width, part.height);
  return { k, across: (CUT_BOX - part.width * k) / 2, down: (CUT_BOX - part.height * k) / 2 };
}

/**
 * A line over the square as it lies now: open while the finger draws it, and once closed the curve the server cuts along
 * (shared own-stickers.ts `cutPath`).
 */
export function lineOver(line: readonly number[], closed: boolean, lie: Lie, photo: Size, side: number): string {
  'worklet';
  const count = Math.floor(line.length / 2);
  if (count < 2) return '';
  const k = wholeAt(photo, side) * lie.zoom;
  const left = side / 2 + lie.x - (photo.width / 2) * k;
  const top = side / 2 + lie.y - (photo.height / 2) * k;
  const at = (i: number, second: 0 | 1): number => line[(i % count) * 2 + second]! * k + (second === 0 ? left : top);
  const put = (v: number): number => Math.round(v * 10) / 10;
  const middle = (i: number): string => `${put((at(i, 0) + at(i + 1, 0)) / 2)} ${put((at(i, 1) + at(i + 1, 1)) / 2)}`;
  let d = closed ? `M${middle(0)}` : `M${put(at(0, 0))} ${put(at(0, 1))}`;
  for (let i = 1; i <= (closed ? count : count - 2); i += 1) d += `Q${put(at(i, 0))} ${put(at(i, 1))} ${middle(i)}`;
  return closed ? `${d}Z` : `${d}L${put(at(count - 1, 0))} ${put(at(count - 1, 1))}`;
}
