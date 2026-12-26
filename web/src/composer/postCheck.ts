/**
 * What the composer's words and pictures make, worked out without the screen: the draft kept on this device, whether
 * Post can go and what it waits for, and for an edit what changed and the PATCH that says so.
 */
import {
  DEFAULT_PAPER,
  DEFAULT_REPLY_RULE,
  POST_DRAFT_VERSION,
  bindPages,
  canPost,
  cleanPostBody,
  cleanPostText,
  derivePostType,
  filledPages,
  pollRequest,
  postTextLength,
  quoteExcerpt,
  writtenPages,
  type AppLocale,
  type PaperSticker,
  type PollDraft,
  type PostDraft,
  type PostQuoteView,
  type ReplyRule,
  type UpdatePostRequest,
  type WrittenPostType,
} from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';
import { problemText } from './errors';
import type { ComposerPicture } from './PictureTiles';
import { decorWith, joinStickers, type PostStickers } from './stickers';
import type { ComposedPost } from './types';

/** The composer's fields as they stand; a hidden title or source is not part of the post. */
export interface Written {
  type: WrittenPostType | null;
  title: string;
  body: string;
  source: string;
  meme: boolean;
  showTitle: boolean;
  showSource: boolean;
  pictures: readonly ComposerPicture[];
  /** A poll being written under the words, on a new post. */
  poll?: PollDraft | null;
  /** The choices of the poll an edited post keeps, which cannot change but still needs words and no pictures. */
  keptPoll?: readonly string[] | null;
  /** Who may reply to and quote it. */
  replyRule?: ReplyRule;
  /** The post it quotes, by id. */
  quoteOf?: string | null;
}

/**
 * The draft kept on this device: only a picture the server has can be shown again after a reload, with its stickers.
 * Its poll, who may reply and the post it quotes are kept too, the poll only while there are no pictures.
 */
export function draftOf(w: Written, stuck: PostStickers): PostDraft {
  const kept = w.pictures.filter((p) => p.status === 'ready' && p.mediaKey && p.serverUrl);
  const draft: PostDraft = {
    version: POST_DRAFT_VERSION,
    type: w.type,
    title: w.showTitle ? w.title : '',
    body: w.body,
    pictures: kept.map((p) => ({ mediaKey: p.mediaKey, localUri: p.serverUrl, altText: p.altText })),
    meme: w.meme && w.pictures.length > 0,
    sourceCredit: w.showSource ? w.source : '',
    decor: decorWith(null, joinStickers(stuck, kept.map((p) => p.id))),
    savedAt: Date.now(),
  };
  if (w.poll && w.pictures.length === 0) draft.poll = w.poll;
  if (w.replyRule) draft.replyRule = w.replyRule;
  if (w.quoteOf) draft.quoteOf = w.quoteOf;
  return draft;
}

/**
 * Whether the post can go as far as its contents go (the screen adds its own waits), and if not why, in the order the
 * writer should hear it. An empty box needs no explanation: Post stays in reach and a press points at the box.
 */
export function postCheck(
  w: Written,
  { drawn, stuckOnPaper, maxPictures, maxBody }: { drawn: boolean; stuckOnPaper: boolean; maxPictures: number; maxBody: number },
  t: Translate,
  locale: AppLocale,
): { ready: boolean; empty: boolean; blocker: string | null } {
  const verdict = canPost(
    {
      type: w.type,
      title: w.showTitle ? w.title : '',
      body: w.body,
      pictures: w.pictures.map((p) => ({ altText: p.altText })),
      meme: w.meme && w.pictures.length > 0,
      sourceCredit: w.showSource ? w.source : '',
      drawn,
      stuck: stuckOnPaper,
      poll: w.poll ? pollRequest(w.poll) : w.keptPoll ? { choices: [...w.keptPoll] } : null,
    },
    { maxPictures, maxBody },
  );
  // A drawing or notes are refused over pictures, so a post that has them takes none.
  const drawingOverPictures = drawn && w.pictures.length > 0;
  // So are stickers on the paper: over pictures they go on the pictures themselves.
  const stuckOverPictures = stuckOnPaper && w.pictures.length > 0;
  const uploading = w.pictures.some((p) => p.status === 'uploading');
  const failed = w.pictures.some((p) => p.status === 'failed');
  const refused = w.pictures.some((p) => p.rejection);
  // A poll is something written, so its missing question is said rather than pointed at.
  const empty = !postTextLength(w.body) && !postTextLength(w.title) && !postTextLength(w.source) && w.pictures.length === 0 && !w.poll && !w.keptPoll;
  const blocker = !verdict.ok
    ? empty
      ? null
      : problemText(verdict.problem, t, locale)
    : drawingOverPictures
      ? t('composer.drawingNoPictures')
      : stuckOverPictures
        ? t('composer.stickersNoPictures')
        : uploading
          ? t('composer.waitUploads')
          : refused
            ? t('composer.removeRefused')
            : failed
              ? t('composer.fixFailed')
              : null;
  // A drawing alone is a post, so it is not empty.
  return { ready: verdict.ok && !drawingOverPictures && !stuckOverPictures && !uploading && !failed, empty: empty && !verdict.ok, blocker };
}

