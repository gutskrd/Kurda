import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import * as library from '../library/api';
import * as images from '../memes/api';
import type { CommentSurface, ThreadComment } from './thread';

/**
 * A thread's API paths for each surface. The two APIs have the same shape at different paths, so this table
 * replaces a second copy of the thread (the web app does the same). Posting is not here: a library comment can
 * carry a voice note, which its page uploads first.
 */
/** The comments a page holds when none is asked for (api comment-service.ts); a shorter page is the thread's last. */
export const COMMENTS_PAGE = 20;

export interface ThreadCalls {
  /** Newest first, `offset` comments in for the pages after the first. */
  list: (client: ApiClient, postId: string, offset?: number) => Promise<ApiResult<{ comments: ThreadComment[] }>>;
  replies: (client: ApiClient, commentId: string) => Promise<ApiResult<{ comments: ThreadComment[] }>>;
  remove: (client: ApiClient, commentId: string) => Promise<ApiResult<unknown>>;
}

export const THREAD_CALLS: Record<CommentSurface, ThreadCalls> = {
  library: {
    list: (client, postId, offset) => library.listComments(client, postId, { sort: 'newest', ...(offset ? { offset } : {}) }),
    replies: library.listReplies,
    remove: library.deleteComment,
  },
  images: {
    list: (client, postId, offset) => images.listComments(client, postId, { sort: 'newest', ...(offset ? { offset } : {}) }),
    replies: images.listReplies,
    remove: images.deleteComment,
  },
};

/** The comment kind a heart goes to: under a story or poem, or under a picture. */
const LIKE_KIND: Record<CommentSurface, 'library' | 'image'> = { library: 'library', images: 'image' };

/** Puts your heart on a comment or takes it off; the answer has the comment's hearts as they now stand. */
export const likeComment = (
  client: ApiClient,
  surface: CommentSurface,
  commentId: string,
  on: boolean,
): Promise<ApiResult<{ on: boolean; likes: number; liked: boolean }>> => client.post(`/comments/${LIKE_KIND[surface]}/${encodeURIComponent(commentId)}/like`, { on });
