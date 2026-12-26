/**
 * A text written over several pages, turned like a slideshow's pictures. Its words are one body with a break between two
 * pages, so whatever reads a post's words (search, the word filter, mentions, the character count) reads every page. The
 * paper is one for the whole post; what is drawn, noted and stuck on a page after the first is kept in the decor's `pages`.
 */
import { letterProblem } from './letters.js';
import { isRecord, stripControlChars } from './sanitize.js';
import {
  DECOR_BYTES_MAX, DECOR_POINTS_MAX, DECOR_STROKES_MAX, checkLetterDecor, decorBytes,
  type DecorCheck, type LetterDecor, type LetterPaper, type PaperPage,
} from './letter-paper.js';

/** Between two pages in a post's body. Nobody can type one: it is a control character, which every other text loses. */
export const PAGE_BREAK = '\f';
/** Pages of one text, as many as a slideshow has pictures. */
export const POST_PAGES_MAX = 10;
/** Pages of one text by someone with Hevalo+ when they post it; a post keeps them if Hevalo+ later ends. */
export const POST_PAGES_MAX_PLUS = 30;
/** Pages of one text that may be drawn on: they are checked together as one picture, where each has to stay clear to see. */
export const DRAWN_PAGES_MAX = 10;

/** How many pages this person may write on now. */
export const postPagesMax = (plus: boolean): number => (plus ? POST_PAGES_MAX_PLUS : POST_PAGES_MAX);

/** The words of each page of a body, as they stand. */
export const splitPages = (body: string | null | undefined): string[] => (body ?? '').split(PAGE_BREAK);

/** A body read in one run, for whatever shows or checks a post's words without turning pages. */
export const inOneRun = (body: string): string => body.replaceAll(PAGE_BREAK, '\n\n');

/** A body with the words of one of its pages, counted from 0, written anew; a break pasted among them is a new line. */
export const withPageWords = (body: string, page: number, words: string): string =>
  splitPages(body).map((now, i) => (i === page ? words.replaceAll(PAGE_BREAK, '\n') : now)).join(PAGE_BREAK);

/** A body as the server keeps it: each page cleaned as a text is, and no page without words at its end. */
export function cleanPostBody(body: string | null | undefined): string {
  const pages = splitPages(body).map((page) => stripControlChars(page).trim());
  while (pages.length > 1 && !pages[pages.length - 1]) pages.pop();
  return pages.join(PAGE_BREAK);
}

/** A body's length as the counter shows it and the server counts it: its pages' words, the breaks left out. */
export const postBodyLength = (body: string | null | undefined): number => splitPages(cleanPostBody(body)).reduce((sum, page) => sum + page.length, 0);

/** What a page holds when nothing is on its paper. */
export const BARE_PAGE: PaperPage = { strokes: [], notes: [] };

/** Everything on a decor's paper, page by page. */
export const paperPages = (decor: LetterDecor | null | undefined): PaperPage[] => {
  if (!decor) return [BARE_PAGE];
  const { paper, strokes, notes, stickers, pages = [] } = decor;
  return [{ ...(paper.text === undefined ? {} : { text: paper.text }), strokes, notes, ...(stickers ? { stickers } : {}) }, ...pages];
};

/** Whether nothing is drawn, noted or stuck on a page. */
export const isBarePage = (page: PaperPage): boolean => page.strokes.length === 0 && page.notes.length === 0 && !page.stickers?.length;

/** How many pages a post has: a drawing alone makes a page, as words do. */
export const pageCount = (body: string | null | undefined, decor?: Pick<LetterDecor, 'pages'> | null): number =>
  Math.max(splitPages(cleanPostBody(body)).length, 1 + (decor?.pages?.length ?? 0));

/** The paper with its words written this large, or as large as each reader's sheet finds best. */
function withText(paper: LetterPaper, text: LetterPaper['text']): LetterPaper {
  const sheet = { ...paper, text };
  if (text === undefined) delete sheet.text;
  return sheet;
}

