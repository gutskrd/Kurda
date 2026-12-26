/** A post's paper as the service reads it: what is kept, what is refused, and what an edit changes. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER, type LetterDecor, type PaperNote, type PaperStroke } from '@kurda/shared';
import { changedWords, checkCreate, checkEdit, isNewDrawing, postDecor, postWords, strokesKey, type LibraryPost } from './service.js';

const post = (over: Partial<LibraryPost> = {}): LibraryPost => ({
  id: 'p1', authorId: 'u1', authorRole: 'user', type: 'gotin', title: null, body: 'Silav', audioMediaId: null,
  language: 'kmr', status: 'published', viewCount: 0, commentCount: 0, createdAt: new Date(0), updatedAt: new Date(0),
  publishedAt: new Date(0), media: [], meme: false, sourceCredit: null, decor: null, replyRule: 'anyone', quoteOf: null, pollChoices: null, tags: [],
  ...over,
});
const picture = (mediaKey: string) => ({ mediaKey, altText: null, width: 10, height: 10, state: 'clear' as const });
const line = (over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 4, points: [100, 200, 300, 400], ...over });
const note = (text: string): PaperNote => ({ text, x: 500, y: 300, size: 'm', color: 'sun', turn: 0 });
const decor = (over: Partial<LetterDecor> = {}): LetterDecor => ({ paper: { style: 'grid', tone: 'sky', ink: 'teal' }, strokes: [], notes: [], ...over });

describe('the paper a post is kept on', () => {
  it('keeps nothing for a post sent without one, or with plain paper and the app’s own face', () => {
    expect(postDecor(undefined, 0)).toEqual({ ok: true, decor: null });
    expect(postDecor(null, 0)).toEqual({ ok: true, decor: null });
    expect(postDecor({ paper: DEFAULT_PAPER, strokes: [], notes: [] }, 0)).toEqual({ ok: true, decor: null });
    expect(postDecor({ paper: { ...DEFAULT_PAPER, font: 'clean' } }, 0)).toEqual({ ok: true, decor: null });
  });

  it('keeps a chosen paper and face, over pictures too', () => {
    const face = { paper: { ...DEFAULT_PAPER, font: 'hand' } };
    expect(postDecor(face, 0)).toEqual({ ok: true, decor: { paper: { ...DEFAULT_PAPER, font: 'hand' }, strokes: [], notes: [] } });
    expect(postDecor(decor(), 2)).toEqual({ ok: true, decor: decor() });
  });

  it('refuses a drawing or notes on a post with pictures, and anything that is not a paper', () => {
    expect(postDecor(decor({ strokes: [line()] }), 1)).toEqual({ ok: false, problem: 'drawing-not-here' });
    expect(postDecor(decor({ notes: [note('Silav')] }), 1)).toEqual({ ok: false, problem: 'drawing-not-here' });
    expect(postDecor({ paper: { style: 'lined' } }, 0)).toEqual({ ok: false, problem: 'shape' });
    expect(postDecor('lined', 0)).toEqual({ ok: false, problem: 'shape' });
  });
});

describe('a new post on paper', () => {
  it('is a post with only a drawing on it, but not with only notes', () => {
    const drawn = decor({ strokes: [line()] });
    expect(checkCreate({ body: '', decor: drawn })).toEqual({ ok: true, decor: drawn });
    expect(checkCreate({ body: '', decor: decor({ notes: [note('Silav')] }) })).toEqual({ ok: false, problem: { code: 'EMPTY_POST' } });
  });

  it('answers a drawing over pictures, or a way to be reached in a note, with the paper’s problem', () => {
    expect(checkCreate({ body: 'x', media: [{ mediaKey: 'a' }], decor: decor({ strokes: [line()] }) })).toEqual({
      ok: false,
      problem: { decor: 'drawing-not-here' },
    });
    expect(checkCreate({ body: 'x', decor: decor({ notes: [note('0750 123 4567')] }) })).toEqual({ ok: false, problem: { decor: 'note-contact' } });
  });

  it('screens the words on its notes with the rest', () => {
    const checked = checkCreate({ body: 'Rêz', decor: decor({ notes: [note('  Silav  '), note('Bi xêr')] }) });
    expect(checked.ok && postWords({ body: 'Rêz', decor: checked.decor })).toBe('Rêz\nSilav\nBi xêr');
  });
});

describe('an edit to a post’s paper', () => {
  const drawn = post({ body: '', decor: decor({ strokes: [line()], notes: [note('Silav')] }) });

  it('keeps the paper when the edit leaves it out, and makes the post plain with null', () => {
    expect(checkEdit(drawn, { title: 'Nav', type: 'story' })).toEqual({ ok: true, decor: drawn.decor });
    expect(checkEdit(post({ decor: decor() }), { decor: null })).toEqual({ ok: true, decor: null });
    // a drawing-only post with its drawing taken off is empty
    expect(checkEdit(drawn, { decor: null })).toEqual({ ok: false, problem: { code: 'EMPTY_POST' } });
  });

  it('refuses pictures on a post that keeps its drawing or notes, not on one that gives them up', () => {
    const withWords = { ...drawn, body: 'Rêz' };
    expect(checkEdit(withWords, { media: [{ mediaKey: 'a' }] })).toEqual({ ok: false, problem: { decor: 'drawing-not-here' } });
    expect(checkEdit(withWords, { media: [{ mediaKey: 'a' }], decor: null })).toEqual({ ok: true, decor: null });
    expect(checkEdit(withWords, { media: [{ mediaKey: 'a' }], decor: decor() })).toEqual({ ok: true, decor: decor() });
    // a pictured post keeps its paper through edits that leave its pictures on
    const pictured = post({ media: [picture('a')], decor: decor() });
    expect(checkEdit(pictured, { body: 'Nû' })).toEqual({ ok: true, decor: decor() });
  });

  it('counts a note as new words only when it was not on the paper before', () => {
    const noted = post({ decor: decor({ notes: [note('Silav')] }) });
    expect(changedWords(noted, { decor: decor({ notes: [note('Silav'), note('Rojbaş')] }) })).toBe('Rojbaş');
    expect(changedWords(noted, { decor: decor({ notes: [{ ...note('Silav'), x: 10 }] }) })).toBe('');
    expect(changedWords(noted, { body: 'Silav' })).toBe('');
    // a paper refused for its notes adds no words to screen; the refusal answers it
    expect(changedWords(noted, { decor: decor({ notes: [note('0750 123 4567')] }) })).toBe('');
  });
});

describe('a new drawing', () => {
  it('reads the same lines in any key order as the same drawing', () => {
    const stored = decor({ strokes: [line()] });
    const resent = JSON.parse('{"strokes":[{"points":[100,200,300,400],"width":4,"color":"navy","tool":"pen"}]}') as LetterDecor;
    expect(strokesKey(resent)).toBe(strokesKey(stored));
    expect(isNewDrawing(post({ decor: stored }), decor({ strokes: [line()] }))).toBe(false);
  });

  it('is new lines, not taking lines off or changing only the paper', () => {
    const current = post({ decor: decor({ strokes: [line()] }) });
    expect(isNewDrawing(current, decor({ strokes: [line(), line({ tool: 'pencil', width: 3 })] }))).toBe(true);
    expect(isNewDrawing(current, decor({ strokes: [line({ color: 'crimson' })] }))).toBe(true);
    expect(isNewDrawing(current, decor())).toBe(false);
    expect(isNewDrawing(current, null)).toBe(false);
    expect(isNewDrawing(current, { ...decor({ strokes: [line()] }), paper: DEFAULT_PAPER })).toBe(false);
  });
});

describe('a text of several pages', () => {
  const paged = decor({ pages: [{ strokes: [line()], notes: [note('Silav')] }] });

  it('is a post with something on any of its pages', () => {
    expect(checkCreate({ body: '', decor: paged })).toEqual({ ok: true, decor: paged });
    expect(postWords({ body: 'Yek\fDu', decor: paged })).toBe('Yek\n\nDu\nSilav');
  });

  it('has the new notes of any page screened, and the words of a page changed', () => {
    const current = post({ body: 'Yek\fDu', decor: paged });
    expect(changedWords(current, { body: 'Yek\fDu ' })).toBe('');
    expect(changedWords(current, { body: 'Yek\fSê' })).toBe('Yek\n\nSê');
    expect(changedWords(current, { decor: { ...paged, pages: [paged.pages![0], { strokes: [], notes: [note('Rojbaş')] }] } })).toBe('Rojbaş');
  });

  it('has the same drawing with an empty page put before it', () => {
    const moved = decor({ pages: [{ strokes: [], notes: [] }, paged.pages![0]!] });
    expect(isNewDrawing(post({ decor: paged }), moved)).toBe(false);
    expect(isNewDrawing(post({ decor: decor() }), moved)).toBe(true);
  });
});
