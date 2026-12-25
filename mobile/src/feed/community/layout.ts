import { linesOf } from '@kurda/shared';
import { feedImages, type FeedItem } from '../types';
import { sidesOf } from '../postSides';
import { fitted, spacing, typography } from '../../theme/tokens';

/**
 * Where the cards of the Community grid stand, reckoned before anything is drawn: two columns, read left and right in
 * turn, in blocks of six whose columns end level. Knowing every height, the list can go straight to a card, and nothing
 * moves as pictures arrive.
 */

/** The cards one row of the list holds. */
export const BLOCK = 6;
/** From the page's edge, between the columns, and between a card and the next under it. */
export const EDGE = spacing.ms;
export const BETWEEN = spacing.sm;
export const UNDER = spacing.md;

/** Under a picture: up to two lines of its words, then who shared it. */
export const TITLE = fitted(typography.sizes.text, 0.88);
export const TITLE_LINE = 20;
export const TITLE_ABOVE = 6;
export const BYLINE = 24;
export const BYLINE_ABOVE = 6;
const TITLE_LINES = 2;

/** Height to width of a card's picture. */
const TALL = 4 / 3;
const SQUARE = 1;
const WIDE = 3 / 4;
/** Words up to this long read well on a square sheet. */
const SHORT_WORDS = 60;

/** What is printed under a card's picture; a sheet of paper says its own words. */
export function wordsUnder(item: FeedItem): string | null {
  if (feedImages(item).length === 0 || sidesOf(item)?.front === 'words') return null;
  return (item.title || item.excerpt)?.trim() || null;
}

/** The shape of a card's picture: near the picture's own, and for words as tall as they need, with room for a poll's answers. */
export function shapeOf(item: FeedItem): number {
  const picture = feedImages(item)[0];
  if (item.poll) return TALL;
  if (!picture || sidesOf(item)?.front === 'words') return [item.title, item.excerpt].filter(Boolean).join(' ').length <= SHORT_WORDS ? SQUARE : TALL;
  if (!picture.width || !picture.height) return SQUARE;
  const own = picture.height / picture.width;
  return own >= 1.15 ? TALL : own >= 0.87 ? SQUARE : WIDE;
}

export interface Placed<Item> {
  item: Item;
  x: number;
  /** From the top of its block. */
  y: number;
  width: number;
  /** The picture's height, and how many lines of words stand under it. */
  picture: number;
  lines: number;
}

export interface Block<Item> {
  key: string;
  /** From the top of the first block. */
  top: number;
  height: number;
  cards: Placed<Item>[];
}

/** The height of what stands under a picture, at the size the reader's phone sets its letters. */
export const footOf = (lines: number, letters: number): number =>
  Math.round((lines > 0 ? TITLE_ABOVE + lines * TITLE_LINE * letters : 0) + BYLINE_ABOVE + Math.max(BYLINE, BYLINE * letters));

export function layOut<Item extends { key: string; post: FeedItem }>(
  items: readonly Item[],
  { width, columns, letters, rtl }: { width: number; columns: 1 | 2; letters: number; rtl: boolean },
): Block<Item>[] {
  const wide = Math.floor((width - 2 * EDGE - (columns - 1) * BETWEEN) / columns);
  const blocks: Block<Item>[] = [];
  let top = 0;
  for (let at = 0; at < items.length; at += BLOCK) {
    const cards = items.slice(at, at + BLOCK).map((item, i) => {
      const words = wordsUnder(item.post);
      const lines = words ? Math.min(TITLE_LINES, linesOf(words, TITLE * letters, wide)) : 0;
      return { item, column: i % columns, picture: Math.round(wide * shapeOf(item.post)), lines, foot: footOf(lines, letters) };
    });
    const tall = (column: number): number => cards.filter((c) => c.column === column).reduce((sum, c) => sum + c.picture + c.foot + UNDER, 0);
    if (columns === 2 && cards.length === BLOCK) {
      // Both columns end level: half of what one is longer by is taken from its pictures and half given to the other's.
      const share = (tall(0) - tall(1)) / BLOCK;
      for (const card of cards) card.picture -= card.column === 0 ? share : -share;
    }
    const height = Math.max(tall(0), columns === 2 ? tall(1) : 0);
    const down = [0, 0];
    blocks.push({
      key: `block:${at}`,
      top,
      height,
      cards: cards.map(({ item, column, picture, lines, foot }) => {
        const y = down[column]!;
        down[column]! += picture + foot + UNDER;
        const side = rtl ? columns - 1 - column : column;
        return { item, x: EDGE + side * (wide + BETWEEN), y, width: wide, picture, lines };
      }),
    });
    top += height;
  }
  return blocks;
}
