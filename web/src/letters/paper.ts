import {
  DECOR_BYTES_MAX,
  DECOR_POINTS_MAX,
  DECOR_STROKES_MAX,
  DEFAULT_PAPER,
  NOTE_MAX,
  NOTE_TURN_MAX,
  NOTES_MAX,
  PAPER_H,
  PAPER_PAGES,
  PAPER_W,
  STICKERS_MAX,
  STROKE_WIDTHS,
  decorBytes,
  type DecorProblem,
  type DrawTool,
  type LetterDecor,
  type LetterPaper,
  type PaperNote,
  type PaperSticker,
  type PaperStroke,
} from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import { lastAnswer, remember } from '../lib/apiMemory';

/**
 * The composer's paper state and arithmetic: pointer positions, remaining drawing capacity, and new note placement.
 * The page, limits and colours come from shared/src/letter-paper.ts; everything is in page units (PAPER_W wide), so a
 * drawing lines up with the words at any size.
 */

/**
 * What the composer can undo: the lines drawn, the notes placed and the stickers stuck on. The paper is a choice made
 * again, not a step to take back.
 */
export interface Drawing {
  strokes: PaperStroke[];
  notes: PaperNote[];
  stickers: PaperSticker[];
}

export const NO_DRAWING: Drawing = { strokes: [], notes: [], stickers: [] };

/** The page's foot when a letter runs on to its last sheet: nothing is drawn or placed below it. */
export const PAGE_FOOT = PAPER_H * PAPER_PAGES;

/**
 * How wide each tool draws when it is first picked up: a writing pen, a brush for colour, a marker for underlining, a
 * pencil for a sketch and a crayon for colouring in.
 */
export const START_WIDTH: Readonly<Record<DrawTool, number>> = { pen: 4, brush: 26, marker: 16, pencil: 3, crayon: 18, watercolour: 44 };

/** A width kept inside what its tool draws (shared STROKE_WIDTHS). */
export function widthFor(tool: DrawTool, width: number): number {
  const [min, max] = STROKE_WIDTHS[tool];
  return Math.max(min, Math.min(max, Math.round(width)));
}

/** Every point drawn so far, all lines together: the measure DECOR_POINTS_MAX is held to. */
export function pointsUsed(strokes: readonly PaperStroke[]): number {
  let n = 0;
  for (const s of strokes) n += s.points.length / 2;
  return n;
}

/**
 * How many more points a new line may have: the points left under the limit, capped near the size limit by the bytes
 * left at up to thirteen per point.
 */
export function pointsLeft(decor: LetterDecor): number {
  if (decor.strokes.length >= DECOR_STROKES_MAX) return 0;
  const byCount = DECOR_POINTS_MAX - pointsUsed(decor.strokes);
  const byBytes = Math.floor((DECOR_BYTES_MAX - decorBytes(decor) - 80) / 13);
  return Math.max(0, Math.min(byCount, byBytes));
}

/** How far past a line's edge the eraser still takes it, in page units: a fingertip's slack on a phone's sheet. */
export const ERASER_REACH = 16;

/** The distance from point p to the segment a–b. */
function toSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Which side of the line through a and b the point c is on, as a sign. */
const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));

/** The distance between the segments a–b and c–d, which is nothing where they cross. */
function segmentsApart(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number {
  const crossed = side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
  if (crossed) return 0;
  return Math.min(toSegment(ax, ay, cx, cy, dx, dy), toSegment(bx, by, cx, cy, dx, dy), toSegment(cx, cy, ax, ay, bx, by), toSegment(dx, dy, ax, ay, bx, by));
}

/** Whether the eraser, moved from one point to the next, passes over any part of a line. */
function rubbed(stroke: PaperStroke, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const p = stroke.points;
  const reach = ERASER_REACH + stroke.width / 2;
  if (p.length === 2) return segmentsApart(from.x, from.y, to.x, to.y, p[0]!, p[1]!, p[0]!, p[1]!) <= reach;
  for (let i = 0; i + 3 < p.length; i += 2) {
    if (segmentsApart(from.x, from.y, to.x, to.y, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!) <= reach) return true;
  }
  return false;
}

/**
 * The lines left once the eraser has been dragged from one point to the next: every line it passed over goes whole. The
 * same list comes back when it touched none, so nothing is redrawn for a pass over empty paper.
 */
export function eraseAlong(strokes: PaperStroke[], from: { x: number; y: number }, to: { x: number; y: number }): PaperStroke[] {
  const kept = strokes.filter((s) => !rubbed(s, from, to));
  return kept.length === strokes.length ? strokes : kept;
}

/** A note turned no further than the page allows, to a whole degree. */
export const turnFor = (turn: number): number => Math.max(-NOTE_TURN_MAX, Math.min(NOTE_TURN_MAX, Math.round(turn)));

/** A point kept on the page: across it, and down it no further than `foot`. */
export function onPage(x: number, y: number, foot: number): { x: number; y: number } {
  return { x: Math.max(0, Math.min(PAPER_W, Math.round(x))), y: Math.max(0, Math.min(foot, Math.round(y))) };
}

/** Where on the page a pointer is, in page units, from the sheet's place on the screen. */
export function pagePoint(rect: { left: number; top: number; width: number }, clientX: number, clientY: number): { x: number; y: number } {
  const scale = rect.width > 0 ? PAPER_W / rect.width : 1;
  return { x: (clientX - rect.left) * scale, y: (clientY - rect.top) * scale };
}

/** Whether there is room for another note. */
export const roomForNote = (notes: readonly PaperNote[]): boolean => notes.length < NOTES_MAX;

/** What to tell the writer about paper, a drawing, notes or stickers that cannot go as they are. */
export const DECOR_PROBLEM: Readonly<Record<DecorProblem, MessageKey>> = {
  shape: 'letters.paper.problem.drawing',
  'too-big': 'letters.paper.drawFull',
  'too-many-strokes': 'letters.paper.drawFull',
  'too-many-points': 'letters.paper.drawFull',
  'stroke-width': 'letters.paper.problem.drawing',
  'off-page': 'letters.paper.problem.drawing',
  'too-many-notes': 'letters.paper.note.full',
  'too-many-stickers': 'letters.stickers.full',
  'too-many-photos': 'letters.paper.drawFull',
  'note-empty': 'letters.paper.problem.noteEmpty',
  'note-long': 'letters.paper.problem.noteLong',
  'note-contact': 'letters.paper.problem.noteContact',
  'note-link': 'letters.paper.problem.noteLink',
  'drawing-not-here': 'letters.paper.drawNotHere',
};

/** The number a decor problem's words name: how many notes or stickers a sheet holds, or how long a note may be. */
export const decorMax = (problem: DecorProblem): number => (problem === 'too-many-notes' ? NOTES_MAX : problem === 'too-many-stickers' ? STICKERS_MAX : NOTE_MAX);

/**
 * The default paper when the page does not specify one: the last written on, learned from the server and set by each
 * sent letter. Kept in the tab's API memory (lib/apiMemory.ts), so it is cleared on sign-out.
 */
const PAPER_KEY = '#letters/paper';

export function rememberPaper(who: string | null, paper: LetterPaper | null | undefined): void {
  if (who && paper) remember(who, PAPER_KEY, paper);
}

export function rememberedPaper(who: string | null): LetterPaper {
  return (who ? lastAnswer<LetterPaper>(who, PAPER_KEY)?.data : undefined) ?? DEFAULT_PAPER;
}
