/** What the composer starts from: the post being edited or finished, a draft kept on this device, or a blank box. */
import type { PostDraft, WrittenPostType } from '@kurda/shared';
import type { ComposerPicture } from './PictureTiles';
import type { ComposedPost } from './types';

let seq = 0;
/** A picture's own id on this page. */
export const localId = (): string => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

/**
 * Which picture each sticker's place counts to: along a post's every picture, a removed one included and not shown here
 * (null), or along a draft's pictures as they are.
 */
export function stickerIds(post: ComposedPost | null | undefined, pictures: readonly ComposerPicture[]): Array<string | null> {
  if (!post) return pictures.map((p) => p.id);
  let next = 0;
  return post.media.map((m) => (m.state === 'removed' ? null : (pictures[next++]?.id ?? null)));
}

/** The kind a title cannot imply, which is only a helbest. */
export function initialType(post: ComposedPost | null | undefined): WrittenPostType | null {
  return post?.type === 'poem' ? 'poem' : null;
}

export function initialPictures(post: ComposedPost | null | undefined, draft: PostDraft | undefined): ComposerPicture[] {
  if (post) {
    // A picture moderation took down stays with the post on the server, out of sight; it is not edited.
    return post.media.filter((m) => m.state !== 'removed').map((m) => ({
      id: localId(),
      file: null,
      previewUrl: m.url,
      mediaKey: m.mediaKey,
      serverUrl: m.url,
      altText: m.altText ?? '',
      // Unknown for a posted picture (PostMediaView does not say), and never shown for one.
      ownWork: true,
      status: 'ready',
      progress: 1,
      error: null,
      // One still waiting for a person is marked as it is on the post's page.
      review: m.state === 'held' ? 'held' : null,
      rejection: null,
      existing: true,
    }));
  }
  return (draft?.pictures ?? []).map((p) => ({
    id: localId(),
    file: null,
    previewUrl: p.localUri,
    mediaKey: p.mediaKey,
    serverUrl: p.localUri,
    altText: p.altText,
    ownWork: p.ownWork,
    status: 'ready',
    progress: 1,
    error: null,
    // A draft does not keep whether its picture was held; the post says so once posted.
    review: null,
    rejection: null,
    existing: false,
  }));
}
