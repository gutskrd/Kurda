/**
 * Books as both apps draw them. The stories being read lie in a pile of hardcovers seen from their spines: the front
 * book lies at eye level, so only its spine shows, and the books above and below it are tipped back towards it, so a
 * strip of each painted cover shows between the spines. The stories not read yet stand on shelves as on the front page:
 * spines out, with one turned to show its cover. A position in the pile is a fractional index, as on the games' ring.
 */
import { HUES, type HueName } from '../hues.js';

/** A book's height over its width, as a novel stands. */
export const BOOK_ASPECT = 1.5;

/** The cloth and the ink printed on it: the hue's deepest step and its palest, the same by day and by night. */
export function bookCloth(hue: HueName): { cloth: string; ink: string } {
  const steps = HUES.light[hue];
  return { cloth: steps.deep, ink: steps.tint };
}

/** The longest a spine gets, so the pile stays a pile of books and not a bar across a wide screen. */
const LONGEST = 340;
/** A spine's length as a share of the column. */
const SPINE_SHARE = 0.86;
/** Fully spaced books on either side of the front one; further ones lie closer, as the bottom of a pile. */
const NEAR = 1.6;
/** How close the further books lie, as a share of the full spacing. */
const FAR_SHARE = 0.72;
/** The front book's neighbours open this far from edge on, the next ones this much further, and the furthest further still. */
const OPEN_NEAR = 12;
const OPEN_NEXT = 16;
const OPEN_FAR = 12;
/** Books fade out between these distances from the front, at the stage's ends. */
const FADE_START = 2.4;
const FADE_END = 3.1;
/** The stage's height in spine pitches: the front book, the near ones whole and the far ones fading. */
const STAGE_PITCHES = 4.8;

/** A pile laid out for a column `column` wide, in pixels. */
export interface StackSize {
  /** a spine's length, which is a book's height lying on its side */
  long: number;
  /** how far a cover reaches back from its spine: the book's width */
  depth: number;
  /** a spine's thickness: room for a title on one line */
  spine: number;
  /** from one spine to the next near the front: the spine and the strip of cover beside it */
  pitch: number;
  /** the stage the pile is seen on */
  height: number;
  /** the distance the pile is seen from */
  perspective: number;
}

export function stackSize(column: number): StackSize {
  const long = Math.max(0, Math.round(Math.min(LONGEST, column * SPINE_SHARE)));
  // A slim spine, just room for a title on one line, and a broad strip of each painting between two of them.
  const spine = Math.max(26, Math.round(long * 0.085));
  const pitch = spine + Math.max(44, Math.min(58, Math.round(long * 0.17)));
  return { long, depth: Math.round(long / BOOK_ASPECT), spine, pitch, height: Math.round(pitch * STAGE_PITCHES), perspective: long * 3 };
}

/** Where a book `offset` places from the front one sits, negative above it. */
export interface StackPlace {
  /** the spine's middle below the stage's, in pixels */
  spineY: number;
  /** the line the cover is hinged on, below the stage's middle: the spine's edge nearer the front */
  hingeY: number;
  /** the cover's turn about that line, in degrees: tipped back so it reaches towards the front book */
  turn: number;
  /** the cover's middle from the hinge before it turns: half its depth, towards the front */
  reach: number;
  /** whether its cover shows at all: the front book's lies flat at eye level */
  covered: boolean;
  /** how strongly it is drawn, fading past the stage's ends */
  opacity: number;
  /** drawn over the books further from the front */
  layer: number;
}

export function stackPlace(offset: number, size: Pick<StackSize, 'pitch' | 'spine' | 'depth'>): StackPlace {
  const away = Math.abs(offset);
  const pitches = Math.min(away, NEAR) + Math.max(0, away - NEAR) * FAR_SHARE;
  const spineY = Math.sign(offset) * pitches * size.pitch;
  // 90 is lying flat, seen edge on; the further from the front, the more of the cover faces the reader.
  const tilt = 90 - OPEN_NEAR * Math.min(1, away) - OPEN_NEXT * clamp01(away - 1) - OPEN_FAR * clamp01(away - 2);
  // A book below the front one has its cover above its spine, reaching up and back; one above, the other way.
  const side = offset > 0 ? -1 : 1;
  return {
    spineY,
    hingeY: spineY + (side * size.spine) / 2,
    turn: -side * tilt,
    reach: (side * size.depth) / 2,
    covered: away > 0.02,
    opacity: clamp01((FADE_END - away) / (FADE_END - FADE_START)),
    layer: 100 - Math.round(away * 4),
  };
}

/**
 * The book drawn `y` pixels below the stage's middle while `front` is at the front: its spine, or the strip of its cover
 * between that spine and the next one towards the front. Past either end of the pile, the last book that way.
 */
export function stackAt(y: number, front: number, count: number, size: Pick<StackSize, 'pitch' | 'spine' | 'depth'>): number {
  const half = size.spine / 2;
  if (count < 1 || Math.abs(y) <= half) return stackFront(front, count);
  const way = y > 0 ? 1 : -1;
  let book = front;
  for (let k = 1; front + way * k >= 0 && front + way * k < count; k++) {
    book = front + way * k;
    if (Math.abs(y) <= Math.abs(stackPlace(way * k, size).spineY) + half) break;
  }
  return book;
}

/** The book at the front at `position`. */
export function stackFront(position: number, count: number): number {
  return count > 0 ? Math.max(0, Math.min(count - 1, Math.round(position))) : 0;
}

/**
 * The book a move comes to rest on: from `position` moving at `velocity` books a second, the pile coasts about a fifth
 * of a second's travel and settles on the nearest book, never more than two past where the finger left it, and stops at
 * either end.
 */
export function stackSettle(position: number, velocity: number, count: number): number {
  const coast = Math.max(-2, Math.min(2, velocity * 0.2));
  return stackFront(position + coast, count);
}

/**
 * The picks arranged from the middle out, so the first lies at the front with the next ones round it, alternately below
 * and above; `start` is where the first lies.
 */
export function stackOrder<T>(picks: readonly T[]): { books: T[]; start: number } {
  const count = picks.length;
  const start = Math.floor((count - 1) / 2);
  const books: T[] = new Array<T>(count);
  let below = start;
  let above = start;
  picks.forEach((pick, i) => {
    if (i === 0) books[start] = pick;
    else if ((i % 2 === 1 && below + 1 < count) || above - 1 < 0) books[++below] = pick;
    else books[--above] = pick;
  });
  return { books, start: Math.max(0, start) };
}

/** A shelf laid out for a column `column` wide, in pixels. */
export interface ShelfSize {
  /** the turned-out book's cover width */
  cover: number;
  /** every book's height */
  height: number;
  /** a closed book's spine: room for its title read up the spine */
  spine: number;
  /** the air between two books */
  gap: number;
}

/** Never wider than this, so a cover stays a book in the hand on a wide screen. */
const SHELF_COVER_MOST = 196;

/** Half the column for the open cover, the spines beside it a fifth of that, as on the front page's shelf. */
export function shelfSize(column: number): ShelfSize {
  const cover = Math.max(96, Math.round(Math.min(SHELF_COVER_MOST, column * 0.5)));
  return { cover, height: Math.round((cover * 4) / 3), spine: Math.max(30, Math.round(cover * 0.2)), gap: Math.max(4, Math.round(cover * 0.04)) };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
