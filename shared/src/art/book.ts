/**
 * Books as both apps draw them. The stories being read stand on a display shelf with their covers to the reader: one on a
 * plinth in the middle, the next ones beside it and cut off by the column's edges, and a swipe brings another onto the
 * plinth. The stories not read yet stand on shelves as on the front page: spines out, with one turned to show its cover.
 * A place on the display shelf is a fractional index, as on the games' ring.
 */
import { HUES, type HueName } from '../hues.js';
import { PAGE, type ThemeScheme } from '../themes.js';
import { tint } from './svg.js';

/**
 * The cloth, the ink printed on it and the back board seen past the pages: the hue's deepest step, its palest, and the
 * cloth a shade darker, as the board faces away from the light. The same by day and by night.
 */
export function bookCloth(hue: HueName): { cloth: string; ink: string; board: string } {
  const steps = HUES.light[hue];
  return { cloth: steps.deep, ink: steps.tint, board: tint(steps.deep, -0.3) };
}

/** The plinth's lit top face and its front face a step darker, from the page's own raised steps. */
export const DISPLAY_PLINTH: Readonly<Record<ThemeScheme, { face: string; side: string }>> = {
  light: { face: PAGE.light.raised, side: PAGE.light.high },
  dark: { face: PAGE.dark.high, side: PAGE.dark.raised },
};

/** A book on display is a little taller than wide, as an album is. */
export const DISPLAY_ASPECT = 1.25;
/** A cover's width as a share of the column, so the next books show at either edge on a phone. */
const DISPLAY_SHARE = 0.46;
/** Never wider than this, so a book stays a book in the hand on a wide screen, nor narrower, so its title still fits. */
const DISPLAY_WIDEST = 200;
const DISPLAY_NARROWEST = 120;
/** The books beside the plinth stand this much smaller, so the one on it reads as the one in hand. */
const SIDE_SCALE = 0.92;
/** How far a book beside the plinth turns its outer edge away, so the row reads as standing round the middle. */
const SIDE_TURN = 9;
/** Books fade out between these distances from the plinth, past the column's edges on a wide screen. */
const FADE_START = 2.2;
const FADE_END = 3;

/** A display shelf laid out for a column `column` wide, in pixels. */
export interface DisplaySize {
  /** a cover's width */
  width: number;
  /** a cover's height */
  height: number;
  /** the page block beside the cover: the book's thickness seen from a little to one side */
  pages: number;
  /** from one book's middle to the next */
  pitch: number;
  /** the plinth's width, its top face's depth and its front face's height */
  plinth: { width: number; top: number; front: number };
  /** the stage's height: the book standing on the plinth's top face, the plinth's front under it and a little air above */
  stage: number;
  /** the distance the shelf is seen from */
  perspective: number;
}

export function displaySize(column: number): DisplaySize {
  const width = Math.round(Math.max(DISPLAY_NARROWEST, Math.min(DISPLAY_WIDEST, column * DISPLAY_SHARE)));
  const height = Math.round(width * DISPLAY_ASPECT);
  const plinth = { width: Math.round(width * 1.62), top: Math.max(12, Math.round(width * 0.11)), front: Math.max(16, Math.round(width * 0.15)) };
  return {
    width,
    height,
    pages: Math.max(8, Math.round(width * 0.08)),
    pitch: Math.round(width * 1.24),
    plinth,
    // The book stands on the middle of the top face, so the face's front half shows before it.
    stage: 12 + height + Math.round(plinth.top / 2) + plinth.front,
    perspective: width * 6,
  };
}

/** Where a book `offset` places from the plinth stands, negative before it in reading order. */
export interface DisplayPlace {
  /** its middle from the stage's middle along the reading direction, in pixels */
  x: number;
  /** its size against the book on the plinth, from the foot of its middle so all stand on one line */
  scale: number;
  /** its turn about its upright middle in degrees, positive turning its right edge away: a side book's outer edge goes back */
  turn: number;
  /** how strongly it is drawn, fading past the column's edges */
  opacity: number;
  /** drawn over the books further from the plinth */
  layer: number;
}

export function displayPlace(offset: number, size: Pick<DisplaySize, 'pitch'>): DisplayPlace {
  const away = Math.abs(offset);
  const side = Math.min(1, away);
  return {
    x: offset * size.pitch,
    scale: 1 - (1 - SIDE_SCALE) * side,
    turn: Math.sign(offset) * SIDE_TURN * side,
    opacity: clamp01((FADE_END - away) / (FADE_END - FADE_START)),
    layer: 100 - Math.round(away * 4),
  };
}

/** The book drawn nearest `x` pixels from the stage's middle along the reading direction while the shelf stands at `position`. */
export function displayAt(x: number, position: number, count: number, size: Pick<DisplaySize, 'pitch'>): number {
  return displayFront(position + x / size.pitch, count);
}

/** The book on the plinth at `position`. */
export function displayFront(position: number, count: number): number {
  return count > 0 ? Math.max(0, Math.min(count - 1, Math.round(position))) : 0;
}

/**
 * The book a move comes to rest on: from `position` moving at `velocity` books a second, the shelf coasts about a fifth
 * of a second's travel and settles on the nearest book, never more than two past where the finger left it, and stops at
 * either end.
 */
export function displaySettle(position: number, velocity: number, count: number): number {
  const coast = Math.max(-2, Math.min(2, velocity * 0.2));
  return displayFront(position + coast, count);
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
