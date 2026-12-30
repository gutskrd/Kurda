import type { Run } from './homeCursor.js';

/**
 * How Home's pages follow one another, whatever order its posts are in: a page from Hevalo between them now and then,
 * oftener when few posts are left, somebody's day now and then too, and a place to rest after a good while. A page that is
 * no post always stands between two posts. Pure, so it is tested without a database.
 */

/** Posts between two pages from Hevalo, and when fewer than FEW_LEFT are left to read. */
export const LEARN_EVERY = 8;
export const LEARN_EVERY_FEW = 5;
export const FEW_LEFT = 10;
/** Posts between two days (dayOrder.ts), and before the first. */
export const DAY_EVERY = 8;
export const DAY_FIRST = 3;
/** Pages from Hevalo for a reader who has seen everything there is. */
export const LEARN_WHEN_EMPTY = 2;

export const START: Run = { posts: 0, sinceLearn: 0, sinceDay: DAY_EVERY - DAY_FIRST, learn: 0, paused: true };

export type Slot = 'post' | 'day' | 'learn' | 'pause';

/** What comes next, with `left` posts still to come and `days` of them. Where two would come at once the rest goes first, then the page from Hevalo. */
export function nextSlot(run: Run, left: number, pauseAfter: number, days = 0): Slot {
  if (run.paused || run.sinceDay === 0 || run.sinceLearn === 0) return 'post';
  if (run.posts % pauseAfter === 0) return 'pause';
  if (run.sinceLearn >= (left < FEW_LEFT ? LEARN_EVERY_FEW : LEARN_EVERY)) return 'learn';
  return days > 0 && run.sinceDay >= DAY_EVERY ? 'day' : 'post';
}

/** The run once that page is shown. */
export function step(run: Run, slot: Slot): Run {
  if (slot === 'pause') return { ...run, paused: true };
  if (slot === 'learn') return { ...run, sinceLearn: 0, learn: run.learn + 1 };
  if (slot === 'day') return { ...run, sinceDay: 0 };
  return { posts: run.posts + 1, sinceLearn: run.sinceLearn + 1, sinceDay: run.sinceDay + 1, learn: run.learn, paused: false };
}

/** The next `size` pages, ending early where `left` posts run out; `days` of somebody's day are there to stand between them. */
export function slots(from: Run, size: number, left: number, pauseAfter: number, days = 0): { slots: Slot[]; run: Run } {
  const out: Slot[] = [];
  let run = from;
  let posts = left;
  let ready = days;
  while (out.length < size && posts > 0) {
    const slot = nextSlot(run, posts, pauseAfter, ready);
    out.push(slot);
    run = step(run, slot);
    if (slot === 'post') posts -= 1;
    if (slot === 'day') ready -= 1;
  }
  return { slots: out, run };
}
