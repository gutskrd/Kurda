import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEED_PERIOD,
  DEFAULT_FEED_SORT,
  FEED_PERIODS,
  FEED_PERIOD_DAYS,
  FEED_SORTS,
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



  it('looks back over a range only when it ranks', () => {
    expect(FEED_SORTS.filter(sortRanks)).toEqual(['popular', 'discussed']);
    expect(Object.keys(FEED_PERIOD_DAYS)).toEqual(FEED_PERIODS.filter((p) => p !== 'all'));
  });
});
