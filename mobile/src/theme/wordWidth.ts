import { typography } from './tokens';

/**
 * How wide words will stand, reckoned from their letters, since a layout is chosen before anything is measured. A letter
 * is taken a little wide, well over for Arabic script, so that a word is never broken by a guess.
 */
const LETTER = 0.6;

/** The width of this many letters at the text size, in points. */
export function lettersWidth(letters: number, fontScale = 1): number {
  return letters * typography.sizes.text * LETTER * fontScale;
}

/** How many letters the longest single word of these texts has: lines break between words, never inside one. */
export function longestWord(texts: readonly string[]): number {
  return Math.max(0, ...texts.flatMap((text) => text.split(/\s+/).map((word) => [...word].length)));
}
