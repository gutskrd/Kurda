import { describe, expect, it } from 'vitest';
import { withBookmark } from './reading';

describe('withBookmark', () => {
  it('changes only the bookmark of a record the reader has', () => {
    const was = { bookmarked: false, paragraph: 4, share: 0.5, finishedAt: '2026-01-02T00:00:00Z', bestCorrect: 4, total: 5, attemptsToday: 1 };
    expect(withBookmark(was, true)).toEqual({ ...was, bookmarked: true });
  });

  it('starts a record at the top for a reader with none', () => {
    expect(withBookmark(null, true)).toEqual({ bookmarked: true, paragraph: 0, share: 0, finishedAt: null, bestCorrect: null, total: null, attemptsToday: 0 });
  });
});
