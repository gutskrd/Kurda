import { cleanPostBody, holdsAnything, pageCount, pagesWith, splitPages } from '@kurda/shared';
import { decorWithStickers, renumberStickers } from '../letters/stickerKit';
import { NO_ENGAGEMENT, type FeedItem, type PostEngagement } from '../feed/types';
import type { LibraryPost } from './types';

/** A written post put into the shape every list and page of posts draws, for its own page and for one just shared. */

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
  const names = (post.media ?? []).map((_, i) => String(i));
  const { body, decor } =
    post.decor && holdsAnything(post.decor)
      ? pagesWith({ body: post.body, decor: post.decor }, names, seen.map(String))
      : { body: post.body, decor: post.decor ? decorWithStickers(post.decor, renumberStickers(post.decor.stickers, seen)) : null };
  const pages = pageCount(body, decor);
  return {
    key: `library:${post.id}`,
    targetType: 'library',
    id: post.id,
    kind: post.meme ? 'meme' : post.type,
    author: {
      id: post.author?.id ?? post.authorId,
      username: post.author?.username ?? '',
      displayName: post.author?.displayName ?? null,
      avatarUrl: post.author?.avatarUrl ?? null,
      ...(post.author?.unavailable ? { unavailable: true as const } : {}),
      ...(post.author?.member ? { member: true as const } : {}),
    },
    ...(post.makers?.length ? { makers: post.makers } : {}),
    title: post.title,
    ...(post.tags?.length ? { tags: post.tags } : {}),
    // As the wall sends a text of several pages: the first one's words, and how many there are.
    excerpt: splitPages(cleanPostBody(body))[0] || null,
    ...(pages > 1 ? { pages } : {}),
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
    ...(post.voice ? { voice: post.voice } : {}),
    ...(post.voices?.length ? { voices: post.voices } : {}),
    ...(post.mentions ? { mentions: post.mentions } : {}),
    ...(post.replyRule ? { replyRule: post.replyRule } : {}),
    ...(post.canReply !== undefined ? { canReply: post.canReply } : {}),
    ...(post.mayWrite ? { mayWrite: true as const } : {}),
  };
}
