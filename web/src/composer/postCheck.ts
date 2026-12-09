/**
 * What the composer's words and pictures make, worked out without the screen: the draft kept on this device, whether
 * Post can go and what it waits for, and for an edit what changed and the PATCH that says so.
 */
import {
  POST_DRAFT_VERSION,
  canPost,
  cleanPostText,
  derivePostType,
  postTextLength,
  type PaperSticker,
  type PostDraft,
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
}

/** The draft kept on this device: only a picture the server has can be shown again after a reload, with its stickers. */
export function draftOf(w: Written, stuck: PostStickers): PostDraft {
  const kept = w.pictures.filter((p) => p.status === 'ready' && p.mediaKey && p.serverUrl);
  return {
    version: POST_DRAFT_VERSION,
    type: w.type,
    title: w.showTitle ? w.title : '',
    body: w.body,
    pictures: kept.map((p) => ({ mediaKey: p.mediaKey, localUri: p.serverUrl, altText: p.altText, ownWork: p.ownWork })),
    meme: w.meme && w.pictures.length > 0,
    sourceCredit: w.showSource ? w.source : '',
    decor: decorWith(null, joinStickers(stuck, kept.map((p) => p.id))),
    savedAt: Date.now(),
  };
}

/**
 * Whether the post can go as far as its contents go (the screen adds its own waits), and if not why, in the order the
 * writer should hear it. An empty box needs no explanation: Post stays in reach and a press points at the box.
 */
export function postCheck(
  w: Written,
  { drawn, stuckOnPaper, maxPictures, maxBody }: { drawn: boolean; stuckOnPaper: boolean; maxPictures: number; maxBody: number },
  t: Translate,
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
  const empty = !postTextLength(w.body) && !postTextLength(w.title) && !postTextLength(w.source) && w.pictures.length === 0;
  const blocker = !verdict.ok
    ? empty
      ? null
      : problemText(verdict.problem, t)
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
    cleanPostText(w.body) !== cleanPostText(target.body) ||
    cleanPostText(w.source) !== cleanPostText(target.sourceCredit) ||
    w.meme !== target.meme ||
    stickersTouched ||
    w.pictures.length !== before.length ||
    w.pictures.some((p, i) => p.mediaKey !== before[i]?.mediaKey || cleanPostText(p.altText) !== cleanPostText(before[i]?.altText))
  );
}

/**
 * The PATCH saving an edit. It carries no decor unless the stickers changed, so the server keeps the post's paper, face
 * and drawing as they are, and moves its stickers with its pictures.
 */
export function editRequest(target: ComposedPost, w: Written, changedStickers: PaperSticker[] | null): UpdatePostRequest {
  const patch: UpdatePostRequest = {
    type: derivePostType({ title: w.title, type: w.type }),
    title: w.showTitle && cleanPostText(w.title) ? cleanPostText(w.title) : null,
    body: cleanPostText(w.body),
    media: w.pictures.map((p) => {
      const alt = cleanPostText(p.altText);
      return alt ? { mediaKey: p.mediaKey!, altText: alt } : { mediaKey: p.mediaKey! };
    }),
    meme: w.meme && w.pictures.length > 0,
    sourceCredit: w.showSource && cleanPostText(w.source) ? cleanPostText(w.source) : null,
  };
  if (changedStickers) patch.decor = decorWith(target.decor, changedStickers);
  return patch;
}
