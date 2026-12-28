/**
 * A text written over several pages, turned like a slideshow's pictures. Its words are one body with a break between two
 * pages, so whatever reads a post's words (search, the word filter, mentions, the character count) reads every page. The
 * paper is one for the whole post; what is drawn, noted and stuck on a page after the first is kept in the decor's `pages`.
 *
 * A page may also hold one of the post's pictures or its poll (`PageHold`): a post is then made of pages of several kinds,
 * each picture on a page of its own, in order. A slideshow and a poll alone have one page and hold nothing. In a post several
 * people made together the pictures lie on the paper, one page or more.
 */
import { letterProblem } from './letters.js';
import { isRecord, stripControlChars } from './sanitize.js';
import {
  ONE_HAND, PHOTOS_MAX, checkLetterDecor, decorBytes, readPhotos,
  type DecorCheck, type DecorLimits, type LetterDecor, type LetterPaper, type PageHold, type PaperPage, type PaperSticker,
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
  return [{ ...(paper.text === undefined ? {} : { text: paper.text }), strokes, notes, ...(stickers ? { stickers } : {}), ...holdOf(decor) }, ...pages];
};

const holdOf = ({ picture, poll, photos }: PageHold): PageHold => ({
  ...(picture === undefined ? {} : { picture }),
  ...(poll ? { poll } : {}),
  ...(photos?.length ? { photos } : {}),
});
const laid = ({ photos }: PageHold): boolean => Boolean(photos?.length);
const holds = (page: PageHold): boolean => page.picture !== undefined || Boolean(page.poll) || laid(page);

/** What each of a post's pages holds where they are of several kinds, for whoever knows how many it has; null for any other post. */
export function pageHolds(decor: LetterDecor | null | undefined, pages = 1): PageHold[] | null {
  if (!decor || (pages < 2 && !laid(decor))) return null;
  const on = paperPages(decor);
  return on.some(holds) ? Array.from({ length: pages }, (_, i) => holdOf(on[i] ?? {})) : null;
}

/** Whether nothing is drawn, noted or stuck on a page, and it holds nothing. */
export const isBarePage = (page: PaperPage): boolean =>
  page.strokes.length === 0 && page.notes.length === 0 && !page.stickers?.length && !holds(page);

/** The stickers on a post's pictures, wherever those stand. */
export const stickersOnPictures = (decor: Pick<LetterDecor, 'stickers' | 'pages'> | null | undefined): PaperSticker[] =>
  decor ? [decor, ...(decor.pages ?? [])].flatMap((page) => (page.stickers ?? []).filter((s) => s.on !== undefined)) : [];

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
  const { text, strokes, notes, stickers, photos } = paperPages(decor)[page] ?? BARE_PAGE;
  return { paper: withText(decor.paper, text), strokes, notes, ...(stickers ? { stickers } : {}), ...(photos ? { photos } : {}) };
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

