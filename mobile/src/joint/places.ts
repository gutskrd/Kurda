import { NOTE_TEXT, PAPER_H, PAPER_W, type PaperNote } from '@kurda/shared';
import { NOTE_WIDTH } from '../letters/paperKit';
import { poseOf, tallOf, type LooseThing } from './Loose';

/** Where something new goes on a page several people lay things on: near the middle of what is in sight, clear of what lies there. */

/** What something takes up, by its middle, in page units. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** About how much room a note's words take: the phone lays them out, and near enough will do. */
export function noteRoom({ text, size }: Pick<PaperNote, 'text' | 'size'>): { w: number; h: number } {
  const wide = NOTE_TEXT[size] * 0.52;
  const runs = text.split('\n').map((line) => line.length * wide);
  return { w: Math.min(NOTE_WIDTH, Math.max(...runs)), h: runs.reduce((lines, run) => lines + Math.max(1, Math.ceil(run / NOTE_WIDTH)), 0) * NOTE_TEXT[size] * 1.25 };
}

export function boxOfThing(thing: LooseThing): Box {
  if (thing.kind === 'note') return { x: thing.note.x, y: thing.note.y, ...noteRoom(thing.note) };
  const { x, y, size } = poseOf(thing);
  return { x, y, w: size, h: size * tallOf(thing) };
}

/** Where the face of whoever has it in hand stands: at its corner, not over what it shows. */
export function besideOf(thing: LooseThing): [number, number] {
  const { x, y, w, h } = boxOfThing(thing);
  return thing.kind === 'note' ? [x, Math.max(0, y - h / 2 - 6)] : [Math.min(PAPER_W, x + w * 0.4), Math.max(0, y - h * 0.4)];
}

const STEP = 60;
/** No farther from the middle than this, so it is still in sight. */
const FAR = 360;

/** The place nearest to `at` where a thing this large covers the least of what is `taken`. */
export function clearPlace(at: { x: number; y: number }, { w, h }: { w: number; h: number }, taken: readonly Box[]): { x: number; y: number } {
  const [edgeX, edgeY] = [Math.min(w, PAPER_W) / 2, Math.min(h, PAPER_H) / 2];
  let best = { x: at.x, y: at.y, over: Infinity, off: Infinity };
  for (let dy = -FAR; dy <= FAR; dy += STEP) {
    for (let dx = -FAR; dx <= FAR; dx += STEP) {
      const [x, y] = [Math.max(edgeX, Math.min(PAPER_W - edgeX, at.x + dx)), Math.max(edgeY, Math.min(PAPER_H - edgeY, at.y + dy))];
      const over = taken.reduce((sum, box) => sum + Math.max(0, (w + box.w) / 2 - Math.abs(x - box.x)) * Math.max(0, (h + box.h) / 2 - Math.abs(y - box.y)), 0);
      const off = Math.hypot(x - at.x, y - at.y);
      if (over < best.over || (over === best.over && off < best.off)) best = { x, y, over, off };
    }
  }
  return { x: Math.round(best.x), y: Math.round(best.y) };
}
