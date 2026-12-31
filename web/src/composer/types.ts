import type { LetterDecor, PictureReviewState, PostMediaView, PostPollView, PostQuoteView, ReplyRule, WrittenPostType } from '@kurda/shared';

/**
 * A written post as `GET`/`POST`/`PATCH /library/posts` return it: words, a slideshow of pictures, or both. The older
 * `LibraryPost` in lib/types remains for pages that only list titles.
 */
export interface ComposedPost {
  id: string;
  authorId: string;
  author?: { id: string; username: string; displayName?: string | null; avatarUrl: string | null; unavailable?: true };
  /** The others who made it with its author; absent for one person's post. */
  makers?: { id: string; username: string; displayName: string | null; avatarUrl: string | null; unavailable?: true }[];
  type: WrittenPostType;
  /** Null on a saying. */
  title: string | null;
  /** '' on a post that is only pictures. */
  body: string;
  media: PostMediaView[];
  meme: boolean;
  sourceCredit: string | null;
  status: 'draft' | 'published' | 'removed';
  audioUrl?: string | null;
  viewCount: number;
  commentCount: number;
  createdAt: string;
  updatedAt?: string;
  publishedAt: string | null;
  /** Only on the author's own copy, while a picture on it waits for a person to check it; nobody else is sent it. */
  review?: PictureReviewState;
  /** The paper, face and drawing it is written on (shared checkPostDecor); absent from an older API, null when plain. */
  decor?: LetterDecor | null;
  /** Who may reply to and quote it; absent from an older API, which meant anyone. */
  replyRule?: ReplyRule;
  /** Whether this reader may reply and quote it. */
  canReply?: boolean;
  /** Its poll as this reader may see it; a poll cannot be edited, so the composer only shows it. */
  poll?: PostPollView | null;
  /** The post it quotes; a quote cannot be changed once posted. */
  quoted?: PostQuoteView | null;
}

/** What `POST /images/upload` answers. */
export interface UploadedPicture {
  imageMediaId: string;
  url: string | null;
  width: number | null;
  height: number | null;
  signed?: boolean;
  /** `held`: only its owner can open `url` (a short-lived private link), and a post made with it waits for a person. */
  review?: PictureReviewState;
}
