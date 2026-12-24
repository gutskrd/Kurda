import { ROJ_H, ROJ_W, TEXT_LEADING, fitWords, isRtlText, linesOf, type RojCorner, type RojGround, type WritingFont } from '@kurda/shared';
import { ARABIC } from '../theme/Text';
import { SMALL, smallAt } from './stage';

/**
 * How a page of words, a photo's other side, is set, as rules without a screen behind them: how large the words are, where
 * they stand clear of the photo in its corner, and how far the painting behind them moves so that its sun, its moon or its
 * pot of basil is not under them. All in the frame's units; RojPage.tsx draws by it.
 */

/** The largest letters, and the smallest that are still read easily. */
const MOST = 150;
const LEAST = 34;
/** The room words have down the frame: clear of the names above and the answer below. */
const TOP = 286;
const BOTTOM = 1492;
/** The room left between the words and the photo in its corner. */
const APART = 46;
/** Under a photo in a corner at the top, and over one at the foot, there is the same room, so words keep their size wherever it goes. */
const UNDER = smallAt('top-left').y + SMALL.height + APART;
const OVER = smallAt('bottom-left').y - APART;
const PHOTO_ROOM = Math.min(BOTTOM - UNDER, OVER - TOP);
/** Few words stand here, a little over the middle of the frame, wherever the photo is. */
const MIDDLE = 850;
/** From this many letters on, words are read as lines from one side rather than looked at as one shape. */
const READ_FROM = 90;

/** How wide a face's letters are beside the ones `fitWords` counts with, in Latin and in Arabic script. */
const WIDE: Readonly<Record<WritingFont, readonly [latin: number, arabic: number]>> = { clean: [1, 1.13], typewriter: [1.02, 0.88], hand: [0.9, 0.84], book: [0.98, 0.84] };

/** Line height beside the letters' size: open for many small words, tighter the larger they are. */
const leadingOf = (size: number): number => TEXT_LEADING - 0.18 * Math.max(0, Math.min(1, (size - 54) / (MOST - 54)));
/** On the small page, where every line counts. */
const SMALL_LEADING = 1.26;

/** Words are centred like a poster until there are enough of them to read. */
export const isCentred = (text: string): boolean => [...text].length < READ_FROM;

export interface Setting {
  /** The letters' size and the height of a line. */
  size: number;
  leading: number;
  /** About how many lines that takes. */
  lines: number;
  /** There are more words than the room holds, so the last line ends in dots. */
  cut: boolean;
}

export interface Box {
  width: number;
  height: number;
  /** The largest and smallest size words may have in it. */
  most: number;
  least: number;
}

/** The largest `text` can be set in `font` in a box, in the box's own unit, with lines as high as `leading` makes them for a size. */
export function setIn(text: string, font: WritingFont, { width, height, most, least }: Box, leading: (size: number) => number): Setting {
  const rtl = isRtlText(text);
  // The app's own face draws Arabic script larger than its size says, and every face of it needs more room between its lines.
  const tall = rtl ? ARABIC.size : 1;
  const open = (TEXT_LEADING / Math.max(leading(least), leading(most))) / tall;
  const { size, textLines, cut } = fitWords({ text, width: width / WIDE[font][rtl ? 1 : 0], height: height * open, most, least });
  return { size, leading: size * leading(size) * tall, lines: textLines, cut };
}

/** The painting's own quiet part down the frame, how far in from each side it begins, and what its top and foot go on in where it was moved. */
const PAINTING: Readonly<Record<RojGround, { quiet: readonly [from: number, to: number]; side: number; above: string; below: string }>> = {
  meadow: { quiet: [520, 1440], side: 84, above: '#8CC0A0', below: '#30663F' },
  dawn: { quiet: [0, 1084], side: 84, above: '#C4533D', below: '#4F2022' },
  tea: { quiet: [266, 1512], side: 84, above: '#3F7A6B', below: '#3F7A6B' },
  clay: { quiet: [420, 1166], side: 164, above: '#CFAC7A', below: '#B98F5C' },
  sky: { quiet: [410, ROJ_H], side: 84, above: '#93C5DC', below: '#F4FAFC' },
  night: { quiet: [470, 1452], side: 84, above: '#0F2730', below: '#10292E' },
};
/** Where the painting's quiet part begins. */
export const quietFrom = (ground: RojGround): number => PAINTING[ground].quiet[0];
/** What the painting's top and foot go on in. */
export const beyond = (ground: RojGround): { above: string; below: string } => PAINTING[ground];

/** How far the painting is moved so that words from `top` to `bottom` stand on its quiet part; as little as it takes. */
export function madeWay(ground: RojGround, top: number, bottom: number): number {
  const [from, to] = PAINTING[ground].quiet;
  if (bottom > to) return Math.round(bottom - to);
  return top < from ? Math.round(top - from) : 0;
}