/** One page's paper with what is on it, as a decor of its own; `page` counts from 0. */
export function pageDecor(decor: LetterDecor, page: number): LetterDecor {
  const { text, ...on } = paperPages(decor)[page] ?? BARE_PAGE;
  return { paper: withText(decor.paper, text), ...on };
}

/** A page as it is written: its words, and what is on its paper. */
export interface WrittenPage {
  words: string;
  on: PaperPage;
}

/** A post's pages as they are written, the first one always there. */
export function writtenPages(body: string | null | undefined, decor?: LetterDecor | null): WrittenPage[] {
  const words = splitPages(body);
  const on = paperPages(decor);
  return Array.from({ length: Math.max(words.length, on.length) }, (_, i) => ({ words: words[i] ?? '', on: on[i] ?? BARE_PAGE }));
}

/** Pages put back together as a post keeps them, on this paper. */
export function bindPages(pages: readonly WrittenPage[], paper: LetterPaper): { body: string; decor: LetterDecor } {
  const [first = BARE_PAGE, ...rest] = pages.map((page) => page.on);
  while (rest.length > 0 && isBarePage(rest[rest.length - 1]!)) rest.pop();
  const { text, ...on } = first;
  return {
    body: pages.map((page) => page.words).join(PAGE_BREAK),
    decor: { paper: withText(paper, text), ...on, ...(rest.length > 0 ? { pages: rest } : {}) },
  };
}

/** Whether a page has neither words nor anything on its paper. */
export const isEmptyPage = (page: WrittenPage): boolean => !stripControlChars(page.words).trim() && isBarePage(page.on);

/** The pages worth posting: those with something on them, or one empty page when none has. */
export function filledPages(pages: readonly WrittenPage[]): WrittenPage[] {
  const filled = pages.filter((page) => !isEmptyPage(page));
  return filled.length > 0 ? filled : pages.slice(0, 1);
}

/**
 * The pages after the first in a post's decor as received, each checked as a letter's sheet is, and all of them with the
 * first against one post's limits. Bare pages at the end are left out, their words standing in the body alone.
 */
export function checkPages(raw: unknown, first: LetterDecor): DecorCheck {
  if (raw === undefined || raw === null) return { ok: true, value: first };
  if (!Array.isArray(raw) || raw.length >= POST_PAGES_MAX_PLUS) return { ok: false, problem: 'shape' };
  const pages: PaperPage[] = [];
  for (const asked of raw as unknown[]) {
    if (!isRecord(asked)) return { ok: false, problem: 'shape' };
    const { text, strokes, notes, stickers } = asked;
    const checked = checkLetterDecor({ paper: { ...first.paper, text }, strokes, notes, stickers }, { strokes: true });
    if (!checked.ok) return checked;
    pages.push(paperPages(checked.value)[0]!);
  }
  while (pages.length > 0 && isBarePage(pages[pages.length - 1]!)) pages.pop();
  if (pages.length === 0) return { ok: true, value: first };

  const value: LetterDecor = { ...first, pages };
  const all = paperPages(value);
  const lines = all.flatMap((page) => page.strokes);
  if (lines.length > DECOR_STROKES_MAX || all.filter((page) => page.strokes.length > 0).length > DRAWN_PAGES_MAX) return { ok: false, problem: 'too-many-strokes' };
  if (lines.reduce((sum, line) => sum + line.points.length / 2, 0) > DECOR_POINTS_MAX) return { ok: false, problem: 'too-many-points' };
  // A number split across the notes of several pages is still a number.
  const together = letterProblem(all.flatMap((page) => page.notes.map((note) => note.text)).join(' '));
  if (together === 'contact') return { ok: false, problem: 'note-contact' };
  if (together === 'link') return { ok: false, problem: 'note-link' };
  return decorBytes(value) > DECOR_BYTES_MAX ? { ok: false, problem: 'too-big' } : { ok: true, value };
}
