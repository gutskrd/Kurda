import { describe, expect, it } from 'vitest';
import { heightOf, pagesOf, pageWith, paragraphs, type Placed } from './flow';

const high = (sizes: Record<string, number>): ReadonlyMap<string, number> => new Map(Object.entries(sizes));
const names = (pages: ReadonlyArray<readonly Placed[]>): string[][] => pages.map((page) => page.map((p) => p.id));

describe('the book’s pages', () => {
  it('hold as many pieces as fit, with the room above a piece counted but at a page’s top', () => {
    const pieces: Placed[] = [{ id: 'a' }, { id: 'b', gap: 20 }, { id: 'c', gap: 20 }];
    expect(names(pagesOf(pieces, high({ a: 40, b: 40, c: 40 }), 100))).toEqual([['a', 'b'], ['c']]);
    expect(names(pagesOf(pieces, high({ a: 40, b: 40, c: 40 }), 160))).toEqual([['a', 'b', 'c']]);
    expect(heightOf(pieces, high({ a: 40, b: 40, c: 40 }))).toBe(160);
  });

  it('never end on a heading', () => {
    const pieces: Placed[] = [{ id: 'told' }, { id: 'title', heads: true }, { id: 'under', heads: true }, { id: 'word' }];
    expect(names(pagesOf(pieces, high({ told: 60, title: 10, under: 10, word: 30 }), 100))).toEqual([['told'], ['title', 'under', 'word']]);
  });

  it('begin anew where a piece asks for a page of its own', () => {
    const pieces: Placed[] = [{ id: 'opening', heads: true }, { id: 'tale', fresh: true }, { id: 'end' }];
    expect(names(pagesOf(pieces, high({ opening: 10, tale: 10, end: 10 }), 100))).toEqual([['opening'], ['tale', 'end']]);
  });

  it('give a piece higher than a page one of its own', () => {
    expect(names(pagesOf([{ id: 'a' }, { id: 'tall' }, { id: 'b' }], high({ a: 10, tall: 300, b: 10 }), 100))).toEqual([['a'], ['tall'], ['b']]);
  });

  it('find the reader’s piece again, or start from the front', () => {
    const pages = [[{ id: 'a' }], [{ id: 'b' }, { id: 'c' }]];
    expect(pageWith(pages, 'c')).toBe(1);
    expect(pageWith(pages, 'gone')).toBe(0);
    expect(pageWith(pages, null)).toBe(0);
  });
});

describe('a long text of the book', () => {
  it('is told in paragraphs of whole sentences, with nothing lost', () => {
    const text = 'One two three. Four five six! Seven eight nine. Ten.';
    expect(paragraphs(text, 14)).toEqual(['One two three.', 'Four five six!', 'Seven eight nine. Ten.']);
    expect(paragraphs(text, 240)).toEqual([text]);
  });

  it('never parts a sentence at a quotation inside it', () => {
    expect(paragraphs('He is fast: “Hêdî, hêdî!” says Hamo. Then he laughs a little.', 5)[0]).toBe('He is fast: “Hêdî, hêdî!” says Hamo.');
    expect(paragraphs('والسائق مسرع، «Hêdî, hêdî!» يقول حمو. ثم يضحك الجميع.', 5)[0]).toBe('والسائق مسرع، «Hêdî, hêdî!» يقول حمو.');
  });
});
