import {
  JOINT_ALL,
  JOINT_BATCH_MAX,
  JOINT_SHEET,
  NO_LOAD,
  boardFrom,
  boardWith,
  jointFull,
  jointLoad,
  loadWith,
  pointsOf,
  type DecorProblem,
  type JointBoard,
  type JointChange,
  type JointChanged,
  type JointLoad,
  type JointStep,
  type JointThing,
  type JointView,
  type JointWhat,
} from '@kurda/shared';

/**
 * A board made together as this phone holds it (shared joint-board.ts): what the server keeps, and over it what its own
 * hand did that the server has not answered for. What a hand does is seen at once and goes up when it can, so a slow or
 * lost connection never holds a pen up. Everybody changes only their own things, so what others do in between can never
 * stand in the way of this phone's own way back and forward.
 */

/** One thing a hand did, and what puts it back as it was. */
interface Step {
  back: readonly JointChange[];
  forth: readonly JointChange[];
}

export interface Desk {
  kept: JointBoard;
  /** Kept too, and heard of before something that came first; they are taken in once it is here. */
  early: readonly JointStep[];
  /** This hand's changes on their way, and those still to go. */
  sent: readonly JointChange[];
  waiting: readonly JointChange[];
  /** Its own steps so far, the newest last, and those taken back, the latest last. */
  before: readonly Step[];
  after: readonly Step[];
}
/** How many steps back a hand has. */
const STEPS = 200;

export const deskFrom = (view: JointView, waiting: readonly JointChange[] = []): Desk => ({ kept: boardFrom(view), early: [], sent: [], waiting, before: [], after: [] });

/** What a change is about: a thing or a page. */
const aboutOf = (change: JointChange): string => ('put' in change ? change.put.id : 'take' in change ? change.take : 'addPage' in change ? change.addPage : change.takePage);

/** The board with a hand's own changes on it, as they will be kept unless refused. */
function withChanges(board: JointBoard, changes: readonly JointChange[], me: string): JointBoard {
  if (changes.length === 0) return board;
  const things = new Map(board.things);
  let pages = [...board.pages];
  // Later than anything kept, in the order it was laid.
  let n = [...things.values()].reduce((most, thing) => Math.max(most, thing.n), 0);
  for (const change of changes) {
    if ('put' in change) {
      const was = things.get(change.put.id);
      things.set(change.put.id, { ...was, ...change.put, by: me, n: was?.n ?? ++n } as JointThing);
    } else if ('take' in change) things.delete(change.take);
    else if ('addPage' in change) {
      if (!pages.some((page) => page.id === change.addPage)) pages.splice(change.at ?? pages.length, 0, { id: change.addPage, by: me });
    } else {
      pages = pages.filter((page) => page.id !== change.takePage);
      for (const thing of [...things.values()]) if (thing.page === change.takePage) things.delete(thing.id);
    }
  }
  return { ...board, pages, things };
}

/** The board as this phone shows it. */
export function seenOn({ kept, early, sent, waiting }: Desk, me: string): JointBoard {
  const heard = early.reduce((board, step) => boardWith(board, { ...step, from: Math.min(step.from, board.seq), seq: Math.max(step.seq, board.seq + 1) })!, kept);
  return withChanges(heard, [...sent, ...waiting], me);
}

const sentAs = ({ id, page, ...thing }: JointThing): JointChange => {
  const what: JointWhat =
    thing.kind === 'line'
      ? { kind: 'line', line: thing.line }
      : thing.kind === 'note'
        ? { kind: 'note', note: thing.note }
        : thing.kind === 'sticker'
          ? { kind: 'sticker', sticker: thing.sticker }
          : { kind: 'photo', photo: thing.photo, mediaKey: thing.mediaKey };
  return { put: { id, page, ...what } };
};

