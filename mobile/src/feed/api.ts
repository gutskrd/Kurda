import { DEFAULT_FEED_PERIOD, postLinkPath, sortRanks, type FeedPeriod, type FeedSort, type HomePages, type HomeScope, type PostLink, type PostReactors, type PostTag } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { FeedItem, FeedSection, PostEngagement } from './types';

export interface FeedQuery {
  section?: FeedSection;
  kind?: string | null;
  /** Only the posts that carry it. */
  tag?: PostTag | null;
  /** Only the posts with all of these words, the newest first; nothing else narrows them then. */
  words?: string | null;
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
  if (q.tag) p.set('tag', q.tag);
  if (q.sort) p.set('sort', q.sort);
  if (q.sort && sortRanks(q.sort) && q.period && q.period !== DEFAULT_FEED_PERIOD) p.set('period', q.period);
  if (q.limit != null) p.set('limit', String(q.limit));
  if (q.offset != null) p.set('offset', String(q.offset));
  if (q.cursor) p.set('cursor', q.cursor);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** One page of the wall: its posts, and where the next starts (null at the end). */
export interface FeedPage {
  items: FeedItem[];
  next?: string | null;
}

/** Posts from the same `/feed` the web app reads, so written posts and pictures share one wall. */
export const getFeed = (client: ApiClient, q: FeedQuery = {}): Promise<ApiResult<FeedPage>> => client.get(`/feed${query(q)}`);

/** Home's pages after `cursor`, or from the top: everybody's or only friends' in the order the server chose, or those a search finds. */
export const homePath = ({ scope, words, ...q }: Omit<FeedQuery, 'limit' | 'offset'> & { scope: HomeScope }): string => {
  if (words) return `/home/search?${new URLSearchParams({ words, ...(q.cursor ? { cursor: q.cursor } : {}) }).toString()}`;
  const rest = query(q);
  // This app can show somebody's day between the posts, where nothing narrows or orders them.
  const days = scope === 'all' && (q.section ?? 'all') === 'all' && !q.kind && !q.tag && !q.sort;
  return `/home?scope=${scope}${rest ? `&${rest.slice(1)}` : ''}${days ? '&days=1' : ''}`;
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
/** The same for a post, or a day, known by its id alone. */
export const linkUrl = (link: PostLink): string => postUrl({ href: postLinkPath(link) });

/** One post's reactions, and your part in them: what its own page shows under it. */
export const getEngagement = (
  client: ApiClient,
  item: Pick<FeedItem, 'targetType' | 'id'>,
): Promise<ApiResult<{ engagement: PostEngagement }>> => client.get(`/posts/${item.targetType}/${item.id}/engagement`);

/**
 * Saves a post or lets it go. The state is sent rather than a toggle, so a repeated or late request changes nothing.
 */
export const savePost = (client: ApiClient, item: Pick<FeedItem, 'targetType' | 'id'>, on: boolean): Promise<ApiResult<{ on: boolean; engagement: PostEngagement }>> =>
  client.post(`/posts/${item.targetType}/${item.id}/bookmark`, { on }, { repeatable: true });

/** Passes a post on to one's friends or takes that back, as a state too. */
export const repostPost = (client: ApiClient, item: Pick<FeedItem, 'targetType' | 'id'>, on: boolean): Promise<ApiResult<{ on: boolean; engagement: PostEngagement }>> =>
  client.post(`/posts/${item.targetType}/${item.id}/repost`, { on }, { repeatable: true });

/** Who reacted, as far as this reader is told, and how often each reaction was given. */
export const getReactors = (client: ApiClient, item: Pick<FeedItem, 'targetType' | 'id'>): Promise<ApiResult<PostReactors>> =>
  client.get(`/posts/${item.targetType}/${item.id}/reactions`);

/** Takes somebody's reaction off a post of one's own. */
export const takeOffReaction = (client: ApiClient, item: Pick<FeedItem, 'targetType' | 'id'>, userId: string): Promise<ApiResult<unknown>> =>
  client.delete(`/posts/${item.targetType}/${item.id}/reactions/${userId}`);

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
