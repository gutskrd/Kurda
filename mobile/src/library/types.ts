/** Community library (stories and poems): types and native-free helpers. */

import type { LetterDecor, Mention, PostMediaView, PostPollView, PostQuoteView, PostTag, PostVoice, ReplyRule, RojSign } from '@kurda/shared';
import type { Translate } from '../api/errors';
import type { CommentAuthor } from '../comments/thread';

/** A gotin is a saying, with no title; a çîrok (story) and a helbest (poem) have one. */
export type PostType = 'gotin' | 'story' | 'poem';
export type AuthorRole = 'user' | 'admin';

export interface LibraryPost {
  id: string;
  authorId: string;
  authorRole: AuthorRole;
  type: PostType;
  /** Null on a gotin. */
  title: string | null;
  /** '' on a post that is only its pictures. */
  body: string;
  /** The people its title and words call; absent where they call nobody. */
  mentions?: Mention[];
  /** What it is about; an older API leaves it out. */
  tags?: PostTag[];
  audioMediaId: string | null;
  audioUrl: string | null;
  /** Its writer's voice and how that is drawn; an older API leaves it out. */
  voice?: PostVoice | null;
  language: string;
  status: 'draft' | 'published' | 'removed';
  /** Its author is new and this is the first thing they share; never said to the author. */
  firstPost?: true;
  viewCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  /** The post's pictures, in order (its author's copy says where each stands); an older API leaves it out. */
  media?: PostMediaView[];
  meme?: boolean;
  /** "Source / credit", shown under the post. */
  sourceCredit?: string | null;
  /** Who wrote it: a face and a name, as the wall shows them; an older API leaves it out. */
  author?: { id: string; username: string; displayName?: string | null; avatarUrl: string | null; unavailable?: true; member?: true; day?: RojSign } | null;
  /** Your own post while its pictures wait for a person: nobody else sees it until then. */
  review?: 'held';
  /** The paper, face and drawing it is written on; null when plain, and absent from an older API. */
  decor?: LetterDecor | null;
  /** Who may reply to it, and whether this reader may; an older API leaves these out, as open to anyone. */
  replyRule?: ReplyRule;
  canReply?: boolean;
  poll?: PostPollView | null;
  /** The post it quotes, as a small card under its words. */
  quoted?: PostQuoteView | null;
}

/** Threaded comment (text or audio), mirroring the API's library_comments. */
export interface LibraryComment {
  id: string;
  postId: string;
  authorId: string;
  authorRole: 'user' | 'admin';
  /** Who wrote it, on reads; the answer to a new comment leaves it out. */
  author?: CommentAuthor;
  parentCommentId: string | null;
  depth: number;
  body: string | null;
  audioMediaId: string | null;
  audioUrl: string | null;
  status: 'visible' | 'removed';
  replyCount: number;
  createdAt: string;
  updatedAt: string;
}

/** A post's voice, played from its writer's own link while it waits for a person to listen to it. */
export function voiceOfPost(post: Pick<LibraryPost, 'voice' | 'audioUrl'>): PostVoice | null {
  if (post.voice) return post.voice.url ? post.voice : { ...post.voice, url: post.audioUrl };
  return post.audioUrl ? { url: post.audioUrl, ms: 0, bars: '' } : null;
}

/** Mm:ss for an audio position/duration in seconds (NaN/negative → 0:00). */
export function clock(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A deleted comment renders as a placeholder; otherwise the body passes through in whatever language it was written. */
export function commentText(c: LibraryComment, t: Translate): string {
  if (c.status === 'removed') return t('comments.removed');
  return c.body ?? (c.audioMediaId ? t('comments.voice') : '');
}