/** What puts a board back as it was before these changes, in the order to do it. */
function backFrom(board: JointBoard, changes: readonly JointChange[], me: string): JointChange[] {
  const back: JointChange[] = [];
  let now = board;
  for (const change of changes) {
    if ('put' in change || 'take' in change) {
      const was = now.things.get(aboutOf(change));
      if (was) back.unshift(sentAs(was));
      else if ('put' in change) back.unshift({ take: change.put.id });
    } else if ('addPage' in change) back.unshift({ takePage: change.addPage });
    else {
      const at = now.pages.findIndex((page) => page.id === change.takePage);
      const on = [...now.things.values()].filter((thing) => thing.page === change.takePage).sort((a, b) => a.n - b.n);
      back.unshift({ addPage: change.takePage, at: Math.max(0, at) }, ...on.map(sentAs));
    }
    now = withChanges(now, [change], me);
  }
  return back;
}

/** Changes still to go, with more behind them: of two about the same thing only the later is sent. */
function queued(waiting: readonly JointChange[], more: readonly JointChange[], known: (id: string) => boolean): JointChange[] {
  const all = [...waiting];
  for (const change of more) {
    const about = aboutOf(change);
    const at = 'put' in change || 'take' in change ? all.findIndex((one) => aboutOf(one) === about) : -1;
    if (at < 0) all.push(change);
    else if ('take' in change && !known(about)) all.splice(at, 1);
    else {
      // It keeps its place unless a page it needs was added after.
      const page = 'put' in change ? change.put.page : null;
      const needs = page ? all.findIndex((one) => 'addPage' in one && one.addPage === page) : -1;
      if (needs > at) {
        all.splice(at, 1);
        all.push(change);
      } else all[at] = change;
    }
  }
  return all;
}

const lay = (desk: Desk, changes: readonly JointChange[]): Desk => {
  const known = (id: string): boolean => desk.kept.things.has(id) || [...desk.sent].some((one) => aboutOf(one) === id) || desk.early.some((step) => step.things.some((thing) => thing.id === id));
  return { ...desk, waiting: queued(desk.waiting, changes, known) };
};

/**
 * The desk after the hand did something, which can be taken back in one. What `goesOn` with the last thing it did, as more
 * words in the same note, is taken back together with that.
 */
export function did(desk: Desk, forth: readonly JointChange[], me: string, goesOn = false): Desk {
  if (forth.length === 0) return desk;
  const last = desk.before[desk.before.length - 1];
  if (goesOn && last && forth.length === 1 && last.forth.length === 1 && aboutOf(last.forth[0]!) === aboutOf(forth[0]!)) {
    return { ...lay(desk, forth), before: [...desk.before.slice(0, -1), { back: last.back, forth }], after: [] };
  }
  const back = backFrom(seenOn(desk, me), forth, me);
  return { ...lay(desk, forth), before: [...desk.before, { back, forth }].slice(-STEPS), after: [] };
}

/** Whether a person may take a page away: one they added, with nothing of anybody else on it, and not the only one. */
export function mayTake(board: JointBoard, page: string, me: string): boolean {
  return board.pages.length > 1 && board.pages.some(({ id, by }) => id === page && by === me) && ![...board.things.values()].some((thing) => thing.page === page && thing.by !== me);
}

/** Where the next of these steps stands that can still be taken: a page a friend has used since is not taken back from under them. */
function nextOf(desk: Desk, steps: readonly Step[], way: 'back' | 'forth', me: string): number {
  let board: JointBoard | null = null;
  for (let i = steps.length - 1; i >= 0; i--) if (steps[i]![way].every((change) => !('takePage' in change) || mayTake((board ??= seenOn(desk, me)), change.takePage, me))) return i;
  return -1;
}
export function undone(desk: Desk, me: string): Desk {
  const at = nextOf(desk, desk.before, 'back', me);
  if (at < 0) return desk;
  const step = desk.before[at]!;
  return { ...lay(desk, step.back), before: desk.before.slice(0, at), after: [...desk.after, step] };
}
export function redone(desk: Desk, me: string): Desk {
  const at = nextOf(desk, desk.after, 'forth', me);
  if (at < 0) return desk;
  const step = desk.after[at]!;
  return { ...lay(desk, step.forth), after: desk.after.slice(0, at), before: [...desk.before, step] };
}
/** What a step back or forward would change, for the page it happened on to be shown; nothing when there is none. */
export const nextUndone = (desk: Desk, me: string): readonly JointChange[] => desk.before[nextOf(desk, desk.before, 'back', me)]?.back ?? [];
export const nextRedone = (desk: Desk, me: string): readonly JointChange[] => desk.after[nextOf(desk, desk.after, 'forth', me)]?.forth ?? [];

