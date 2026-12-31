/**
 * The paper a post's words are written on: ready-made sheets to choose from in one tap, the size words are written in on
 * the sheet, and the paper of a post whose writer chose none, which is always the same for that post.
 */
import { edgeGround } from './art/paper-edge.js';
import { mix } from './art/svg.js';
import {
  PAPER_H, PAPER_SIDE, PAPER_TEXTS, PAPER_W, TYPED_TEXT, isDarkTone, isTypedText, paperColors, paperLay, paperOf, type LetterDecor, type LetterPaper,
} from './letter-paper.js';
import { linesOf } from './post-page.js';
import { writtenInArabic } from './writing-fonts.js';

/** Sheets whose colour, lines, ink and face go together, the first one what a new writer begins on. */
export const READY_PAPERS: readonly LetterPaper[] = [
  { style: 'plain', tone: 'cream', ink: 'charcoal', font: 'typewriter' },
  { style: 'lined', tone: 'cream', ink: 'navy' },
  { style: 'kilim', tone: 'pomegranate', ink: 'charcoal' },
  { style: 'pomegranate', tone: 'white', ink: 'forest', font: 'book' },
  { style: 'mountains', tone: 'night', ink: 'gold', font: 'book' },
  { style: 'tulips', tone: 'sage', ink: 'forest', font: 'hand' },
  { style: 'plain', tone: 'clay', ink: 'charcoal' },
  { style: 'grid', tone: 'white', ink: 'teal', font: 'typewriter' },
  { style: 'mountains', tone: 'forest', ink: 'charcoal' },
  { style: 'dotted', tone: 'sky', ink: 'navy', font: 'hand' },
  { style: 'kilim', tone: 'cream', ink: 'crimson', font: 'book' },
  { style: 'tulips', tone: 'sea', ink: 'charcoal', font: 'hand' },
  { style: 'plain', tone: 'kraft', ink: 'sepia', font: 'typewriter' },
  { style: 'plain', tone: 'forest', ink: 'charcoal', font: 'hand', feel: 'chalk' },
  { style: 'plain', tone: 'cream', ink: 'forest', font: 'book', feel: 'petals' },
  { style: 'plain', tone: 'azure', ink: 'navy', font: 'hand', feel: 'clouds' },
  { style: 'lined', tone: 'white', ink: 'navy', font: 'hand', edge: 'holes' },
  { style: 'plain', tone: 'cream', ink: 'sepia', font: 'typewriter', feel: 'aged', edge: 'torn' },
  { style: 'plain', tone: 'night', ink: 'charcoal', font: 'book', feel: 'flecks' },
  { style: 'plain', tone: 'white', ink: 'charcoal', feel: 'rough', edge: 'taped' },
  { style: 'plain', tone: 'rose', ink: 'plum', font: 'book', feel: 'rough', edge: 'stamp' },
  { style: 'plain', tone: 'sea', ink: 'charcoal', feel: 'linen' },
  { style: 'plain', tone: 'kraft', ink: 'charcoal', font: 'hand', feel: 'fibre', edge: 'torn' },
  { style: 'dotted', tone: 'sage', ink: 'forest', font: 'typewriter', feel: 'fibre', edge: 'holes' },
  { style: 'plain', tone: 'pomegranate', ink: 'charcoal', font: 'book', feel: 'linen', edge: 'stamp' },
];

/** The sheets a post is laid on whose writer chose none. A post keeps its sheet, so this list never changes. */
const LAID_PAPERS = READY_PAPERS.slice(1, 13);

/** The deep sheets a picture is laid on, so what is read over it is white as over any photo. */
const ALBUM: readonly LetterPaper[] = (['night', 'forest', 'pomegranate', 'sea'] as const).map((tone) => ({ style: 'plain', tone, ink: 'charcoal' }));

/** The same one of `list` every time for this id, and each as often. */
function pick<T>(list: readonly T[], id: string): T {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return list[((h ^ (h >>> 13)) >>> 0) % list.length]!;
}

/** The paper of a post: its writer's, or one of the ready-made ones. */
export const paperOfPost = (post: { id: string; decor?: Pick<LetterDecor, 'paper'> | null }): LetterPaper => post.decor?.paper ?? pick(LAID_PAPERS, post.id);

/** The paper a post's pictures are laid on. */
export const albumPaper = (postId: string): LetterPaper => pick(ALBUM, postId);

