import type { StickerKind } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { LibraryComment, LibraryPost, PostType } from './types';

export const getPost = (client: ApiClient, id: string): Promise<ApiResult<LibraryPost>> => client.get(`/library/posts/${encodeURIComponent(id)}`);

export const createPost = (
  client: ApiClient,
  input: { type: PostType; title: string; body: string; publish?: boolean; audioMediaId?: string },
): Promise<ApiResult<LibraryPost>> => client.post('/library/posts', input);

export const listComments = (
  client: ApiClient,
  postId: string,
  page: { limit?: number; offset?: number; sort?: 'newest' | 'oldest' } = {},
): Promise<ApiResult<{ comments: LibraryComment[] }>> => {
  const p = new URLSearchParams();
  if (page.limit != null) p.set('limit', String(page.limit));
  if (page.offset != null) p.set('offset', String(page.offset));
  if (page.sort) p.set('sort', page.sort);
  const s = p.toString();
  return client.get(`/library/posts/${encodeURIComponent(postId)}/comments${s ? `?${s}` : ''}`);
};

export const addComment = (
  client: ApiClient,
  postId: string,
  input: { body?: string; audioMediaId?: string; sticker?: StickerKind; parentId?: string },
): Promise<ApiResult<LibraryComment>> =>
  client.post(`/library/posts/${encodeURIComponent(postId)}/comments`, {
    ...(input.body ? { body: input.body } : {}),
    ...(input.audioMediaId ? { audioMediaId: input.audioMediaId } : {}),
    ...(input.sticker ? { sticker: input.sticker } : {}),
    ...(input.parentId ? { parentId: input.parentId } : {}),
  });

/** Direct replies to a comment, oldest first: one branch, loaded when it is opened. */
export const listReplies = (client: ApiClient, commentId: string): Promise<ApiResult<{ comments: LibraryComment[] }>> =>
  client.get(`/library/comments/${encodeURIComponent(commentId)}/replies?limit=50`);

/** Delete your own comment; the server keeps a placeholder where it had replies. */
export const deleteComment = (client: ApiClient, commentId: string): Promise<ApiResult<LibraryComment>> =>
  client.delete(`/library/comments/${encodeURIComponent(commentId)}`);
