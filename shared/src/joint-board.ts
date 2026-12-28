/**
 * A board made together (joint.ts) as one phone holds it. The server numbers every kept change; a phone takes them in
 * that order, and when one is missing, since a connection dropped or a message was lost, asks for what changed after the
 * last it has. So every phone ends on the same board, whatever arrived twice, late or not at all.
 */
import type { JointChanged, JointGone, JointPage, JointThing, JointView } from './joint.js';
import type { LetterPaper } from './letter-paper.js';

export interface JointBoard {
  seq: number;
  paper: LetterPaper;
  pages: readonly JointPage[];
  things: ReadonlyMap<string, JointThing>;
}

/** What was kept in one go: the answer to one's own changes, or what the others' phones hear of them. */
export type JointStep = Pick<JointChanged, 'from' | 'seq' | 'things' | 'pages'> & { paper?: LetterPaper };

function laid(things: ReadonlyMap<string, JointThing>, changed: readonly (JointThing | JointGone)[]): ReadonlyMap<string, JointThing> {
  if (changed.length === 0) return things;
  const next = new Map(things);
  for (const thing of changed) {
    if ('gone' in thing) next.delete(thing.id);
    else next.set(thing.id, thing);
  }
  return next;
}

/** The board with one step taken, the same board when it already holds it, or null when something before it is missing. */
export function boardWith(board: JointBoard, step: JointStep): JointBoard | null {
  if (step.seq <= board.seq) return board;
  if (step.from > board.seq) return null;
  return { seq: step.seq, paper: step.paper ?? board.paper, pages: step.pages ?? board.pages, things: laid(board.things, step.things) };
}

/** The board as the server answered: whole, or caught up from what was asked after (`since`), unless it went on meanwhile. */
export function boardFrom(view: JointView, before: JointBoard | null = null): JointBoard {
  if (before && view.seq < before.seq) return before;
  return { seq: view.seq, paper: view.paper, pages: view.pages, things: laid(before?.things ?? new Map(), view.things) };
}

/** What lies on one page, the oldest first, which is the order it is painted in within its kind (`jointSheet`). */
export const thingsOn = (board: JointBoard, page: string): JointThing[] => [...board.things.values()].filter((t) => t.page === page).sort((a, b) => a.n - b.n);
