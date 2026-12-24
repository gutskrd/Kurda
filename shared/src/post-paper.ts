/**
 * The paper a post's words are written on: ready-made sheets to choose from in one tap, the size words are written in on
 * the sheet, and the paper of a post whose writer chose none, which is always the same for that post.
 */
import { mix } from './art/svg.js';
import { PAPER_H, PAPER_SIDE, PAPER_TEXTS, PAPER_W, isDarkTone, paperColors, paperLay, type LetterDecor, type LetterPaper, type PaperStyle } from './letter-paper.js';
import { linesOf } from './post-page.js';

/** Sheets whose colour, lines, ink and face go together, the first one what a new writer begins on. */
export const READY_PAPERS: readonly LetterPaper[] = [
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
];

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
export const paperOfPost = (post: { id: string; decor?: Pick<LetterDecor, 'paper'> | null }): LetterPaper => post.decor?.paper ?? pick(READY_PAPERS, post.id);

/** The paper a post's pictures are laid on. */
export const albumPaper = (postId: string): LetterPaper => pick(ALBUM, postId);

/** The colour under a sheet that lies on a page as a sheet: its own, in the shade. */
export const underSheet = (paper: LetterPaper): string => mix(paperColors(paper).sheet, '#000000', isDarkTone(paper.tone) ? 0.4 : 0.1);

/** Whether something is drawn, written or stuck on a post's sheet, which then keeps the measure it was written in. */
export const drawnOn = (decor: LetterDecor | null | undefined): decor is LetterDecor =>
  Boolean(decor?.paper) && (decor!.strokes.length > 0 || decor!.notes.length > 0 || (decor!.stickers ?? []).some((s) => s.on === undefined));

/** The sheet a post is read on: as it was written where something is drawn on it, else with its words as large as suits them. */
export function sheetOfPost(post: { id: string; decor?: LetterDecor | null }, words: string, wide = 1): LetterDecor {
  if (drawnOn(post.decor)) return post.decor;
  const paper = paperOfPost(post);
  return { paper: { ...paper, text: paperText(words, paper.style, wide) }, strokes: [], notes: [] };
}

/** Whether two papers look the same, whatever size is written on them. */
export const samePaper = (a: LetterPaper, b: LetterPaper): boolean => a.style === b.style && a.tone === b.tone && a.ink === b.ink && (a.font ?? 'clean') === (b.font ?? 'clean');

/** How far down the sheet words may reach before they are written smaller, in page units: what shows over a keyboard. */
const EASY_DEEP = 620;

/** The largest size at which these words stay within `deep`. `wide` is how wide their face runs beside the app's own. */
function largest(sizes: readonly number[], words: string, style: PaperStyle, wide: number, deep: number): number {
  const width = (PAPER_W - 2 * PAPER_SIDE) / wide;
  return sizes.find((text) => linesOf(words, text, width) * paperLay({ style, text }).rule <= deep) ?? PAPER_TEXTS[PAPER_TEXTS.length - 1]!;
}

/** The size words are written in: the largest at which they stay on the upper half of the sheet. */
export const paperText = (words: string, style: PaperStyle, wide = 1): number => largest(PAPER_TEXTS, words, style, wide, EASY_DEEP);

/**
 * The size words keep while something is drawn beside them, so the two stay together: the one they had, smaller only
 * where they would run off the first page. A sheet from before sizes keeps a letter's.
 */
export function heldText(had: number | undefined, words: string, style: PaperStyle, wide = 1): number | undefined {
  if (had === undefined) return undefined;
  const { top, foot } = paperLay({ style });
  return largest(PAPER_TEXTS.filter((text) => text <= had), words, style, wide, PAPER_H - top - foot);
}
