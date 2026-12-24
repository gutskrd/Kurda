import { PAGE_TEXT_CHARS, type PageWords } from '@kurda/shared';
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

/** How much of a body a page's words are cut from: room for what collapses out of it. */
export const WORDS_READ_CHARS = PAGE_TEXT_CHARS * 2;
/** The word a cut would fall in, left out whole unless it is very long. */
const WORD_CUT = /\s\S{1,40}$/u;

/** A post's words for its page, from its body as read (WORDS_READ_CHARS and one more): its lines kept, without the spare room around them. */
export function pageWords(body: string | null): PageWords {
  // Counted as Postgres counts characters, so an emoji is one.
  const readOn = body !== null && [...body].length > WORDS_READ_CHARS;
  const clean = (body ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (clean === '') return { text: null, goesOn: false };
  const chars = [...clean];
  if (chars.length <= PAGE_TEXT_CHARS && !readOn) return { text: clean, goesOn: false };
  const cut = chars.slice(0, PAGE_TEXT_CHARS).join('');
  const inWord = /\S/.test(chars[PAGE_TEXT_CHARS] ?? ' ');
  const word = inWord ? WORD_CUT.exec(cut) : null;
  return { text: cut.slice(0, word?.index).trimEnd(), goesOn: true };
}
