import {
  DECOR_BYTES_MAX,
  DECOR_POINTS_MAX,
  DECOR_STROKES_MAX,
  DRAWN_PAGES_MAX,
  NOTE_TURN_MAX,
  PAPER_H,
  PAPER_PAGES,
  PAPER_RULE,
  PAPER_TOP,
  PAPER_W,
  decorBytes,
  paperPages,
  type LetterDecor,
  type LetterPaper,
  type PaperNote,
  type PaperSticker,
  type PaperStroke,
} from '@kurda/shared';

/**
 * The phone's arithmetic for a sheet of letter paper (shared letter-paper.ts defines the sheet and its limits): the room
 * left for drawing, writing position, sheet length, and note placement. Drawing itself is draw/drawKit.ts.
 * Everything is in page units (shared PAPER_W wide), so the sheet is the same page on every phone.
 */

/**
 * Approximate bytes per point in the sent JSON (shared DECOR_BYTES_MAX): two numbers to a tenth, their commas, and
 * how hard it was pressed. Slightly generous, so the drawing reads as full before the server would refuse it.
 */
const BYTES_A_POINT = 13;
/** Bytes kept free of drawing for the paper and the notes. */
const BYTES_KEPT = 2048;

/** The total points in the strokes (a point is two numbers). */
function pointsIn(strokes: readonly PaperStroke[]): number {
  return strokes.reduce((n, s) => n + s.points.length / 2, 0);
}

/** How many more strokes a letter, or a post over all its pages, can take. */
export const strokesLeft = (decor: LetterDecor): number =>
  Math.max(0, DECOR_STROKES_MAX - paperPages(decor).reduce((n, page) => n + page.strokes.length, 0));

/**
 * How many more points can go on one page of this letter or post: the lower of the point limit (DECOR_POINTS_MAX) and the
 * size limit (DECOR_BYTES_MAX), both over every page, and none once the stroke limit is reached or as many other pages
 * are drawn on as may be.
 */
export function pointsLeft(decor: LetterDecor, page = 0): number {
  const pages = paperPages(decor);
  const drawn = pages.filter((other, i) => i !== page && other.strokes.length > 0).length;
  if (strokesLeft(decor) === 0 || drawn >= DRAWN_PAGES_MAX) return 0;
  const byCount = DECOR_POINTS_MAX - pages.reduce((n, each) => n + pointsIn(each.strokes), 0);
  const bySize = Math.floor((DECOR_BYTES_MAX - BYTES_KEPT - decorBytes(decor)) / BYTES_A_POINT);
  return Math.max(0, Math.min(byCount, bySize));
}

/** How far down a drawing or note may go: a long letter has a second page, and no more. */
export const DRAWING_DEEPEST = PAPER_H * PAPER_PAGES;

/** A point clamped to the sheet (and the drawable pages) and rounded to whole page units, as the server keeps them. */
function onSheet(x: number, y: number, length: number): [number, number] {
  'worklet';
  return [Math.round(Math.max(0, Math.min(PAPER_W, x))), Math.round(Math.max(0, Math.min(length, DRAWING_DEEPEST, y)))];
}

/**
 * The sheet's page count: two once the writing (`writing`, its depth in page units with the room under it), a drawing, a
 * note or a sticker reaches past the first. Longer writing adds pages one at a time, though only the first two may be drawn on.
 */
export function pagesFor(writing: number, strokes: readonly PaperStroke[], notes: readonly PaperNote[], stickers: readonly PaperSticker[] = []): number {
  const byWriting = Math.ceil(writing / PAPER_H);
  return Math.max(1, byWriting, Math.min(PAPER_PAGES, Math.ceil(deepestOf(strokes, notes, stickers) / PAPER_H)));
}

/** How far down the sheet anything drawn, noted or stuck reaches. */
function deepestOf(strokes: readonly PaperStroke[], notes: readonly PaperNote[], stickers: readonly PaperSticker[]): number {
  let deepest = 0;
  for (const s of strokes) for (let i = 1; i < s.points.length; i += 2) deepest = Math.max(deepest, s.points[i]!);
  for (const n of notes) deepest = Math.max(deepest, n.y);
  for (const k of stickers) if (k.on === undefined) deepest = Math.max(deepest, k.y);
  return deepest;
}

/** A paper without the size its last words were set in: what is kept of it for the next. */
export const unsized = ({ text: _text, ...paper }: LetterPaper): LetterPaper => paper;

/** The least a short sheet is, a third of a page. */
export const SHORTEST_SHEET = Math.round(PAPER_H / 3);

/** The sheet's length in page units: whole pages, or as far as what is on it reaches where a `short` sheet is wanted and half a page holds it. */
export function sheetLength(
  writing: number,
  { strokes, notes, stickers = [], short }: { strokes: readonly PaperStroke[]; notes: readonly PaperNote[]; stickers?: readonly PaperSticker[]; short: boolean },
): number {
  const reached = Math.ceil(Math.max(SHORTEST_SHEET, writing, deepestOf(strokes, notes, stickers)));
  if (short && reached <= PAPER_H / 2) return reached;
  return pagesFor(writing, strokes, notes, stickers) * PAPER_H;
}

/** A note's maximum width before it wraps, in page units. */
export const NOTE_WIDTH = 640;
/** How far one press turns a note, in degrees. */
const NOTE_TURN_STEP = 5;

/** Where a new note goes unless placed by hand: under the writing, toward the line's end, each a little lower, never off the sheet. */
export function placeForNote(notes: readonly PaperNote[], writing: number, length: number): { x: number; y: number } {
  const under = Math.max(PAPER_TOP + PAPER_RULE, writing + PAPER_RULE * 1.5) + notes.length * PAPER_RULE * 1.5;
  return { x: Math.round(PAPER_W * 0.6), y: Math.round(Math.max(PAPER_RULE, Math.min(length - PAPER_RULE * 2, under))) };
}

/** A note moved to (x, y), its centre kept on the sheet. */
export function moveNote(note: PaperNote, x: number, y: number, length: number): PaperNote {
  const [nx, ny] = onSheet(x, y, length);
  return { ...note, x: nx, y: ny };
}

/** A note turned a step one way (1) or the other (-1), within its limit. */
export function turnNote(note: PaperNote, way: 1 | -1): PaperNote {
  return { ...note, turn: Math.max(-NOTE_TURN_MAX, Math.min(NOTE_TURN_MAX, note.turn + way * NOTE_TURN_STEP)) };
}
