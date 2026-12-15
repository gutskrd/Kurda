import { describe, expect, it } from 'vitest';
import { SHELF_MOST, isUnread, libraryShelves } from './story-shelves.js';
import type { StoryListItem, StoryMe } from './stories.js';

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
const library = (over: Partial<Record<'featured' | 'legends' | 'recent' | 'continue' | 'bookmarks', StoryListItem[]>>) => ({
  featured: [],
  legends: [],
  recent: [],
  continue: [],
  bookmarks: [],
  ...over,
});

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

  it('says when every story on the shelves has been begun', () => {
    const done = story('d', { finishedAt: '2026-12-01T00:00:00Z', share: 1 });
    expect(libraryShelves(library({ recent: [done] })).allBegun).toBe(true);
    expect(libraryShelves(library({})).allBegun).toBe(false);
  });
});
