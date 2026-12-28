import { describe, expect, it } from 'vitest';
import {
  DRAWN_PAGES_MAX, PAGE_BREAK, POST_PAGES_MAX, POST_PAGES_MAX_PLUS, bindPages, cleanPostBody, filledPages, inOneRun, isEmptyPage, pageCount, pageDecor, paperPages,
  postBodyLength, postPagesMax, splitPages, withPageWords, writtenPages,
} from './post-pages.js';
import { DECOR_POINTS_MAX, DECOR_STROKES_MAX, DEFAULT_PAPER, NOTES_MAX, isPlainDecor, type LetterDecor, type PaperPage, type PaperStroke } from './letter-paper.js';
import { checkPostDecor, isEmptyDraft, emptyPostDraft, postProblems, toCreatePostRequest } from './post-composer.js';
import { PAGE_TEXT_CHARS, pageWords } from './home-feed.js';

const paper = { style: 'lined', tone: 'cream', ink: 'navy', text: 50 } as const;
const line = (points = [10, 10, 40, 60]): PaperStroke => ({ tool: 'pen', color: 'navy', width: 4, points });
const note = (text: string) => ({ text, x: 200, y: 200, size: 'm' as const, color: 'crimson' as const, turn: 0 });
const rose = { kind: 'rose' as const, x: 500, y: 500, size: 200, turn: 0 };
const drawn: PaperPage = { strokes: [line()], notes: [] };
const decor = (pages?: PaperPage[]): LetterDecor => ({ paper, strokes: [], notes: [], ...(pages ? { pages } : {}) });
const pages = (...words: string[]): string => words.join(PAGE_BREAK);
const check = (raw: unknown) => checkPostDecor(raw, { pictures: 0 });

describe('the words of a text of several pages', () => {
  it('is one body, each page cleaned by itself', () => {
    expect(cleanPostBody(pages('  Yek \n', '\u0007 Du', ' Sê  '))).toBe(pages('Yek', 'Du', 'Sê'));
    expect(splitPages(pages('Yek', 'Du'))).toEqual(['Yek', 'Du']);
    expect(splitPages(null)).toEqual(['']);
  });

  it('is written a page at a time, and a break pasted into one is only a new line there', () => {
    expect(withPageWords(pages('Yek', 'Du'), 1, 'Sê')).toBe(pages('Yek', 'Sê'));
    expect(withPageWords(pages('Yek', 'Du'), 0, `Yek${PAGE_BREAK}nîv`)).toBe(pages('Yek\nnîv', 'Du'));
    expect(withPageWords('', 0, 'Yek')).toBe('Yek');
  });

  it('keeps a page without words between others, and none at the end', () => {
    expect(cleanPostBody(pages('', 'Du', '', 'Çar', ' ', ''))).toBe(pages('', 'Du', '', 'Çar'));
    expect(cleanPostBody(pages(' ', ''))).toBe('');
  });

  it('counts every page’s words and no break', () => {
    expect(postBodyLength(pages('Yek ', ' Du'))).toBe(5);
    expect(postBodyLength(null)).toBe(0);
  });

  it('reads in one run where pages are not turned', () => {
    expect(inOneRun(pages('Yek', 'Du'))).toBe('Yek\n\nDu');
  });
});

