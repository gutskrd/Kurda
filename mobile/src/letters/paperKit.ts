import {
  DECOR_BYTES_MAX,
  DECOR_POINTS_MAX,
  DECOR_STROKES_MAX,
  DRAWN_PAGES_MAX,
  NOTE_TURN_MAX,
  PAPER_H,
  PAPER_MARGIN_X,
  PAPER_PAGES,
  PAPER_RULE,
  PAPER_SIDE,
  PAPER_TOP,
  PAPER_W,
  STROKE_WIDTHS,
  decorBytes,
  paperPages,
  simplifyStroke,
  strokeCurve,
  strokePasses,
  type DrawTool,
  type LetterDecor,
  type PaperNote,
  type PaperSticker,
  type PaperStroke,
  type PaperStyle,
} from '@kurda/shared';

/**
 * The phone's arithmetic for a sheet of letter paper (shared letter-paper.ts defines the sheet and its limits):
 * drawing history, turning a finger's path into a stroke, what the eraser touches, writing position, sheet length,
 * and note placement. Pure, so tests call it directly; usePen.ts wires a line to the finger and PaperDesk.tsx the rest.
 * Everything is in page units (shared PAPER_W wide), so the sheet is the same page on every phone.
 */

/** The three widths each drawing tool comes in, within what the server allows (shared STROKE_WIDTHS). */
export type PenSize = 's' | 'm' | 'l';
export const PEN_SIZES: readonly PenSize[] = ['s', 'm', 'l'];
export const PEN_WIDTHS: Readonly<Record<DrawTool, Readonly<Record<PenSize, number>>>> = {
  pen: { s: 3, m: 5, l: 8 },
  brush: { s: 16, m: 28, l: 44 },
  marker: { s: 10, m: 16, l: 26 },
  pencil: { s: 2, m: 4, l: 7 },
  crayon: { s: 12, m: 20, l: 30 },
};

/** A width the server accepts for the tool. */
export function widthFor(tool: DrawTool, size: PenSize): number {
  const [min, max] = STROKE_WIDTHS[tool];
  return Math.max(min, Math.min(max, PEN_WIDTHS[tool][size]));
}

/**
 * The minimum page-unit distance between kept points. Phones report a moving finger about every 10 ms, far more
 * than a smooth line needs, and every point counts against a letter's limit; wider tools need fewer.
 */
const STEP: Readonly<Record<DrawTool, number>> = { pen: 5, brush: 9, marker: 7, pencil: 4, crayon: 8 };

/**
 * Approximate bytes per point in the sent JSON (shared DECOR_BYTES_MAX): two numbers of up to four digits and their
 * commas. Slightly generous, so the drawing reads as full before the server would refuse it.
 */
const BYTES_A_POINT = 10;
/** Bytes kept free of drawing for the paper and the notes. */
const BYTES_KEPT = 2048;

/** A stroke rubbed out, with the place it held in the drawing so an undo puts it back under and over the same lines. */
interface Rubbed {
  at: number;
  stroke: PaperStroke;
}

/** One undoable action: a stroke added, every stroke cleared, or the strokes one pass of the eraser rubbed out. */
type Step = { kind: 'add'; stroke: PaperStroke } | { kind: 'clear'; strokes: readonly PaperStroke[] } | { kind: 'erase'; gone: readonly Rubbed[] };

/** A drawing in progress: its strokes, the actions that made them (newest last), and what was undone (latest last). */
export interface Drawing {
  strokes: readonly PaperStroke[];
  done: readonly Step[];
  undone: readonly Step[];
}

export const EMPTY_DRAWING: Drawing = { strokes: [], done: [], undone: [] };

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

/** Whether there is room for another stroke of at least a dot. */
export function canDrawMore(decor: LetterDecor, page = 0): boolean {
  return pointsLeft(decor, page) >= 2;
}

export function addStroke(drawing: Drawing, stroke: PaperStroke): Drawing {
  return { strokes: [...drawing.strokes, stroke], done: [...drawing.done, { kind: 'add', stroke }], undone: [] };
}

/** Clears every stroke as one undoable step; nothing to clear adds no step. */
export function clearDrawing(drawing: Drawing): Drawing {
  if (drawing.strokes.length === 0) return drawing;
  return { strokes: [], done: [...drawing.done, { kind: 'clear', strokes: drawing.strokes }], undone: [] };
}

