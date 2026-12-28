import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER, isPlainDecor, type LetterDecor, type PaperPage, type PaperSticker, type PaperStroke } from './letter-paper.js';
import { checkPostDecor, moveStickers, parsePostDraft, postProblems, toCreatePostRequest, type PostContent, type PostDraft } from './post-composer.js';
import { PAGE_BREAK, bindPages, mixedPages, pageCount, pageDecor, pagesWith, stickersOnPictures } from './post-pages.js';

const paper = { style: 'lined', tone: 'cream', ink: 'navy' } as const;
const line: PaperStroke = { tool: 'pen', color: 'navy', width: 4, points: [10, 10, 40, 60] };
const bare: PaperPage = { strokes: [], notes: [] };
const rose = (on?: number): PaperSticker => ({ kind: 'rose', x: 500, y: 500, size: 200, turn: 0, ...(on === undefined ? {} : { on }) });
const pages = (...words: string[]): string => words.join(PAGE_BREAK);

/** Words, a picture with a caption, a poll, and a second picture. */
const body = pages('Silav!', 'Baxçeyê min', 'Kîjan xweştir e?', '');
const decor: LetterDecor = {
  paper, strokes: [line], notes: [],
  pages: [{ ...bare, stickers: [rose(0)], picture: 0 }, { ...bare, poll: true }, { ...bare, picture: 1 }],
};
const poll = { choices: ['Çay', 'Qehwe'], days: 1 as const };
const post: PostContent = { body, decor, pictures: [{}, {}], poll };
const codes = (over: PostContent = {}, limits = {}): string[] => postProblems({ ...post, ...over }, limits).map((p) => p.code);

describe('a post with pages of several kinds', () => {
  it('has its pictures and its poll on pages of their own', () => {
    expect(mixedPages(body, decor)?.map(({ words, on }) => [words, on.picture ?? (on.poll ? 'poll' : null)])).toEqual([
      ['Silav!', null], ['Baxçeyê min', 0], ['Kîjan xweştir e?', 'poll'], ['', 1],
    ]);
    expect(pageCount(body, decor)).toBe(4);
    expect(stickersOnPictures(decor)).toEqual([rose(0)]);
    // One page's sheet is a sheet: what else the page holds is not on it.
    expect(pageDecor(decor, 1)).toEqual({ paper, strokes: [], notes: [], stickers: [rose(0)] });
  });

  it('is not what a slideshow, a poll or a text of several pages is', () => {
    expect(mixedPages('Baxçe', { paper, ...bare })).toBeNull();
    expect(mixedPages(pages('Yek', 'Du'), { paper, ...bare, pages: [bare] })).toBeNull();
    expect(mixedPages('Baxçe', { paper, ...bare, picture: 0 })).toBeNull();
    expect(mixedPages(body, null)).toBeNull();
  });

  it('goes back together as it came apart, a picture first too', () => {
    const turned = [...mixedPages(body, decor)!].reverse();
    const bound = bindPages(turned, paper);
    expect(bound.decor.picture).toBe(1);
    expect(mixedPages(bound.body, bound.decor)).toEqual(turned);
    expect(isPlainDecor({ paper: DEFAULT_PAPER, ...bare, picture: 0 })).toBe(false);
  });

  it('may be posted, within the writer’s pages', () => {
    expect(codes()).toEqual([]);
    expect(codes({}, { maxPages: 3 })).toEqual(['TOO_MANY_PAGES']);
    expect(codes({ quoting: true })).toEqual(['TOO_MANY_PAGES']);
    expect(codes({ body: pages('Silav!', 'Baxçeyê min', ' ', '') })).toEqual(['POLL_NEEDS_QUESTION']);
    expect(codes({ body: '', decor: { paper, ...bare, picture: 0, pages: [{ ...bare, picture: 1 }] }, poll: null })).toEqual([]);
    // The same pictures and poll with nothing said of their pages are still one or the other.
    expect(codes({ body: 'Silav!', decor: null })).toEqual(['POLL_WITH_PICTURES']);
  });
});