/** Puts what waits on its way, as much as goes at once; the same desk while something is on its way already. */
export function sending(desk: Desk): Desk {
  if (desk.sent.length > 0 || desk.waiting.length === 0) return desk;
  return { ...desk, sent: desk.waiting.slice(0, JOINT_BATCH_MAX), waiting: desk.waiting.slice(JOINT_BATCH_MAX) };
}
/** What was on its way did not arrive, or nobody knows: it goes again. */
export const unsent = (desk: Desk): Desk => (desk.sent.length === 0 ? desk : { ...desk, sent: [], waiting: queued(desk.sent, desk.waiting, () => true) });

/** Takes in what the server kept, its answers and what it tells of the others alike, whichever comes first. */
export function heard(desk: Desk, step: JointStep): Desk {
  let kept = desk.kept;
  let early = [...desk.early, step];
  for (let took = true; took; ) {
    took = false;
    for (const one of early) {
      const next = boardWith(kept, one);
      if (!next) continue;
      kept = next;
      early = early.filter((other) => other !== one);
      took = true;
      break;
    }
  }
  return { ...desk, kept, early };
}
/** Whether something came first that is not here yet. */
export const isBehind = (desk: Desk): boolean => desk.early.length > 0;

/** The server answered for what was on its way; what it refused is gone from the hand's steps too, as it never was. */
export function answered(desk: Desk, { refused, ...step }: JointChanged): Desk {
  const never = new Set(refused.flatMap(({ at }) => (desk.sent[at] ? [aboutOf(desk.sent[at])] : [])));
  const real = ({ forth }: Step): boolean => !forth.some((change) => never.has(aboutOf(change)));
  const now = step.seq > step.from ? heard(desk, step) : desk;
  return { ...now, sent: [], ...(never.size > 0 ? { before: now.before.filter(real), after: now.after.filter(real) } : {}) };
}

/** The desk caught up with the board as the server has it. */
export function caughtUp(desk: Desk, view: JointView): Desk {
  const kept = boardFrom(view, desk.kept);
  return { ...desk, kept, early: desk.early.filter((step) => step.seq > kept.seq) };
}

// ── how much room there is

/** What lies on one page and on all of them, in what a board is held to. */
export function loadsOn(board: JointBoard, page: string): { sheet: JointLoad; all: JointLoad } {
  const things = [...board.things.values()];
  return { sheet: jointLoad(things.filter((thing) => thing.page === page)), all: jointLoad(things) };
}

/** What there would be too much of with one more of this on the page; null while it fits. */
export function noRoomFor(board: JointBoard, page: string, what: JointWhat): DecorProblem | 'post-full' | null {
  const { sheet, all } = loadsOn(board, page);
  const points = pointsOf(what);
  const [onSheet, onAll] = [loadWith(sheet, what.kind, points), loadWith(all, what.kind, points)];
  // Another page helps only while the post itself has room.
  return jointFull(NO_LOAD, onAll) ? 'post-full' : jointFull(onSheet, onAll);
}

/** How many more lines and points a page takes. */
export function roomToDraw(board: JointBoard, page: string): { strokes: number; points: number } {
  const { sheet, all } = loadsOn(board, page);
  return {
    strokes: Math.max(0, Math.min(JOINT_SHEET.strokes - sheet.strokes, JOINT_ALL.strokes - all.strokes)),
    points: Math.max(0, Math.min(JOINT_SHEET.points - sheet.points, JOINT_ALL.points - all.points)),
  };
}
