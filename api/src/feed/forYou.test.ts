import { describe, expect, it } from 'vitest';
import { spreadAuthors } from './forYou.js';

const rows = (authors: string): Array<{ id: number; author_id: string }> => [...authors].map((a, id) => ({ id, author_id: a }));
const authors = (list: Array<{ author_id: string }>): string => list.map((r) => r.author_id).join('');

describe('For you: one person at a time', () => {
  it('puts someone else’s post between two by the same person', () => {
    expect(authors(spreadAuthors(rows('aabc')))).toBe('abac');
    expect(authors(spreadAuthors(rows('aaabbb')))).toBe('ababab');
  });

  it('keeps the best order where nobody follows themselves', () => {
    const page = rows('abcab');
    expect(spreadAuthors(page)).toEqual(page);
  });

  it('keeps the best post first among those it may move', () => {
    // b’s first post goes before c’s, since it ranked higher
    expect(spreadAuthors(rows('aabc')).map((r) => r.id)).toEqual([0, 2, 1, 3]);
  });

  it('lets one person follow themselves when nobody else is left', () => {
    expect(authors(spreadAuthors(rows('aaab')))).toBe('abaa');
  });

  it('starts after the page above’s last author', () => {
    expect(authors(spreadAuthors(rows('ab'), 'a'))).toBe('ba');
  });
});