describe('its paper as received', () => {
  const check = (raw: unknown, pictures = 2, asks = true) => checkPostDecor(raw, { pictures, poll: asks });
  const refused = (raw: unknown, pictures?: number, asks?: boolean): string => {
    const res = check(raw, pictures, asks);
    return res.ok ? 'kept' : res.problem;
  };
  const withPage = (at: number, page: object): unknown => ({ ...decor, pages: decor.pages!.map((p, i) => (i === at ? { ...p, ...page } : p)) });

  it('is kept as it is, without what is not known', () => {
    expect(check({ ...decor, mine: true })).toEqual({ ok: true, value: decor });
    expect(check({ paper, picture: 0, pages: [{}] }, 1, false)).toEqual({ ok: true, value: { paper, ...bare, picture: 0 } });
  });

  it('has every picture once, in order, and the poll on one page', () => {
    expect(refused(decor, 3)).toBe('shape');
    expect(refused(decor, 1)).toBe('shape');
    expect(refused(decor, 2, false)).toBe('shape');
    expect(refused(withPage(1, { poll: undefined }))).toBe('shape');
    expect(refused(withPage(2, { poll: true }))).toBe('shape');
    expect(refused(withPage(1, { poll: 'yes' }))).toBe('shape');
    expect(refused({ ...decor, pages: [...decor.pages!].reverse() })).toBe('shape');
    expect(refused({ ...decor, pages: Array.from({ length: 30 }, (_, i) => ({ picture: i })) }, 30, false)).toBe('shape');
  });

  it('has only stickers on a picture, and none of them on another', () => {
    expect(refused(withPage(0, { strokes: [line] }))).toBe('drawing-not-here');
    expect(refused(withPage(0, { stickers: [rose()] }))).toBe('drawing-not-here');
    expect(refused(withPage(0, { stickers: [rose(1)] }))).toBe('drawing-not-here');
    expect(refused(withPage(1, { stickers: [rose(0)] }))).toBe('shape');
  });
});

describe('its pictures', () => {
  it('that somebody is not sent take their pages with them, unless words are left there', () => {
    const without = (gone: string): ReturnType<typeof pagesWith> => pagesWith({ body, decor }, ['a', 'b'], ['a', 'b'].filter((key) => key !== gone));
    expect(without('')).toEqual({ body, decor });
    expect(without('b')).toEqual({ body: pages('Silav!', 'Baxçeyê min', 'Kîjan xweştir e?'), decor: { ...decor, pages: decor.pages!.slice(0, 2) } });
    const captioned = without('a');
    expect(captioned.body).toBe(body);
    expect(captioned.decor.pages).toEqual([bare, { ...bare, poll: true }, { ...bare, picture: 0 }]);
    expect(pagesWith({ body: pages('', ''), decor: { paper, ...bare, picture: 0, pages: [{ ...bare, picture: 1 }] } }, ['a', 'b'], [])).toEqual({ body: '', decor: { paper, ...bare } });
  });

  it('are counted anew with the stickers on them when their order changes', () => {
    const moved = moveStickers(decor, ['a', 'b'], ['b', 'a']);
    expect(moved.pages!.map((page) => page.picture)).toEqual([1, undefined, 0]);
    expect(stickersOnPictures(moved)).toEqual([rose(1)]);
    expect(moved.strokes).toEqual([line]);
    const less = moveStickers(decor, ['a', 'b'], ['b']);
    expect(less.pages!.map((page) => page.picture)).toEqual([undefined, undefined, 0]);
    expect(stickersOnPictures(less)).toEqual([]);
  });
});

describe('its draft', () => {
  const draft: PostDraft = {
    version: 1, type: null, title: '', body, meme: false, sourceCredit: '', savedAt: 1, decor, poll,
    pictures: ['a', 'b'].map((mediaKey) => ({ mediaKey, localUri: null, altText: '' })),
  };

  it('keeps its poll beside its pictures, and sends both', () => {
    expect(parsePostDraft(JSON.stringify(draft))?.poll).toEqual(poll);
    expect(parsePostDraft({ ...draft, decor: null })?.poll).toBeUndefined();
    expect(toCreatePostRequest(draft)).toMatchObject({ body: body.slice(0, -1), poll: { choices: poll.choices }, media: [{ mediaKey: 'a' }, { mediaKey: 'b' }] });
    expect(toCreatePostRequest({ ...draft, body: 'Silav!', decor: null })).not.toHaveProperty('poll');
  });
});