/** Whether an edit has changed the post, so closing it asks first. */
export function editChanged(target: ComposedPost, w: Written, stickersTouched: boolean): boolean {
  const before = target.media.filter((m) => m.state !== 'removed');
  return (
    cleanPostText(w.title) !== cleanPostText(target.title) ||
    cleanPostBody(w.body) !== cleanPostBody(target.body) ||
    cleanPostText(w.source) !== cleanPostText(target.sourceCredit) ||
    w.meme !== target.meme ||
    (w.replyRule ?? DEFAULT_REPLY_RULE) !== (target.replyRule ?? DEFAULT_REPLY_RULE) ||
    stickersTouched ||
    w.pictures.length !== before.length ||
    w.pictures.some((p, i) => p.mediaKey !== before[i]?.mediaKey || cleanPostText(p.altText) !== cleanPostText(before[i]?.altText))
  );
}

/**
 * The PATCH saving an edit. It carries no decor unless the stickers changed, so the server keeps the post's paper, face
 * and drawing as they are, and moves its stickers with its pictures; who may reply goes only once it has changed. A page
 * left with nothing on it goes, and the paper is sent without it.
 */
export function editRequest(target: ComposedPost, w: Written, changedStickers: PaperSticker[] | null): UpdatePostRequest {
  const patch: UpdatePostRequest = {
    type: derivePostType({ title: w.title, type: w.type }),
    title: w.showTitle && cleanPostText(w.title) ? cleanPostText(w.title) : null,
    body: cleanPostBody(w.body),
    media: w.pictures.map((p) => {
      const alt = cleanPostText(p.altText);
      return alt ? { mediaKey: p.mediaKey!, altText: alt } : { mediaKey: p.mediaKey! };
    }),
    meme: w.meme && w.pictures.length > 0,
    sourceCredit: w.showSource && cleanPostText(w.source) ? cleanPostText(w.source) : null,
  };
  const decor = changedStickers ? decorWith(target.decor, changedStickers) : target.decor;
  if (changedStickers) patch.decor = decor;
  const pages = writtenPages(w.body, decor);
  const filled = filledPages(pages);
  if (w.pictures.length === 0 && filled.length < pages.length) {
    const kept = bindPages(filled, decor?.paper ?? DEFAULT_PAPER);
    patch.body = cleanPostBody(kept.body);
    if (decor) patch.decor = kept.decor;
  }
  if (w.replyRule && w.replyRule !== (target.replyRule ?? DEFAULT_REPLY_RULE)) patch.replyRule = w.replyRule;
  return patch;
}

/**
 * The card for a post being quoted, from the post as its page fetches it, drawn as the wall will draw it once posted.
 * One that is not published, or not there, is the gone card.
 */
export function quoteViewOf(post: ComposedPost): PostQuoteView {
  if (post.status !== 'published' || !post.author) return { gone: true, id: post.id };
  const shown = post.media.filter((m) => m.url && m.state !== 'removed' && m.state !== 'held');
  const first = shown[0];
  return {
    gone: false,
    id: post.id,
    author: { ...post.author, displayName: post.author.displayName ?? null },
    kind: post.type,
    title: post.title,
    excerpt: quoteExcerpt(post.body),
    image: first ? { url: first.url!, alt: first.altText, width: first.width, height: first.height } : null,
    pictures: shown.length,
    poll: Boolean(post.poll),
    at: post.publishedAt ?? post.createdAt,
  };
}
