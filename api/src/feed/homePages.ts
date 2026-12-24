import type { Run } from './homeCursor.js';

/**
 * How Home's pages follow one another, whatever order its posts are in: a page from Hevalo between them now and then,
 * oftener when few posts are left, and a place to rest after a good while. Pure, so it is tested without a database.
 */

/** Posts between two pages from Hevalo, and when fewer than FEW_LEFT are left to read. */
export const LEARN_EVERY = 8;
export const LEARN_EVERY_FEW = 5;
export const FEW_LEFT = 10;
/** Pages from Hevalo for a reader who has seen everything there is. */
export const LEARN_WHEN_EMPTY = 2;

export const START: Run = { posts: 0, sinceLearn: 0, learn: 0, paused: true };

export type Slot = 'post' | 'learn' | 'pause';

/** What comes next, with `left` posts still to come. A rest and a page from Hevalo never follow each other: the rest goes first. */
export function nextSlot(run: Run, left: number, pauseAfter: number): Slot {
  if (!run.paused && run.posts % pauseAfter === 0) return 'pause';
  if (!run.paused && run.sinceLearn >= (left < FEW_LEFT ? LEARN_EVERY_FEW : LEARN_EVERY)) return 'learn';
  return 'post';
}

/** The run once that page is shown. */
export function step(run: Run, slot: Slot): Run {
  if (slot === 'pause') return { ...run, paused: true };
  if (slot === 'learn') return { ...run, sinceLearn: 0, learn: run.learn + 1 };
  return { posts: run.posts + 1, sinceLearn: run.sinceLearn + 1, learn: run.learn, paused: false };
}

/** The next `size` pages, ending early where `left` posts run out. */
export function slots(from: Run, size: number, left: number, pauseAfter: number): { slots: Slot[]; run: Run } {
  const out: Slot[] = [];
  let run = from;
  let posts = left;
  while (out.length < size && posts > 0) {
    const slot = nextSlot(run, posts, pauseAfter);
    out.push(slot);
    run = step(run, slot);
    if (slot === 'post') posts -= 1;
  }
  return { slots: out, run };
}
