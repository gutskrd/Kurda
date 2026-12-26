/**
 * Where the caret stands in a piece of writing, worked out from what a hidden copy of the writing measures
 * (CaretMirror.tsx), and how the carriage should move to it (Carriage.tsx). Pure, so the arithmetic is tested alone.
 *
 * A line breaks only inside its own paragraph, so the caret's place depends on two things: how many lines the
 * paragraphs before it take, and how its own paragraph wraps up to the caret. The copy measures those two apart.
 * The text before the caret's paragraph is unchanged while someone types, so the phone does not lay it out again;
 * only the paragraph being written is measured on each key, which is a few lines however long the letter grows.
 */
import { outOf } from '../i18n/format';

/** The caret's line, counted from the writing's first, and its distance from the sheet's left edge, in points. */
export interface CaretPlace {
  line: number;
  x: number;
}

/** What the caret's place depends on: the text before its paragraph (null in the first) and its paragraph up to it. */
export interface CaretSpan {
  before: string | null;
  prefix: string;
}

export function caretSpan(text: string, caret: number): CaretSpan {
  const at = Math.max(0, Math.min(text.length, Math.round(caret)));
  const start = at === 0 ? 0 : text.lastIndexOf('\n', at - 1) + 1;
  return { before: start > 0 ? text.slice(0, start - 1) : null, prefix: text.slice(start, at) };
}

/** A copy's text as laid out: an empty line still takes a line, and holds a mark of no width to measure it by. */
export function mirrorText(text: string): string {
  return text === '' || text.endsWith('\n') ? `${text}\u200b` : text;
}

/** How many lines a copy took, from its height and the writing's line height. */
export function linesIn(height: number, step: number): number {
  return step > 0 ? Math.max(1, Math.round(height / step)) : 1;
}

/** One line of a laid-out copy: where its letters start and how wide they run, in points. */
export interface MeasuredLine {
  x: number;
  width: number;
}

/** Where the caret is on the last line of its paragraph: after the letters, which is their left end in right-to-left writing. */
export function caretX(lines: readonly MeasuredLine[], rtl: boolean): number {
  const last = lines[lines.length - 1];
  if (!last) return 0;
  return rtl ? last.x : last.x + last.width;
}

/** The caret's place from the two measures: lines before its paragraph, and its paragraph's lines up to it. */
export function caretPlace(linesBefore: number, prefixLines: number, x: number): CaretPlace {
  return { line: Math.max(0, linesBefore + Math.max(1, prefixLines) - 1), x };
}

/**
 * How the carriage goes to the caret: a key typed moves it along the line, a new line typed, or several at once, sends
 * it back with a carriage return, and anything else (a tap elsewhere, the first place) puts it there at once.
 */
export type CarriageMove = 'type' | 'return' | 'jump';

export function carriageMove(from: CaretPlace | null, to: CaretPlace, typed: boolean): CarriageMove {
  if (!from) return 'jump';
  if (typed && to.line > from.line) return 'return';
  if (to.line === from.line) return 'type';
  // A line taken back by deleting is still the hand on the keys, so it glides there too.
  return typed && to.line === from.line - 1 ? 'type' : 'jump';
}

/** A count and its most, as a typewriter's counter shows them: thousands set apart by a thin space ("1 500"). */
export function countLabel(count: number, most: number): string {
  const grouped = (n: number): string => String(Math.max(0, Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return outOf(grouped(count), grouped(most));
}