describe('a post’s pages', () => {
  it('are as many as its words or its paper has', () => {
    expect(pageCount('Yek')).toBe(1);
    expect(pageCount(pages('Yek', 'Du'), decor())).toBe(2);
    expect(pageCount('Yek', decor([drawn, drawn]))).toBe(3);
    expect(pageCount(null, null)).toBe(1);
  });

  it('each stand on the post’s paper with what is on them', () => {
    const whole = decor([{ text: 44, strokes: [line()], notes: [], stickers: [rose] }]);
    expect(pageDecor(whole, 0)).toEqual({ paper, strokes: [], notes: [] });
    expect(pageDecor(whole, 1)).toEqual({ paper: { ...paper, text: 44 }, strokes: [line()], notes: [], stickers: [rose] });
    const print = { picture: 1, x: 400, y: 400, size: 520, turn: 0 };
    expect(pageDecor({ paper, strokes: [], notes: [], pages: [{ strokes: [], notes: [], photos: [print] }] }, 1)?.photos).toEqual([print]);
    expect(pageDecor(whole, 2)).toEqual({ paper: { style: 'lined', tone: 'cream', ink: 'navy' }, strokes: [], notes: [] });
  });

  it('come apart and go back together as they were', () => {
    const [body, whole] = [pages('Yek', '', 'Sê'), decor([drawn])];
    const apart = writtenPages(body, whole);
    expect(apart.map((p) => p.words)).toEqual(['Yek', '', 'Sê']);
    expect(apart[1]!.on).toEqual(drawn);
    expect(bindPages(apart, paper)).toEqual({ body, decor: whole });
  });

  it('lose the empty ones when posted, whatever stands after them', () => {
    const apart = writtenPages(pages('', 'Du', ' ', ''), decor([{ strokes: [], notes: [] }, { strokes: [], notes: [] }, drawn]));
    expect(filledPages(apart).map((p) => p.words)).toEqual(['Du', '']);
    expect(bindPages(filledPages(apart), paper)).toEqual({ body: pages('Du', ''), decor: { ...decor([drawn]), paper: { style: 'lined', tone: 'cream', ink: 'navy' } } });
    expect(filledPages(writtenPages('', null))).toHaveLength(1);
    expect(isEmptyPage(writtenPages(' \n', null)[0]!)).toBe(true);
  });
});

describe('the paper of several pages as received', () => {
  it('is kept page by page, without bare pages at the end', () => {
    const res = check({ ...decor(), pages: [{ text: 44, strokes: [], notes: [], mine: true }, { ...drawn, notes: [note(' Silav  heval ')] }, { strokes: [], notes: [] }, {}] });
    expect(res).toEqual({ ok: true, value: decor([{ text: 44, strokes: [], notes: [] }, { strokes: [line()], notes: [note('Silav heval')] }]) });
    expect(check({ ...decor(), pages: [{}] })).toEqual({ ok: true, value: decor() });
    expect(check({ ...decor(), pages: null })).toEqual({ ok: true, value: decor() });
  });

  it('makes a decor worth keeping even on the plain paper', () => {
    const plain: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [] };
    expect(isPlainDecor(plain)).toBe(true);
    expect(isPlainDecor({ ...plain, pages: [drawn] })).toBe(false);
  });

  it('is refused for what a sheet is refused for', () => {
    const refused = (raw: unknown): string => {
      const res = check(raw);
      return res.ok ? 'kept' : res.problem;
    };
    expect(refused({ ...decor(), pages: 'two' })).toBe('shape');
    expect(refused({ ...decor(), pages: [null] })).toBe('shape');
    expect(refused({ ...decor(), pages: [{ text: 7 }] })).toBe('shape');
    expect(refused({ ...decor(), pages: Array.from({ length: POST_PAGES_MAX_PLUS }, () => drawn) })).toBe('shape');
    expect(refused({ ...decor(), pages: [{ notes: Array.from({ length: NOTES_MAX + 1 }, () => note('Silav')) }] })).toBe('too-many-notes');
    expect(refused({ ...decor(), pages: [{ stickers: [{ ...rose, on: 0 }] }] })).toBe('shape');
  });

  it('has one post’s lines and points for all its pages together', () => {
    const half = { strokes: Array.from({ length: DECOR_STROKES_MAX / 2 + 1 }, () => line()), notes: [] };
    expect(check({ ...decor([half]), strokes: half.strokes })).toEqual({ ok: false, problem: 'too-many-strokes' });
    const long = { strokes: [line(Array.from({ length: DECOR_POINTS_MAX + 2 }, () => 9))], notes: [] };
    expect(check(decor([long, long]))).toEqual({ ok: false, problem: 'too-many-points' });
    expect(check(decor(Array.from({ length: DRAWN_PAGES_MAX }, () => drawn))).ok).toBe(true);
    expect(check({ ...decor(Array.from({ length: DRAWN_PAGES_MAX }, () => drawn)), strokes: [line()] })).toEqual({ ok: false, problem: 'too-many-strokes' });
  });

  it('reads the notes of all pages together for a number', () => {
    expect(check({ ...decor([{ strokes: [], notes: [note('765 43 21')] }]), notes: [note('+49 151')] })).toEqual({ ok: false, problem: 'note-contact' });
  });

  it('has no pages beside pictures', () => {
    expect(checkPostDecor(decor([drawn]), { pictures: 2 })).toEqual({ ok: true, value: decor() });
    expect(paperPages(null)).toHaveLength(1);
  });
});

