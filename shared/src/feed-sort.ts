/**
 * How the wall can be ordered, read alike by the server and both apps. For you puts the last days' posts first, lifted
 * by hearts, reposts and comments and by being a friend's, then the rest newest first (api feed/forYou.ts). Most popular
 * ranks by hearts, reposts and comments, each counted once; most discussed by comments alone. Those two look back over a
 * time range, since "the most liked post ever" is the same post every day.
 */
export const FEED_SORTS = ['foryou', 'newest', 'oldest', 'popular', 'discussed'] as const;
export type FeedSort = (typeof FEED_SORTS)[number];

export const FEED_PERIODS = ['day', 'week', 'month', 'year', 'all'] as const;
export type FeedPeriod = (typeof FEED_PERIODS)[number];

/**
 * The wall as the apps open it for a known adult and a signed-out visitor (`plainFeedSort`). The server reads a request
 * without an order as newest first, as older builds mean it.
 */
export const DEFAULT_FEED_SORT: FeedSort = 'foryou';

/**
 * The order a signed-in reader's wall opens in: For you for a known adult, and newest first for anyone else, whose wall
 * is ranked by how posts were met only once they choose For you themselves.
 */
export function plainFeedSort(knownAdult: boolean): FeedSort {
  return knownAdult ? DEFAULT_FEED_SORT : 'newest';
}

/** How many posts the apps ask for: a first page small enough to arrive at once, then a few screens at a time. */
export const FEED_FIRST_PAGE = 8;
export const FEED_NEXT_PAGE = 10;
/** A ranked wall looks back over everything until told otherwise. */
export const DEFAULT_FEED_PERIOD: FeedPeriod = 'all';

/** How many days each range looks back. */
export const FEED_PERIOD_DAYS: Record<Exclude<FeedPeriod, 'all'>, number> = { day: 1, week: 7, month: 30, year: 365 };

export function isFeedSort(v: unknown): v is FeedSort {
  return typeof v === 'string' && (FEED_SORTS as readonly string[]).includes(v);
}

export function isFeedPeriod(v: unknown): v is FeedPeriod {
  return typeof v === 'string' && (FEED_PERIODS as readonly string[]).includes(v);
}

/** Whether an order ranks posts, and so looks back over a time range. */
export function sortRanks(sort: FeedSort): sort is 'popular' | 'discussed' {
  return sort === 'popular' || sort === 'discussed';
}
