import { DEFAULT_FEED_PERIOD, DEFAULT_FEED_SORT, FEED_FIRST_PAGE, FEED_NEXT_PAGE, sortRanks, type FeedPeriod, type FeedSort, type HomePages, type HomeScope } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { EngagementKind, FeedItem, FeedSection, PostEngagement } from './types';

export interface FeedQuery {
  section?: FeedSection;
  kind?: string | null;
  /** Always sent when given: a server asked without one reads newest first, not the app's For you. */
  sort?: FeedSort;
  /** How far back a ranked order looks. */
  period?: FeedPeriod;
  limit?: number;
  offset?: number;
  /** Where the next page starts, as the server's last page said. */
  cursor?: string | null;
}

function query(q: FeedQuery): string {
  const p = new URLSearchParams();
  if (q.section) p.set('section', q.section);
  if (q.kind) p.set('kind', q.kind);
  if (q.sort) p.set('sort', q.sort);
  if (q.sort && sortRanks(q.sort) && q.period && q.period !== DEFAULT_FEED_PERIOD) p.set('period', q.period);
  if (q.limit != null) p.set('limit', String(q.limit));
  if (q.offset != null) p.set('offset', String(q.offset));
  if (q.cursor) p.set('cursor', q.cursor);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** One page of the wall: its posts, where the next starts (null at the end), and where For you's last days end on it. */
export interface FeedPage {
  items: FeedItem[];
  next?: string | null;
  olderFrom?: number | null;
}

/** The first post of `page` past For you's last days, where the "all caught up" line falls on it. */
export const olderOn = (page: FeedPage): string | null => (page.olderFrom != null ? (page.items[page.olderFrom]?.key ?? null) : null);

/** Where the caught-up line goes on `items`: above `key`, unless that is the very first post, when there was nothing recent to be caught up on. */
export const lineAt = (items: readonly FeedItem[], key: string | null): string | null => (key && items.findIndex((i) => i.key === key) > 0 ? key : null);

/** Where the wall's page after `cursor` is read: a small first page so the wall is there at once, then a few screens at a time. */
export const feedPath = (q: Omit<FeedQuery, 'limit' | 'offset'>): string =>
  `/feed${query({ ...q, limit: q.cursor ? FEED_NEXT_PAGE : FEED_FIRST_PAGE })}`;

/** The plain wall's first page, asked for as the app opens (api/firstQuestions.ts); the same address the screen reads. */
export const FIRST_WALL = feedPath({ section: 'all', kind: null, sort: DEFAULT_FEED_SORT, period: DEFAULT_FEED_PERIOD });

/** Posts from the same `/feed` the web app reads, so written posts and pictures share one wall. */
export const getFeed = (client: ApiClient, q: FeedQuery = {}): Promise<ApiResult<FeedPage>> => client.get(`/feed${query(q)}`);

/** One page of the home wall, after `cursor` or from its top. */
export const getWallPage = (client: ApiClient, q: Omit<FeedQuery, 'limit' | 'offset'>): Promise<ApiResult<FeedPage>> => client.get(feedPath(q));

/** Home's pages after `cursor`, or from the top: everybody's or only friends', in the order the server chose. */
export const homePath = ({ scope, ...q }: Omit<FeedQuery, 'limit' | 'offset'> & { scope: HomeScope }): string => {
  const rest = query(q);
  return `/home?scope=${scope}${rest ? `&${rest.slice(1)}` : ''}`;
};

/** Home's first pages as nobody has narrowed them, asked for as the app opens (api/firstQuestions.ts). */
export const FIRST_HOME = homePath({ scope: 'all', section: 'all' });

export const getHomePages = (client: ApiClient, q: Omit<FeedQuery, 'limit' | 'offset'> & { scope: HomeScope }): Promise<ApiResult<HomePages<FeedItem>>> => client.get(homePath(q));

/** Tells which posts were looked at, so Home does not show them again. */
export const tellSeen = (client: ApiClient, posts: readonly string[]): Promise<ApiResult<unknown>> => client.post('/home/seen', { posts });

/**
 * Where a shared link points. The web derives it from `window.location.origin`; a phone has none, so it is named.
 * It must be the real site, which writes the post's title, author and picture into the page head so the link
 * unfurls wherever it is pasted.
 */
export const SITE_ORIGIN = 'https://hevalo.app';

/** The absolute URL of a post — a share target is somewhere else, so it needs the origin. */
export const postUrl = (item: Pick<FeedItem, 'href'>): string => `${SITE_ORIGIN}${item.href}`;

/** One post's likes, reposts and saves, and your part in them: what its own page shows under it. */
export const getEngagement = (
  client: ApiClient,
  item: Pick<FeedItem, 'targetType' | 'id'>,
): Promise<ApiResult<{ engagement: PostEngagement }>> => client.get(`/posts/${item.targetType}/${item.id}/engagement`);

/**
 * Like, save or repost, or take it back. The state is sent rather than a toggle, so a repeated or late request
 * changes nothing; the server answers with fresh totals, which keeps counts right when others act meanwhile.
 */
export const setEngagement = (
  client: ApiClient,
  item: Pick<FeedItem, 'targetType' | 'id'>,
  kind: EngagementKind,
  on: boolean,
): Promise<ApiResult<{ on: boolean; engagement: PostEngagement }>> =>
  client.post(`/posts/${item.targetType}/${item.id}/${kind}`, { on });

/**
 * Delete your own post, written or a picture, as the web card does. The server checks ownership; the app only
 * decides whether to offer it.
 */
export const deletePost = (client: ApiClient, item: Pick<FeedItem, 'targetType' | 'id'>): Promise<ApiResult<unknown>> =>
  client.delete(item.targetType === 'image' ? `/images/${item.id}` : `/library/posts/${item.id}`);

/** The posts you bookmarked. Yours alone — the server scopes it to you. */
export const getSaved = (
  client: ApiClient,
  opts: { limit?: number; offset?: number } = {},
): Promise<ApiResult<{ items: FeedItem[] }>> =>
  client.get(`/me/saved${query({ limit: opts.limit, offset: opts.offset })}`);