/** Rubs out the strokes at `indices` as one undoable step; rubbing nothing adds no step. */
export function eraseStrokes(drawing: Drawing, indices: Iterable<number>): Drawing {
  const at = [...new Set(indices)].filter((i) => i >= 0 && i < drawing.strokes.length).sort((a, b) => a - b);
  if (at.length === 0) return drawing;
  const gone = at.map((i) => ({ at: i, stroke: drawing.strokes[i]! }));
  return { strokes: withoutAt(drawing.strokes, at), done: [...drawing.done, { kind: 'erase', gone }], undone: [] };
}

function withoutAt(strokes: readonly PaperStroke[], at: readonly number[]): PaperStroke[] {
  const out = new Set(at);
  return strokes.filter((_, i) => !out.has(i));
}

/** The strokes with the rubbed ones back in their places, lowest place first so each lands where it was. */
function putBack(strokes: readonly PaperStroke[], gone: readonly Rubbed[]): PaperStroke[] {
  const next = [...strokes];
  for (const g of gone) next.splice(g.at, 0, g.stroke);
  return next;
}

export function undo(drawing: Drawing): Drawing {
  const step = drawing.done[drawing.done.length - 1];
  if (!step) return drawing;
  const strokes = step.kind === 'add' ? drawing.strokes.slice(0, -1) : step.kind === 'clear' ? step.strokes : putBack(drawing.strokes, step.gone);
  return { strokes, done: drawing.done.slice(0, -1), undone: [...drawing.undone, step] };
}

export function redo(drawing: Drawing): Drawing {
  const step = drawing.undone[drawing.undone.length - 1];
  if (!step) return drawing;
  const strokes =
    step.kind === 'add'
      ? [...drawing.strokes, step.stroke]
      : step.kind === 'clear'
        ? []
        : withoutAt(
            drawing.strokes,
            step.gone.map((g) => g.at),
          );
  return { strokes, done: [...drawing.done, step], undone: drawing.undone.slice(0, -1) };
}

/** How far either side of the finger the eraser reaches, in page units, for each of its sizes. */
export const RUB_REACH: Readonly<Record<PenSize, number>> = { s: 12, m: 24, l: 44 };
/** How far the eraser travels before it counts as moving, in page units: a pen's smallest step. */
export const RUB_STILL = 4;

/** The distance between the segments a–b and c–d. */
function segmentsApart(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number {
  const cross = (px: number, py: number, qx: number, qy: number, rx: number, ry: number): number => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = cross(cx, cy, dx, dy, ax, ay);
  const d2 = cross(cx, cy, dx, dy, bx, by);
  const d3 = cross(ax, ay, bx, by, cx, cy);
  const d4 = cross(ax, ay, bx, by, dx, dy);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(offSegment(ax, ay, cx, cy, dx, dy), offSegment(bx, by, cx, cy, dx, dy), offSegment(cx, cy, ax, ay, bx, by), offSegment(dx, dy, ax, ay, bx, by));
}

/** The distance from point p to the segment a–b. */
function offSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** A stroke's bounds, grown by half its width, so most strokes are passed over without walking their points. */
interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function boundsOf(stroke: PaperStroke): Bounds {
  const p = stroke.points;
  const half = stroke.width / 2;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < p.length; i += 2) {
    left = Math.min(left, p[i]!);
    right = Math.max(right, p[i]!);
    top = Math.min(top, p[i + 1]!);
    bottom = Math.max(bottom, p[i + 1]!);
  }
  return { left: left - half, top: top - half, right: right + half, bottom: bottom + half };
}

/**
 * One pass of the eraser: the finger's path in page units, and every stroke it has touched so far, by its place in the
 * drawing. A stroke is touched when the path comes within the eraser's reach of its painted edge. Each move tests only
 * the newest step of the path, so a long rub over a full page stays quick.
 */
export class Rub {
  readonly touched = new Set<number>();
  private readonly bounds: Bounds[];
  private x: number;
  private y: number;

  constructor(
    /** The drawing it rubs over, as it stood when the pass began. */
    readonly strokes: readonly PaperStroke[],
    private readonly reach: number,
    x: number,
    y: number,
  ) {
    this.bounds = strokes.map(boundsOf);
    [this.x, this.y] = [x, y];
    this.test(x, y, x, y);
  }

