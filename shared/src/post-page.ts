/**
 * A post without a picture as a painted page (art/page-grounds.ts): which page its words stand on and how large they
 * are set. The same post has the same page wherever it is shown, from the whole screen on Home to a tile on a profile.
 */
import { PAGE_GROUNDS, PAGE_GROUND_LOOK, type PageGround } from './art/page-grounds.js';

/** The pages with light ink, which a picture stands on: its captions and buttons are then white, as over any photo. */
const UNDER_PICTURES = PAGE_GROUNDS.filter((g) => PAGE_GROUND_LOOK[g].ink === 'light');

/** The page a post's words stand on, chosen by its id and so always the same; one of those with light ink under pictures. */
export function pageGroundOf(postId: string, { under }: { under?: 'pictures' } = {}): PageGround {
  const grounds = under === 'pictures' ? UNDER_PICTURES : PAGE_GROUNDS;
  let h = 0x811c9dc5;
  for (let i = 0; i < postId.length; i += 1) h = Math.imul(h ^ postId.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return grounds[((h ^ (h >>> 13)) >>> 0) % grounds.length]!;
}

export interface WordsBox {
  title?: string | null;
  text?: string | null;
  width: number;
  height: number;
  /** The largest and smallest size words may be set in. */
  most: number;
  least: number;
}

export interface WordsFit {
  /** The size of the title, or of the text when it stands alone. */
  size: number;
  /** The size of the text under a title. */
  textSize: number;
  titleLines: number;
  /** How many lines of the text fit; fewer than it has when `cut`. */
  textLines: number;
  /** The text goes on past the page. */
  cut: boolean;
}

/** Line height as a share of the size: tight for a title, open for words that are read. */
export const TITLE_LEADING = 1.18;
export const TEXT_LEADING = 1.36;
/** The text's size beside its title's, and the room between them as a share of the title's size. */
const UNDER_TITLE = 0.68;
const TITLE_GAP = 0.45;
/** How wide a letter is on average as a share of its size; Arabic script is narrower. */
const LATIN = 0.55;
const ARABIC = 0.47;

const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F]/;

/** How wide one word is as a share of its size, letter by letter in bold: an average would let the phone break a wide word in two. */
function wordWidth(word: string): number {
  if (ARABIC_LETTER.test(word)) return [...word].length * ARABIC;
  let wide = 0;
  for (const letter of word.normalize('NFD').replace(/\p{M}/gu, '')) {
    if (/[iljI1.,:;!'’|]/.test(letter)) wide += 0.31;
    else if (/[tfr()-]/.test(letter)) wide += 0.42;
    else if (/[mwMW@%]/.test(letter)) wide += 0.92;
    else wide += /\p{Lu}/u.test(letter) ? 0.72 : 0.62;
  }
  return wide;
}

/** How many lines `text` takes at `size` in `width`, broken between words as the phone breaks them; Infinity when a word is too wide. */
export function linesOf(text: string, size: number, width: number): number {
  const letter = size * (ARABIC_LETTER.test(text) ? ARABIC : LATIN);
  const most = Math.max(1, Math.floor(width / letter));
  let lines = 0;
  for (const verse of text.split('\n')) {
    let used = 0;
    lines += 1;
    for (const word of verse.split(/\s+/).filter(Boolean)) {
      const long = [...word].length;
      if (long > most || wordWidth(word) * size > width) return Infinity;
      if (used > 0 && used + 1 + long > most) {
        lines += 1;
        used = long;
      } else used += (used > 0 ? 1 : 0) + long;
    }
  }
  return lines;
}

/** How loud words of this length are set, as a share of the most: a greeting fills the page, a sentence speaks. */
const loudness = (letters: number): number => (letters <= 16 ? 1 : letters <= 40 ? 0.8 : 0.66);
/** From this many line breaks on a text is verse, whose lines are kept whole when they can be. */
const VERSE = 3;

/** The largest setting in which a post's words fit their box; at the smallest, how much of the text still shows. */
export function fitWords({ title, text, width, height, most, least }: WordsBox): WordsFit {
  const head = title?.trim() ?? '';
  const body = text?.trim() ?? '';
  const at = (size: number): { textSize: number; titleLines: number; textLines: number; room: number } => {
    const textSize = head ? Math.max(least, Math.round(size * UNDER_TITLE)) : size;
    const titleLines = head ? linesOf(head, size, width) : 0;
    const taken = head ? titleLines * size * TITLE_LEADING + (body ? size * TITLE_GAP : 0) : 0;
    return { textSize, titleLines, textLines: body ? linesOf(body, textSize, width) : 0, room: Math.floor((height - taken) / (textSize * TEXT_LEADING)) };
  };
  const verses = body.split('\n');
  const longest = verses.length > VERSE ? Math.max(...verses.map((v) => [...v.trim()].length)) : 0;
  const whole = longest > 0 ? width / (longest * (ARABIC_LETTER.test(body) ? ARABIC : LATIN)) / (head ? UNDER_TITLE : 1) : Infinity;
  const start = Math.floor(Math.min(most * loudness([...(head || body)].length), whole > least ? whole : Infinity));
  for (let size = start; size > least; size -= 1) {
    const { textSize, titleLines, textLines, room } = at(size);
    if (Number.isFinite(titleLines) && textLines <= room && (body !== '' || room >= 0)) return { size, textSize, titleLines, textLines, cut: false };
  }
  const { textSize, titleLines, textLines, room } = at(least);
  const lines = Math.max(1, room);
  return { size: least, textSize, titleLines: Math.min(titleLines, 3), textLines: body ? Math.min(textLines, lines) : 0, cut: body !== '' && textLines > lines };
}
