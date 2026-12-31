import { DEFAULT_FEED_PERIOD, FEED_FIRST_PAGE, FEED_NEXT_PAGE, sortRanks, type FeedPeriod, type FeedSort } from '@kurda/shared';

/**
 * The address of one page of the wall, built in one place so Home and the early start of its first page
 * (lib/earlyAnswers.ts) ask the same question. A first page is small, so it arrives at once; each later page goes on
 * from the cursor the one before it ended on. The order is always sent: the server reads none as newest first.
 */
export function feedPath(q: { section: string; kind: string | null; sort: FeedSort; period: FeedPeriod; cursor?: string | null }): string {
  const query = new URLSearchParams({ section: q.section, sort: q.sort, limit: String(q.cursor ? FEED_NEXT_PAGE : FEED_FIRST_PAGE) });
  if (q.kind) query.set('kind', q.kind);
  if (sortRanks(q.sort) && q.period !== DEFAULT_FEED_PERIOD) query.set('period', q.period);
  if (q.cursor) query.set('cursor', q.cursor);
  return `/feed?${query}`;
}
