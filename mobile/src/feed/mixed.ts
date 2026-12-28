import { pageHolds, type FeedImage } from '@kurda/shared';
import { sidesOf } from './postSides';
import { feedImages, type FeedItem } from './types';

/**
 * A post whose pages are of several kinds (shared `pageHolds`): what it opens on is its first page's, wherever a post is
 * shown by one thing. Every other post opens on its pictures where it has any, and asks its poll at once.
 */

type Kinds = Pick<FeedItem, 'decor' | 'pages'>;

/** The first page of a post of several kinds, or null for any other post. */
export const firstPage = (item: Kinds): NonNullable<ReturnType<typeof pageHolds>>[number] | null => pageHolds(item.decor, item.pages)?.[0] ?? null;

/** The picture a post opens on; null where it opens on words. */
export function openingPicture(item: FeedItem): FeedImage | null {
  const first = firstPage(item);
  if (first ? first.picture === undefined : sidesOf(item)?.front === 'words') return null;
  return feedImages(item)[first?.picture ?? 0] ?? null;
}

/** The poll a post opens on; null where it comes on a later page. */
export const openingPoll = (item: FeedItem): FeedItem['poll'] | null => ((firstPage(item) ?? { poll: true }).poll ? (item.poll ?? null) : null);
