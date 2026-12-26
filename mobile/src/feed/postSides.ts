import { DEFAULT_WRITING_FONT, TEXT_LEADING, fitWords, paperPrintRoom, postSides, type LetterPaper, type PostSides, type RojCorner, type WordsFit } from '@kurda/shared';
import { sidesFrame, type SidesFrame } from '../sides/frame';
import { spacing } from '../theme/tokens';
import { mostOnPage, wideOnPage } from '../writing/setting';
import { feedImages, type FeedItem } from './types';

/**
 * A post with two sides, its pictures and its words on a sheet of paper (shared post-composer.ts `PostSides`), as rules
 * without a screen behind them: how large the small side is and where it may stand, and how the words are set clear of
 * it. The same rules lay out a whole page of Home and a card on the post's own page; PostSides.tsx draws by them.
 */

/** The small side's width as a share of the frame's, kept where words on it can be read and it hides little. */
const SHARE = 0.28;
const LEAST = 92;
const MOST = 150;
/** As tall as a phone's photo held upright. */
const TALL = 4 / 3;
const ROUND = 0.16;
const EDGE = 3;
/** Between the small side and the words beside it. */
const APART = spacing.md;

/** The two sides a post on the wall shows, or null for one that is shown as any other. */
export const sidesOf = (item: Pick<FeedItem, 'decor' | 'images' | 'imageUrl' | 'imageAlt' | 'title' | 'excerpt'>): PostSides | null =>
  postSides({ decor: item.decor, pictures: feedImages(item).length, words: item.title || item.excerpt });

/** Whether the words are the large side, for somebody who has `turned` the two or left them as they were written. */
export const wordsLarge = (sides: Pick<PostSides, 'front'>, turned: boolean): boolean => (sides.front === 'words') !== turned;

export interface PostSidesLayout {
  frame: SidesFrame;
  /** Corners it may not stand in, since buttons are there. */
  shut: readonly RojCorner[];
  /** Where it stands until somebody moves it: at the top, on the side reading starts from. */
  first: RojCorner;
}

/** What lies over the frame's top and foot: the header above, the writer's name below. */
export interface SidesRoom {
  top: number;
  bottom: number;
}

export function layOutSides({
  width,
  height,
  room,
  inset,
  rtl,
  railTop,
  share,
}: {
  width: number;
  height: number;
  room: SidesRoom;
  inset: number;
  rtl: boolean;
  /** Where the buttons at the reading end begin, when there are any. */
  railTop?: number;
  /** The small side's share of the width in a picture of the page, where nobody reads it. */
  share?: number;
}): PostSidesLayout {
  const wide = Math.round(share ? width * share : Math.max(LEAST, Math.min(MOST, width * SHARE)));
  const tall = Math.round(wide * TALL);
  const [top, foot] = [room.top, height - room.bottom - tall];
  const [left, right] = [inset, width - inset - wide];
  const end = rtl ? 'left' : 'right';
  const under = top + tall + APART;
  const shut: RojCorner[] = railTop === undefined ? [] : railTop < under ? [`bottom-${end}`, `top-${end}`] : [`bottom-${end}`];
  return {
    frame: sidesFrame({
      width,
      height,
      small: { width: wide, height: tall, radius: Math.round(wide * ROUND), edge: share ? 1.5 : EDGE },
      spots: { 'top-left': { x: left, y: top }, 'top-right': { x: right, y: top }, 'bottom-left': { x: left, y: foot }, 'bottom-right': { x: right, y: foot } },
    }),
    shut,
    first: rtl ? 'top-right' : 'top-left',
  };
}

export interface WordsBeside {
  fit: WordsFit;
  /** The words' own room, which is as high under the small side as over it, so they keep their size wherever it goes. */
  height: number;
  /** The middle of that room down the frame, with the small side at the top and at the foot. */
  under: number;
  over: number;
}

/** The words set beside the small side, clear of what is printed on their paper. */
export function setBeside({
  frame,
  room,
  paper,
  bed,
  title,
  text,
  width,
  most,
  least,
}: {
  frame: SidesFrame;
  room: SidesRoom;
  paper: LetterPaper;
  /** What lies over the page's foot. */
  bed: number;
  title?: string | null;
  text?: string | null;
  /** How wide the words may run. */
  width: number;
  most: number;
  least: number;
}): WordsBeside {
  const { small, spots } = frame;
  const print = paperPrintRoom(paper, frame.width);
  const apart = Math.min(APART, small.height * 0.12);
  const under = { from: spots['top-left'].y + small.height + apart, to: frame.height - Math.max(room.bottom, bed + print.foot) };
  const over = { from: room.top + print.head, to: spots['bottom-left'].y - apart };
  const height = Math.max(least * TEXT_LEADING, Math.min(under.to - under.from, over.to - over.from));
  return {
    fit: fitWords({ title, text, width: width / wideOnPage(paper.font ?? DEFAULT_WRITING_FONT, title || text || ''), height, most: mostOnPage(paper.font ?? DEFAULT_WRITING_FONT, most, width), least }),
    height,
    under: (under.from + under.to) / 2,
    over: (over.from + over.to) / 2,
  };
}
