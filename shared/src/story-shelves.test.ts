import { describe, expect, it } from 'vitest';
import { SHELF_MOST, isFinished, isUnread, levelShelves, libraryShelves } from './story-shelves.js';
import type { StoryLevel, StoryListItem, StoryMe } from './stories.js';

const me = (over: Partial<StoryMe> = {}): StoryMe => ({
  bookmarked: false,
  paragraph: 0,
  share: 0,
  finishedAt: null,
  bestCorrect: null,
  total: null,
  attemptsToday: 0,
  ...over,
});
const story = (id: string, mine?: Partial<StoryMe> | null): StoryListItem =>
  ({ id, slug: id, title: id, me: mine === null ? undefined : me(mine ?? {}) }) as StoryListItem;
const library = (over: Partial<Record<'featured' | 'legends' | 'recent' | 'continue' | 'bookmarks' | 'finished', StoryListItem[]>>) => ({
  featured: [],
  legends: [],
  recent: [],
  continue: [],
  bookmarks: [],
  ...over,
});
const done = (id: string, more: Partial<StoryMe> = {}): StoryListItem => story(id, { finishedAt: '2026-12-01T00:00:00Z', share: 1, ...more });

describe('isUnread', () => {
  it('counts a visitor’s story and a story not begun as unread, and a begun or finished one as read', () => {
    expect(isUnread(story('a', null))).toBe(true);
    expect(isUnread(story('a'))).toBe(true);
    expect(isUnread(story('a', { share: 0.2, paragraph: 3 }))).toBe(false);
    expect(isUnread(story('a', { finishedAt: '2026-12-01T00:00:00Z', share: 1 }))).toBe(false);
  });
});

describe('libraryShelves', () => {
  it('stands the begun stories on the display shelf and keeps them off the shelves', () => {
    const begun = story('b', { share: 0.4, paragraph: 2 });
    const out = libraryShelves(library({ continue: [begun], featured: [begun, story('f')], recent: [story('r')] }));
    expect(out.reading.map((s) => s.id)).toEqual(['b']);
    expect(out.shelves.map((s) => [s.key, s.stories.map((x) => x.id)])).toEqual([
      ['featured', ['f']],
      ['recent', ['r']],
    ]);
    expect(out.allBegun).toBe(false);
  });

  it('shelves each story once, on the first shelf it belongs to, and leaves finished ones off', () => {
    const done = story('d', { finishedAt: '2026-12-01T00:00:00Z', share: 1 });
    const out = libraryShelves(library({ featured: [story('k')], legends: [story('k'), story('l'), done], recent: [story('l'), story('n')] }));
    expect(out.shelves.map((s) => [s.key, s.stories.map((x) => x.id)])).toEqual([
      ['featured', ['k']],
      ['legends', ['l']],
      ['recent', ['n']],
    ]);
  });

  it('holds at most a shelf’s worth of books however many stories come', () => {
    const many = Array.from({ length: 40 }, (_, i) => story(`s${i}`));
    const out = libraryShelves(library({ recent: many }));
    expect(out.shelves[0]!.stories).toHaveLength(SHELF_MOST);
  });

  it('keeps bookmarks on their own shelf, last, whether read or not', () => {
    const done = story('d', { finishedAt: '2026-12-01T00:00:00Z', share: 1, bookmarked: true });
    const out = libraryShelves(library({ recent: [story('r')], bookmarks: [done] }));
    expect(out.shelves.map((s) => s.key)).toEqual(['recent', 'bookmarks']);
    expect(out.shelves[1]!.stories.map((s) => s.id)).toEqual(['d']);
  });

  it('ends the page with the stories finished, after the bookmarks, a story on both when it is both', () => {
    const marked = done('m', { bookmarked: true });
    const out = libraryShelves(library({ recent: [story('r'), done('a')], bookmarks: [marked], finished: [marked, done('a')] }));
    expect(out.shelves.map((s) => [s.key, s.stories.map((x) => x.id)])).toEqual([
      ['recent', ['r']],
      ['bookmarks', ['m']],
      ['finished', ['m', 'a']],
    ]);
  });

  it('holds at most a shelf’s worth of finished stories and leaves the shelf off when there are none', () => {
    const many = Array.from({ length: 30 }, (_, i) => done(`d${i}`));
    expect(libraryShelves(library({ finished: many })).shelves.find((s) => s.key === 'finished')!.stories).toHaveLength(SHELF_MOST);
    expect(libraryShelves(library({ recent: [story('r')] })).shelves.map((s) => s.key)).toEqual(['recent']);
    // an older server sends no finished row at all
    expect(libraryShelves({ featured: [], recent: [story('r')], continue: [], bookmarks: [] }).shelves.map((s) => s.key)).toEqual(['recent']);
  });

  it('says when every story on the shelves has been begun', () => {
    const done = story('d', { finishedAt: '2026-12-01T00:00:00Z', share: 1 });
    expect(libraryShelves(library({ recent: [done] })).allBegun).toBe(true);
    expect(libraryShelves(library({})).allBegun).toBe(false);
  });
});

describe('isFinished', () => {
  it('is true only once the reader has read to the end', () => {
    expect(isFinished(done('a'))).toBe(true);
    expect(isFinished(story('a', { share: 0.9, paragraph: 8 }))).toBe(false);
    expect(isFinished(story('a', null))).toBe(false);
  });
});

describe('levelShelves', () => {
  const at = (id: string, level: StoryLevel): StoryListItem => ({ ...story(id), level });

  it('stands the stories on one shelf per level, easiest first, keeping their order on each', () => {
    const out = levelShelves([at('c', 3), at('a', 1), at('d', 3), at('b', 1), at('e', 5)]);
    expect(out.map((s) => [s.level, s.stories.map((x) => x.id)])).toEqual([
      [1, ['a', 'b']],
      [3, ['c', 'd']],
      [5, ['e']],
    ]);
  });

  it('has no shelves without stories', () => {
    expect(levelShelves([])).toEqual([]);
  });
});