/** A post's pages where they are of several kinds, or null for any other post. */
export function mixedPages(body: string | null | undefined, decor?: LetterDecor | null): WrittenPage[] | null {
  if (!decor || !paperPages(decor).some(holds)) return null;
  const pages = writtenPages(cleanPostBody(body), decor);
  return pages.length > 1 || laid(pages[0]!.on) ? pages : null;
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
 * A post for somebody who is sent only some of its pictures: `from` names each picture in the order the post counts them,
 * and `to` those sent. Pictures and the stickers on them are counted along those sent. A page whose picture is not among
 * them keeps its words, and without any it goes; one with prints on it loses those prints alone.
 */
export function pagesWith(post: { body: string; decor: LetterDecor }, from: readonly string[], to: readonly string[]): { body: string; decor: LetterDecor } {
  const pages = writtenPages(post.body, post.decor).flatMap((page): WrittenPage[] => {
    const { picture, stickers, photos, ...rest } = page.on;
    const placeOf = (n: number): number => to.indexOf(from[n] ?? '');
    if (photos) {
      const left = photos.flatMap((p) => (placeOf(p.picture) < 0 ? [] : [{ ...p, picture: placeOf(p.picture) }]));
      return [{ words: page.words, on: { ...rest, ...(stickers ? { stickers } : {}), ...(left.length > 0 ? { photos: left } : {}) } }];
    }
    if (picture === undefined) return [page];
    const at = placeOf(picture);
    if (at < 0) return page.words.trim() ? [{ words: page.words, on: rest }] : [];
    return [{ words: page.words, on: { ...rest, picture: at, ...(stickers ? { stickers: stickers.map((s) => ({ ...s, on: at })) } : {}) } }];
  });
  return bindPages(pages.length > 0 ? pages : [{ words: '', on: BARE_PAGE }], post.decor.paper);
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
  return boundPages(first, pages);
}

/** Whether a decor as received has a page that holds something. */
export const holdsAnything = (raw: unknown): boolean =>
  isRecord(raw) && [raw, ...(Array.isArray(raw.pages) ? (raw.pages as unknown[]) : [])].some((page) => isRecord(page) && ((page.picture ?? null) !== null || (page.poll ?? null) !== null || (page.photos ?? null) !== null));

/**
 * The decor of a post whose pages are of several kinds, as received: every one of its `pictures` on a page of its own, in
 * order, with nothing beside it but its caption and the stickers on it, or laid on a page's paper, and its poll, if it has
 * one, on one of the others. `limits` are one sheet's and `all` those of the whole post.
 */
export function checkMixedPages(
  raw: unknown,
  { pictures, poll, limits = ONE_HAND, all = ONE_HAND }: { pictures: number; poll: boolean; limits?: DecorLimits; all?: DecorLimits },
): DecorCheck {
  if (!isRecord(raw) || !isRecord(raw.paper)) return { ok: false, problem: 'shape' };
  const rest = raw.pages ?? [];
  if (!Array.isArray(rest) || rest.length >= POST_PAGES_MAX_PLUS) return { ok: false, problem: 'shape' };
  let [placed, polls] = [0, 0];
  const sheets: LetterDecor[] = [];
  for (const [i, asked] of [raw, ...(rest as unknown[])].entries()) {
    if (!isRecord(asked)) return { ok: false, problem: 'shape' };
    const hold = { picture: asked.picture ?? undefined, poll: asked.poll ?? undefined };
    const pictured = hold.picture !== undefined;
    if ((pictured && (hold.picture !== placed || hold.poll !== undefined)) || (hold.poll !== undefined && hold.poll !== true)) return { ok: false, problem: 'shape' };
    const prints = asked.photos ?? undefined;
    const photos = prints === undefined ? undefined : readPhotos(prints, placed);
    if (photos === null || (photos && (pictured || hold.poll))) return { ok: false, problem: Array.isArray(prints) && prints.length > PHOTOS_MAX ? 'too-many-photos' : 'shape' };
    const paper = i === 0 ? raw.paper : { ...raw.paper, text: asked.text };
    const checked = checkLetterDecor({ paper, strokes: asked.strokes, notes: asked.notes, stickers: asked.stickers }, { strokes: !pictured, pictures: pictured ? pictures : 0, limits });
    if (!checked.ok) return checked;
    if (pictured && (checked.value.notes.length > 0 || checked.value.stickers?.some((s) => s.on !== placed))) return { ok: false, problem: 'drawing-not-here' };
    sheets.push({ ...checked.value, ...(pictured ? { picture: placed } : {}), ...(hold.poll ? { poll: true as const } : {}), ...(photos ? { photos } : {}) });
    placed += pictured ? 1 : (photos?.length ?? 0);
    if (hold.poll) polls += 1;
  }
  if (placed !== pictures || polls !== (poll ? 1 : 0)) return { ok: false, problem: 'shape' };
  return boundPages(sheets[0]!, sheets.slice(1).map((sheet) => paperPages(sheet)[0]!), all);
}

/** The first sheet with the others behind it, all together against one post's limits; bare pages at the end are left out. */
function boundPages(first: LetterDecor, pages: PaperPage[], limits = ONE_HAND): DecorCheck {
  while (pages.length > 0 && isBarePage(pages[pages.length - 1]!)) pages.pop();
  if (pages.length === 0) return { ok: true, value: first };

  const value: LetterDecor = { ...first, pages };
  const all = paperPages(value);
  const lines = all.flatMap((page) => page.strokes);
  if (lines.length > limits.strokes || all.filter((page) => page.strokes.length > 0).length > DRAWN_PAGES_MAX) return { ok: false, problem: 'too-many-strokes' };
  if (lines.reduce((sum, line) => sum + line.points.length / 2, 0) > limits.points) return { ok: false, problem: 'too-many-points' };
  // A number split across the notes of several pages is still a number.
  const together = letterProblem(all.flatMap((page) => page.notes.map((note) => note.text)).join(' '));
  if (together === 'contact') return { ok: false, problem: 'note-contact' };
  if (together === 'link') return { ok: false, problem: 'note-link' };
  return decorBytes(value) > limits.bytes ? { ok: false, problem: 'too-big' } : { ok: true, value };
}