/**
 * The same while the page is written over the whole screen. Where the keyboard leaves the words no room under the sun or
 * the moon, it is moved out of sight, so half of it is never left behind a button.
 */
export function whileWriting(ground: RojGround, top: number, bottom: number): number {
  const way = madeWay(ground, top, bottom);
  return way < 0 ? -quietFrom(ground) : way;
}

/** Where words stand and how far the painting is moved for them. */
export interface Stand {
  /** The middle of the words, down the frame. */
  middle: number;
  painting: number;
}

export interface PageSetting extends Setting {
  /** In from each side. */
  side: number;
  /** With the photo in a corner at the top, and in one at the foot. */
  under: Stand;
  over: Stand;
}

const AIR = 30;

/**
 * A page as it fills the frame, with the photo small in a corner or alone. How many lines the words take is an estimate,
 * since each phone draws Arabic script in its own letters; `tall` is the height they turned out to have, once it is known.
 */
export function setPage({ text, ground, font }: { text: string; ground: RojGround; font: WritingFont }, photo: boolean, tall?: number): PageSetting {
  const { side } = PAINTING[ground];
  const below = photo ? UNDER : TOP;
  const above = photo ? OVER : BOTTOM;
  const set = setIn(text, font, { width: ROJ_W - 2 * side, height: photo ? PHOTO_ROOM : BOTTOM - TOP, most: MOST, least: LEAST }, leadingOf);
  const half = (tall ?? set.lines * set.leading) / 2;
  const at = (middle: number): Stand => ({ middle: Math.round(middle), painting: madeWay(ground, middle - half - AIR, middle + half + AIR) });
  return { ...set, side, under: at(Math.max(MIDDLE, below + half)), over: at(Math.min(MIDDLE, above - half)) };
}

/**
 * The words as they are written, in points, `scale` of them to one unit of the frame: as large as on the page and as wide,
 * so their lines end where they will end, or smaller where the keyboard leaves less room, down to `least`.
 */
export function setWriting(page: { text: string; ground: RojGround; font: WritingFont }, room: { width: number; height: number }, scale: number, least: number): Setting & { width: number } {
  const width = Math.min(room.width / scale, ROJ_W - 2 * PAINTING[page.ground].side);
  const set = setIn(page.text, page.font, { width, height: Math.min(room.height / scale, PHOTO_ROOM), most: MOST, least: least / scale }, leadingOf);
  return { ...set, width: width * scale, size: set.size * scale, leading: set.leading * scale };
}

/** Whether the photo stands at the top, with the words under it. */
export const isUnder = (corner: RojCorner | null): boolean => corner === null || corner.startsWith('top');

/**
 * The small page is set anew rather than shrunk: its first words large enough to read, on the part of the painting that
 * looks well this small, its foot. `zoom` is how large the painting is drawn beside the frame's, and `foot` and `middle`
 * the place in it that stands at the small page's own foot and middle.
 */
export const SMALL_PAGE: Readonly<Record<RojGround, { zoom: number; foot: number; middle: number }>> = {
  meadow: { zoom: 0.42, foot: 1700, middle: 500 },
  dawn: { zoom: 0.29, foot: 1400, middle: 500 },
  tea: { zoom: 0.3, foot: 1764, middle: 500 },
  clay: { zoom: 0.31, foot: 1474, middle: 520 },
  sky: { zoom: 0.42, foot: 1716, middle: 500 },
  night: { zoom: 0.42, foot: 1664, middle: 640 },
};
/** The words' room on it: over the painting's foot, for five lines. */
export const SMALL_ROOM = { side: 20, top: 18, height: 268 } as const;
const SMALL_MOST = 64;
/** The smallest it is set in, unless a word is too long for that. */
const SMALL_LEAST = [40, 34, 29, 25] as const;

/** The small page's words and how they are set. Where there are more than it holds, they run on past their line breaks, so the first of them fill it. */
export function setSmall(text: string, font: WritingFont): Setting & { text: string } {
  const width = SMALL.width - 2 * SMALL.edge - 2 * SMALL_ROOM.side;
  const wide = width / WIDE[font][isRtlText(text) ? 1 : 0];
  const least = SMALL_LEAST.find((size) => Number.isFinite(linesOf(text, size, wide))) ?? SMALL_LEAST[SMALL_LEAST.length - 1]!;
  const set = (words: string): Setting & { text: string } => ({ text: words, ...setIn(words, font, { width, height: SMALL_ROOM.height, most: SMALL_MOST, least }, () => SMALL_LEADING) });
  const kept = set(text);
  return kept.cut ? set(text.replace(/\s*\n\s*/g, ' ')) : kept;
}
