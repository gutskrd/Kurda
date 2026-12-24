import { decorWithStickers, renumberStickers } from '../letters/stickerKit';
import type { FeedItem, PostEngagement } from '../feed/types';
import type { LibraryPost } from './types';

/** A written post put into the shape every list and page of posts draws, for its own page and for one just shared. */

export const NO_ENGAGEMENT: PostEngagement = { likes: 0, bookmarks: 0, reposts: 0, liked: false, bookmarked: false, reposted: false };

/** A written post as its page reads it, or as the composer is answered, which leaves out what a new post has none of. */
type Known = Pick<LibraryPost, 'id' | 'authorId' | 'type' | 'title' | 'body'> & Partial<Omit<LibraryPost, 'status'>>;

/** A written post in the wall's own shape. */
export function asFeedItem(post: Known, engagement: PostEngagement = NO_ENGAGEMENT): FeedItem {
  // what a share or a gift shows of it: the pictures others can see, each keeping its stickers
  const seen = (post.media ?? []).flatMap((m, i) => (m.url && m.state !== 'removed' ? [i] : []));
  const images = seen.map((i) => {
    const m = post.media![i]!;
    return { url: m.url!, alt: m.altText, width: m.width, height: m.height };
  });
  const decor = post.decor ? decorWithStickers(post.decor, renumberStickers(post.decor.stickers, seen)) : null;
  return {
    key: `library:${post.id}`,
    targetType: 'library',
    id: post.id,
    kind: post.meme ? 'meme' : post.type,
    author: {
      id: post.author?.id ?? post.authorId,
      username: post.author?.username ?? '',
      displayName: null,
      avatarUrl: post.author?.avatarUrl ?? null,
      ...(post.author?.unavailable ? { unavailable: true as const } : {}),
    },
    title: post.title,
    excerpt: post.body || null,
    imageUrl: images[0]?.url ?? null,
    images,
    meme: post.meme,
    href: `/app/library/${post.id}`,
    viewCount: post.viewCount ?? 0,
    commentCount: post.commentCount ?? 0,
    engagement,
    at: post.publishedAt ?? post.createdAt ?? new Date().toISOString(),
    ...(post.review === 'held' ? { review: 'held' as const } : {}),
    ...(decor ? { decor } : {}),
    ...(post.replyRule ? { replyRule: post.replyRule } : {}),
    ...(post.canReply !== undefined ? { canReply: post.canReply } : {}),
  };
}
