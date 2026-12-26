import { DEFAULT_WRITING_FONT, isRtlText, type WritingFont } from '@kurda/shared';

/**
 * How much room a face takes beside the app's own, for words that are set to a box before they are drawn (shared
 * `fitWords` counts with the app's face).
 */

/** How wide a face's letters are beside the ones `fitWords` counts with, in Latin and in Arabic script. */
const WIDE: Readonly<Record<WritingFont, readonly [latin: number, arabic: number]>> = { clean: [1, 1.13], typewriter: [1.02, 0.88], hand: [0.9, 0.84], book: [0.98, 0.84] };

/** The share a face's letters take of a line, for the script of these words. */
export const wideOf = (font: WritingFont, text: string): number => WIDE[font][isRtlText(text) ? 1 : 0];

/** The largest words are set on a page `width` wide: a typewriter's stay near the size it types in, however few they are. */
export const mostOnPage = (font: WritingFont, most: number, width: number): number => (font === 'typewriter' ? Math.min(most, Math.max(TYPED_LEAST, Math.round(width * TYPED_SHARE))) : most);
const TYPED_SHARE = 0.066;
const TYPED_LEAST = 20;

/** The same on a painted page, where the app's own face is set at one size for both scripts. */
export const wideOnPage = (font: WritingFont, text: string): number => (font === DEFAULT_WRITING_FONT ? 1 : wideOf(font, text));