/** The colour under a sheet that lies on a page as a sheet: its own, in the shade. */
export const underSheet = (paper: LetterPaper): string => (paper.edge ? edgeGround(paper) : mix(paperColors(paper).sheet, '#000000', isDarkTone(paper.tone) ? 0.4 : 0.1));

/** Whether something is drawn, written or stuck on a post's sheet, which then keeps the measure it was written in. */
export const drawnOn = (decor: LetterDecor | null | undefined): decor is LetterDecor =>
  Boolean(decor?.paper) && (decor!.strokes.length > 0 || decor!.notes.length > 0 || Boolean(decor!.photos?.length) || (decor!.stickers ?? []).some((s) => s.on === undefined));

/** The size a letter's words are written in, as large on a phone as the app's own text. */
export const LETTER_TEXT = 50;
/** The sizes a letter's words grow to for somebody who reads everything larger. Larger still, a long word would not fit its line. */
const GROWN_TEXTS = [86, 72, 60] as const;

/** The size of a letter's words where the app's own text stands `grown` times as large as usual. */
export const letterSize = (grown = 1): number => GROWN_TEXTS.find((text) => text <= LETTER_TEXT * grown) ?? LETTER_TEXT;

/** Whether a letter's words keep the size they were written in: a typewriter's do, and those something is drawn beside, so the two stay together. */
export const keepsMeasure = (decor: LetterDecor | null | undefined): boolean => paperOf(decor).text !== undefined || drawnOn(decor);

/** The paper a letter is read on. */
export function paperOfLetter(decor: LetterDecor | null | undefined, grown = 1): LetterPaper {
  const paper = paperOf(decor);
  return keepsMeasure(decor) ? paper : { ...paper, text: letterSize(grown) };
}

/** A letter's paper as it is sent: with the size only where something is drawn beside the words, since each reader reads every other letter in their own. */
export function letterToSend(decor: LetterDecor): LetterDecor {
  const { text, ...paper } = decor.paper;
  const bare = { ...decor, paper };
  return !isTypedText(text) && !drawnOn(decor) ? bare : decor;
}

/** The sheet a post is read on: as it was written where something is drawn on it, else with its words as large as suits them. */
export function sheetOfPost(post: { id: string; decor?: LetterDecor | null }, words: string, wide = 1): LetterDecor {
  if (drawnOn(post.decor)) return post.decor;
  const paper = paperOfPost(post);
  return { paper: { ...paper, text: paperText(words, paper, wide) }, strokes: [], notes: [] };
}

/** Whether two papers look the same, whatever size is written on them. */
export const samePaper = (a: LetterPaper, b: LetterPaper): boolean => a.style === b.style && a.tone === b.tone && a.ink === b.ink && (a.font ?? 'clean') === (b.font ?? 'clean') && a.feel === b.feel && a.edge === b.edge;

/** How far down the sheet words may reach before they are written smaller, in page units: what shows over a keyboard. */
const EASY_DEEP = 620;

/** What of a paper decides where its words go. */
type Sheet = Pick<LetterPaper, 'style' | 'edge' | 'font'>;

/** The one size a typewriter writes these words in. */
export const typedText = (words: string): number => (writtenInArabic(words) ? TYPED_TEXT.arabic : TYPED_TEXT.latin);

/** The largest size at which these words stay within `deep`. `wide` is how wide their face runs beside the app's own. */
function largest(sizes: readonly number[], words: string, sheet: Sheet, wide: number, deep: number): number {
  const width = (PAPER_W - 2 * PAPER_SIDE) / wide;
  return sizes.find((text) => linesOf(words, text, width) * paperLay({ ...sheet, text }).rule <= deep) ?? PAPER_TEXTS[PAPER_TEXTS.length - 1]!;
}

/** The size words are written in: the largest at which they stay on the upper half of the sheet. */
export const paperText = (words: string, sheet: Sheet, wide = 1): number =>
  sheet.font === 'typewriter' ? typedText(words) : largest(PAPER_TEXTS, words, sheet, wide, EASY_DEEP);

/**
 * The size words keep while something is drawn beside them, so the two stay together: the one they had, smaller only
 * where they would run off the first page. A sheet from before sizes keeps a letter's.
 */
export function heldText(had: number | undefined, words: string, sheet: Sheet, wide = 1): number | undefined {
  if (had === undefined) return undefined;
  if (isTypedText(had) && sheet.font === 'typewriter') return typedText(words);
  const { top, foot } = paperLay({ style: sheet.style, edge: sheet.edge });
  return largest(PAPER_TEXTS.filter((text) => text <= had), words, sheet, wide, PAPER_H - top - foot);
}
