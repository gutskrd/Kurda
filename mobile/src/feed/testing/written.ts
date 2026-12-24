import type { FeedItem } from '../types';

/** A written post by somebody else, named by its id. */
export const written = (id: string, over: Partial<FeedItem> = {}): FeedItem => ({
  key: `library:${id}`,
  targetType: 'library',
  id,
  kind: 'poem',
  title: null,
  excerpt: `Words ${id}`,
  imageUrl: null,
  images: [],
  href: `/library/${id}`,
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: { liked: false, likes: 0, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 },
  ...over,
});
