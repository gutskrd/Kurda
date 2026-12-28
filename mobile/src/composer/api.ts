import type { CreatePostRequest, LetterDecor, PostMediaView, PostPollView, PostQuoteView, PostTag, PostVoice, ReplyRule, UpdatePostRequest, WrittenPostType } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { FeedAuthor } from '../feed/types';

/**
 * The composer's calls: a written post with words, pictures or both (`@kurda/shared` post-composer has the request
 * shapes and rules).
 */

/** A written post as the API answers it: the fields the composer and the post screen read. */
export interface ComposerPost {
  id: string;
  authorId: string;
  /** The others who made it with its author; absent for one person's post. */
  makers?: FeedAuthor[];
  type: WrittenPostType;
  /** Null on a gotin. */
  title: string | null;
  /** '' on a post that is only its pictures. */
  body: string;
  /** 'held' while its drawing or a picture waits for a person. */
  status: 'draft' | 'published' | 'held' | 'removed';
  media: PostMediaView[];
  meme: boolean;
  sourceCredit: string | null;
  /** The paper, face and drawing it is written on; null when plain, and absent from an older API. */
  decor?: LetterDecor | null;
  /** Who may reply to it; absent from an older API, which means anyone. */
  replyRule?: ReplyRule;
  tags?: PostTag[];
  /** Its poll, kept as posted: an edit shows it and cannot change it. */
  poll?: PostPollView | null;
  /** The post it quotes, which an edit cannot change either. */
  quoted?: PostQuoteView | null;
  /** Its writer's voice: the recording's key, where to play it, and how it is drawn; absent from an older API. */
  audioMediaId?: string | null;
  audioUrl?: string | null;
  voice?: PostVoice | null;
  updatedAt: string;
}

export const createWrittenPost = (client: ApiClient, body: CreatePostRequest): Promise<ApiResult<ComposerPost>> =>
  client.post('/library/posts', body);

export const updateWrittenPost = (
  client: ApiClient,
  id: string,
  body: UpdatePostRequest,
): Promise<ApiResult<ComposerPost>> => client.patch(`/library/posts/${id}`, body);

export const getWrittenPost = (client: ApiClient, id: string): Promise<ApiResult<ComposerPost>> =>
  client.get(`/library/posts/${id}`);

/** Takes the reader's own part out of a post made by several people. */
export const leaveMade = (client: ApiClient, id: string): Promise<ApiResult<null>> => client.delete(`/library/posts/${id}/part`);

/** A draft saved on the server by an app from before drafts moved onto the phone. */
export const listServerDrafts = (client: ApiClient): Promise<ApiResult<{ posts: ComposerPost[] }>> =>
  client.get('/me/library/drafts?limit=20');

export const publishWrittenPost = (client: ApiClient, id: string): Promise<ApiResult<ComposerPost>> =>
  client.post(`/library/posts/${id}/publish`);
