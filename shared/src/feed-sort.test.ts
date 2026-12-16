import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEED_PERIOD,
  DEFAULT_FEED_SORT,
  FEED_FIRST_PAGE,
  FEED_NEXT_PAGE,
  FEED_PERIODS,
  FEED_PERIOD_DAYS,
  FEED_SORTS,
  isFeedPeriod,
  isFeedSort,
  plainFeedSort,
  sortRanks,
} from './feed-sort.js';

describe('feed sort', () => {
  it('opens on what is for you, looking back over everything', () => {
    expect(DEFAULT_FEED_SORT).toBe('foryou');
    expect(DEFAULT_FEED_PERIOD).toBe('all');
  });

  it('opens newest first for anyone not known to be an adult', () => {
    expect(plainFeedSort(true)).toBe('foryou');
    expect(plainFeedSort(false)).toBe('newest');
  });

  it('asks for a small first page, then a few screens at a time', () => {
    expect(FEED_FIRST_PAGE).toBeLessThan(FEED_NEXT_PAGE);
    expect(FEED_NEXT_PAGE).toBeLessThanOrEqual(50);
  });

  it('knows its own orders and ranges, and nothing else', () => {
    for (const s of FEED_SORTS) expect(isFeedSort(s)).toBe(true);
    for (const p of FEED_PERIODS) expect(isFeedPeriod(p)).toBe(true);
    expect(isFeedSort('random')).toBe(false);
    expect(isFeedSort(undefined)).toBe(false);
    expect(isFeedPeriod('decade')).toBe(false);
  });

  it('looks back over a range only when it ranks', () => {
    expect(FEED_SORTS.filter(sortRanks)).toEqual(['popular', 'discussed']);
    expect(Object.keys(FEED_PERIOD_DAYS)).toEqual(FEED_PERIODS.filter((p) => p !== 'all'));
  });
});