  /** Follows the finger to (x, y); returns whether it touched a stroke it had not touched before. */
  to(x: number, y: number): boolean {
    const found = this.test(this.x, this.y, x, y);
    [this.x, this.y] = [x, y];
    return found;
  }

  private test(ax: number, ay: number, bx: number, by: number): boolean {
    let found = false;
    const r = this.reach;
    this.strokes.forEach((s, i) => {
      if (this.touched.has(i)) return;
      const b = this.bounds[i]!;
      if (Math.max(ax, bx) < b.left - r || Math.min(ax, bx) > b.right + r || Math.max(ay, by) < b.top - r || Math.min(ay, by) > b.bottom + r) return;
      const near = r + s.width / 2;
      const p = s.points;
      for (let k = 0; k + 1 < p.length; k += 2) {
        const [cx, cy] = [p[k]!, p[k + 1]!];
        const [dx, dy] = k + 3 < p.length ? [p[k + 2]!, p[k + 3]!] : [cx, cy];
        if (segmentsApart(ax, ay, bx, by, cx, cy, dx, dy) <= near) {
          this.touched.add(i);
          found = true;
          return;
        }
      }
    });
    return found;
  }
}

/** How far down a drawing or note may go: a long letter has a second page, and no more. */
export const DRAWING_DEEPEST = PAPER_H * PAPER_PAGES;

/** A point clamped to the sheet (and the drawable pages) and rounded to whole page units, as the server keeps them. */
function onSheet(x: number, y: number, length: number): [number, number] {
  'worklet';
  return [Math.round(Math.max(0, Math.min(PAPER_W, x))), Math.round(Math.max(0, Math.min(length, DRAWING_DEEPEST, y)))];
}

/** What a finger draws with. */
export type Pen = Pick<PaperStroke, 'tool' | 'color' | 'width'>;

/**
 * A stroke in progress, as flat page-unit points x, y, x, y… It takes a point only once the finger has moved far
 * enough, and none beyond the letter's remaining room, so a stroke simply ends there instead of being refused later. The
 * phone's own thread keeps it while the finger draws.
 */
export interface PenLine extends Pen {
  points: number[];
  /** The curves settled so far, for each pass of its paint (shared strokePasses), so a long line costs no more to lengthen than a short one. */
  curves: string[];
  length: number;
  /** The most points it may have. */
  most: number;
}

/** A line begun at (x, y) on a sheet `length` deep, in a letter that can still take `room` points. */
export function startLine({ tool, color, width }: Pen, x: number, y: number, length: number, room: number): PenLine {
  'worklet';
  return { tool, color, width, points: onSheet(x, y, length), curves: strokePasses({ tool, width }).map(() => ''), length, most: Math.max(1, room) };
}

/** Whether a line has moved from where the finger touched down. */
export function hasMoved(line: PenLine): boolean {
  'worklet';
  return line.points.length > 2;
}

/** Follows the finger to (x, y); returns whether a point was taken. */
export function drawTo(line: PenLine, x: number, y: number): boolean {
  'worklet';
  const p = line.points;
  if (p.length / 2 >= line.most) return false;
  const [px, py] = onSheet(x, y, line.length);
  if (Math.hypot(px - p[p.length - 2]!, py - p[p.length - 1]!) < STEP[line.tool]) return false;
  p.push(px, py);
  const settled = p.length / 2 - 2;
  if (settled > 0) strokePasses(line).forEach(({ dx, dy }, i) => (line.curves[i] += strokeCurve(p, settled, dx, dy)));
  return true;
}

/** The finished stroke: near-duplicate points dropped, and a touch that never moved becomes a dot. */
export function finishedStroke({ tool, color, width, points: drawn }: Pen & { points: readonly number[] }): PaperStroke {
  const kept = drawn.length > 4 ? simplifyStroke(drawn) : drawn;
  const points = kept.length >= 4 ? kept : [kept[0] ?? 0, kept[1] ?? 0, kept[0] ?? 0, kept[1] ?? 0];
  return { tool, color, width, points: [...points] };
}

/** The writing's horizontal insets; on 'margin' paper it starts a little after the red line. */
export function writingInsets(style: PaperStyle): { left: number; right: number } {
  return { left: style === 'margin' ? PAPER_MARGIN_X + 30 : PAPER_SIDE, right: PAPER_SIDE };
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