describe('posting several pages', () => {
  const many = (n: number): string => pages(...Array.from({ length: n }, (_, i) => `Rûpel ${i + 1}`));
  const codes = (post: Parameters<typeof postProblems>[0], limits = {}): string[] => postProblems(post, limits).map((p) => p.code);

  it('is for as many as the writer’s plan has', () => {
    expect(codes({ body: many(POST_PAGES_MAX) })).toEqual([]);
    expect(postProblems({ body: many(POST_PAGES_MAX + 1) })).toEqual([{ code: 'TOO_MANY_PAGES', max: POST_PAGES_MAX }]);
    expect(codes({ body: many(POST_PAGES_MAX + 1) }, { maxPages: postPagesMax(true) })).toEqual([]);
    expect(codes({ body: 'Yek', decor: decor(Array.from({ length: POST_PAGES_MAX }, () => drawn)), drawn: true })).toEqual(['TOO_MANY_PAGES']);
  });

  it('is for words alone: not beside pictures, a poll or a quote', () => {
    const one = { code: 'TOO_MANY_PAGES', max: 1 };
    expect(postProblems({ body: many(2), pictures: [{}] })).toEqual([one]);
    expect(postProblems({ body: many(2), quoting: true })).toEqual([one]);
    expect(postProblems({ body: many(2), poll: { choices: ['Erê', 'Na'], days: 1 } as never })).toContainEqual(one);
  });

  it('counts the words of all of them, and none of them empty', () => {
    expect(codes({ body: pages('a'.repeat(1_600), 'b'.repeat(1_600)) })).toEqual(['TOO_LONG']);
    expect(codes({ body: PAGE_BREAK })).toEqual(['EMPTY_POST']);
  });

  it('sends the draft’s pages as one body', () => {
    const draft = { ...emptyPostDraft(0), body: pages(' Yek', 'Du ') };
    expect(toCreatePostRequest(draft)!.body).toBe(pages('Yek', 'Du'));
    expect(isEmptyDraft(draft)).toBe(false);
    expect(isEmptyDraft({ ...draft, body: PAGE_BREAK })).toBe(true);
    expect(isEmptyDraft({ ...draft, body: '', decor: decor([drawn]) })).toBe(false);
  });
});

describe('the pages on Home', () => {
  it('are sent the opening of each', () => {
    const long = 'peyv '.repeat(200);
    const words = pageWords(pages('Yek', '', long), 4);
    expect(words.text).toBe('Yek');
    expect(words.more).toHaveLength(3);
    expect(words.more![0]).toEqual({ text: null, goesOn: false });
    expect(words.more![1]!.goesOn).toBe(true);
    expect(words.more![1]!.text!.length).toBeLessThanOrEqual(PAGE_TEXT_CHARS);
    expect(words.more![2]).toEqual({ text: null, goesOn: false });
    expect(pageWords('Yek')).toEqual({ text: 'Yek', goesOn: false });
    expect(pageWords(null)).toEqual({ text: null, goesOn: false });
  });
});
