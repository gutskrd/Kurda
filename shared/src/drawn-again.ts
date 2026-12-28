import type { LetterDecor, PaperStroke } from './letter-paper.js';
import { pageDecor } from './post-pages.js';

/**
 * A drawing shown as it was made. A drawing is kept as its lines, in the order they were drawn (letter-paper.ts), and a
 * sheet can hold no photo but as a print on it, so a post without photos is known to be drawn by hand: whoever doubts it can
 * watch it being drawn again.
 */

/** What a sheet holds to be called a drawing rather than an underlined word, in points of its lines. */
const DRAWING = 40;

/** The pages of a post that are drawn by hand, or none where any of it is a photo. */
export function drawnPages(decor: LetterDecor | null | undefined, photos: number): number[] {
  if (!decor || photos > 0) return [];
  const pages = Array.from({ length: 1 + (decor.pages?.length ?? 0) }, (_, i) => pageDecor(decor, i));
  if (pages.some((page) => page?.photos?.length)) return [];
  return pages.flatMap((page, i) => ((page?.strokes ?? []).reduce((sum, { tool, points }) => sum + (tool === 'fill' ? 0 : points.length / 2), 0) >= DRAWING ? [i] : []));
}

/** How a drawing is drawn again: when each line is done, in milliseconds, sheet by sheet. */
export interface DrawnAgain {
  sheets: readonly { strokes: readonly PaperStroke[]; ends: readonly number[] }[];
  whole: number;
}

/** The time a line takes, and how far a hand goes in one more, in page units a millisecond. */
const LINE = 90;
const HAND = 2;
const POUR = 380;
/** A drawing of many lines is shown faster, to be over in this long. */
const LONGEST = 15_000;

function lengthOf(p: readonly number[]): number {
  let sum = 0;
  for (let i = 2; i < p.length; i += 2) sum += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  return sum;
}

export function drawnAgain(sheets: readonly (readonly PaperStroke[])[]): DrawnAgain {
  const took = sheets.map((strokes) => strokes.map(({ tool, points }) => (tool === 'fill' ? POUR : LINE + lengthOf(points) / HAND)));
  const pace = Math.min(1, LONGEST / Math.max(1, took.flat().reduce((sum, ms) => sum + ms, 0)));
  let whole = 0;
  return { sheets: sheets.map((strokes, i) => ({ strokes, ends: took[i]!.map((ms) => (whole += ms * pace)) })), whole };
}

/** The beginning of a line, up to this share of its points. */
function begun(stroke: PaperStroke, share: number): PaperStroke {
  const { points, press } = stroke;
  const at = share * (points.length / 2 - 1);
  const k = Math.floor(at);
  const [x, y, nextX, nextY] = [points[k * 2]!, points[k * 2 + 1]!, points[k * 2 + 2] ?? points[k * 2]!, points[k * 2 + 3] ?? points[k * 2 + 1]!];
  const tip = [x + (nextX - x) * (at - k), y + (nextY - y) * (at - k)];
  return { ...stroke, points: [...points.slice(0, k * 2 + 2), ...tip], ...(press === undefined ? {} : { press: press.slice(0, k + 1) + press.charAt(Math.min(k + 1, press.length - 1)) }) };
}

/** Which sheet is drawn on at this moment, and what is on it by then. */
export function drawnBy({ sheets, whole }: DrawnAgain, at: number): { sheet: number; strokes: readonly PaperStroke[] } {
  const now = Math.max(0, Math.min(whole, at));
  const sheet = Math.max(0, sheets.findIndex(({ ends }) => (ends.at(-1) ?? 0) >= now));
  const { strokes, ends } = sheets[sheet] ?? { strokes: [], ends: [] };
  const done = ends.findIndex((end) => end > now);
  if (done < 0) return { sheet, strokes };
  const from = done > 0 ? ends[done - 1]! : (sheets[sheet - 1]?.ends.at(-1) ?? 0);
  const share = (now - from) / (ends[done]! - from);
  const line = strokes[done]!;
  // Paint is poured at once.
  const next = share <= 0 ? [] : [line.tool === 'fill' ? line : begun(line, share)];
  return { sheet, strokes: [...strokes.slice(0, done), ...next] };
}
