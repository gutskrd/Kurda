import { linesOf } from '@kurda/shared';
import { feedImages, type FeedItem } from '../types';
import { sidesOf } from '../postSides';
import { fitted, spacing, typography } from '../../theme/tokens';

/**
 * Where the cards of the Community grid stand, reckoned before anything is drawn: two columns, read left and right in
 * turn, in blocks of six whose columns end level. Knowing every height, the list can go straight to a card, and nothing
 * moves as pictures arrive. A card turned down leaves its block, and only the cards of that block close up.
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
/** How low and how tall levelling a block may make a card, to its width: words and a poll's answers keep the room they need. */
const LOWEST = { picture: 0.5, words: 0.92, poll: 1.2 };
const TALLEST = 1.6;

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

const lowestOf = (item: FeedItem): number => (item.poll ? LOWEST.poll : feedImages(item).length === 0 || sidesOf(item)?.front === 'words' ? LOWEST.words : LOWEST.picture);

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

/**
 * Which column each card still in a block stands in: the one it had, so it does not jump across, unless that leaves one
 * column two cards longer or the first one empty; then they are dealt out again in turn.
 */
function columnsOf<Item>(all: readonly Item[], out: (item: Item) => boolean, columns: 1 | 2): { column: Map<Item, number>; lone: boolean } {
  const kept = all.flatMap((item, i) => (out(item) ? [] : [{ item, column: i % columns }]));
  const first = kept.filter((c) => c.column === 0).length;
  const uneven = columns === 2 && (Math.abs(kept.length - 2 * first) > 1 || (first === 0 && kept.length > 0));
  return { column: new Map(kept.map(({ item, column }, i) => [item, uneven ? i % columns : column])), lone: kept.length === 1 && all.length > 1 };
}

/** An amount shared out evenly over places with only so much room each; what one has no room for goes to the others. */
function spread(amount: number, rooms: readonly number[]): number[] {
  const shares = rooms.map(() => 0);
  let left = amount;
  for (let open = rooms.map((_, i) => i).filter((i) => rooms[i]! > 0); left > 0.5 && open.length > 0; open = open.filter((i) => shares[i]! < rooms[i]!)) {
    const each = left / open.length;
    for (const i of open) {
      const more = Math.min(each, rooms[i]! - shares[i]!);
      shares[i]! += more;
      left -= more;
    }
  }
  return shares;
}

export function layOut<Item extends { key: string; post: FeedItem }>(
  items: readonly Item[],
  { width, columns, letters, rtl, out = () => false }: { width: number; columns: 1 | 2; letters: number; rtl: boolean; out?: (item: Item) => boolean },
): Block<Item>[] {
  const wide = Math.floor((width - 2 * EDGE - (columns - 1) * BETWEEN) / columns);
  const blocks: Block<Item>[] = [];
  let top = 0;
  for (let at = 0; at < items.length; at += BLOCK) {
    const all = items.slice(at, at + BLOCK);
    const full = all.length === BLOCK;
    const { column, lone } = columnsOf(all, out, columns);
    const across = lone && full ? columns * wide + (columns - 1) * BETWEEN : wide;
    const cards = [...column].map(([item, stands]) => {
      const words = wordsUnder(item.post);
      const lines = words ? Math.min(TITLE_LINES, linesOf(words, TITLE * letters, across)) : 0;
      const shape = across > wide ? Math.min(shapeOf(item.post), WIDE) : shapeOf(item.post);
      return { item, column: stands, picture: Math.round(across * shape), lines, foot: footOf(lines, letters) };
    });
    const tall = (column: number): number => cards.filter((c) => c.column === column).reduce((sum, c) => sum + c.picture + c.foot + UNDER, 0);
    if (columns === 2 && full && cards.length > 1) {
      // Both columns end level: every card gives a share, the longer column's as far as they can, the other's the rest.
      const longer = cards.filter((c) => c.column === (tall(0) >= tall(1) ? 0 : 1));
      const shorter = cards.filter((c) => !longer.includes(c));
      const over = Math.abs(tall(0) - tall(1));
      const given = spread((over * longer.length) / cards.length, longer.map((c) => c.picture - lowestOf(c.item.post) * wide));
      const taken = spread(over - given.reduce((sum, one) => sum + one, 0), shorter.map((c) => TALLEST * wide - c.picture));
      longer.forEach((card, i) => (card.picture -= given[i]!));
      shorter.forEach((card, i) => (card.picture += taken[i]!));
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
        return { item, x: across > wide ? EDGE : EDGE + side * (wide + BETWEEN), y, width: across, picture, lines };
      }),
    });
    top += height;
  }
  return blocks;
}
