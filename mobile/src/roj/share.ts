import { PICTURE_CHECKS_PATH, checksLeftOf, type NewRoj, type PictureCheckAllowance, type RojGround, type RojItem, type RojKind, type RojLayers } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { describeError, type Translate } from '../api/errors';
import { typeOf, type PickedPicture } from '../composer/useComposerPictures';
import { uploadPicture } from '../composer/upload';

/**
 * Sharing a Roj: the day's picture checks for its pictures, the pictures themselves, then the Roj. What went through is
 * kept in `kept`, so trying again after a lost connection sends only what is missing. Nothing leaves the phone before
 * this, and nothing is shared once `wanted` says it was given up.
 */

export interface RojDraft {
  kind: RojKind;
  /** the large picture and a Rûbirû's small one, as they stand on the screen */
  picture: PickedPicture | null;
  face: PickedPicture | null;
  ground: RojGround;
  layers: RojLayers;
}

export interface Kept {
  checked: boolean;
  /** each uploaded picture's key, by the file it came from */
  keys: Map<string, string>;
}

export const nothingKept = (): Kept => ({ checked: false, keys: new Map() });

export type Shared = { ok: true; item: RojItem } | { ok: false; error: string | null };

export async function shareRoj({
  client,
  draft,
  kept,
  t,
  locale,
  onProgress,
  wanted,
  upload = uploadPicture,
}: {
  client: ApiClient;
  draft: RojDraft;
  kept: Kept;
  t: Translate;
  locale: string;
  onProgress: (fraction: number) => void;
  wanted: () => boolean;
  upload?: typeof uploadPicture;
}): Promise<Shared> {
  const pictures = draft.kind === 'words' ? [] : [draft.picture, draft.face].filter((p): p is PickedPicture => p !== null);
  const missing = pictures.filter((p) => !kept.keys.has(p.uri));
  if (missing.length > 0 && !kept.checked) {
    const checks = await client.post<PictureCheckAllowance>(PICTURE_CHECKS_PATH, { count: missing.length });
    const left = checks.ok ? null : checksLeftOf(checks.error.details);
    if (!checks.ok && checks.error.status === 429 && left !== null) return { ok: false, error: left > 0 ? t('composer.checksLeft', { count: left }) : t('composer.checksNone') };
    // Without an answer the upload says itself what is wrong.
    kept.checked = checks.ok;
  }

  const sent = new Map(missing.map((p) => [p.uri, 0]));
  const results = await Promise.all(
    missing.map(async (p) => {
      const res = await upload(
        client,
        { uri: p.uri, contentType: p.contentType || typeOf(p.uri), use: 'roj' },
        t,
        (fraction) => {
          sent.set(p.uri, fraction);
          onProgress([...sent.values()].reduce((a, b) => a + b, 0) / sent.size);
        },
        undefined,
        locale,
      );
      if (res.ok) kept.keys.set(p.uri, res.mediaKey);
      return res;
    }),
  );
  const failed = results.find((r) => !r.ok);
  if (failed && !failed.ok) return { ok: false, error: failed.error };
  if (!wanted()) return { ok: false, error: null };

  const key = (p: PickedPicture | null): string | undefined => (p ? kept.keys.get(p.uri) : undefined);
  const roj: NewRoj =
    draft.kind === 'words'
      ? { kind: 'words', ground: draft.ground, layers: draft.layers }
      : { kind: draft.kind, pictureKey: key(draft.picture), ...(draft.kind === 'rubiru' ? { faceKey: key(draft.face) } : {}), layers: draft.layers };
  const res = await client.post<RojItem>('/roj', roj);
  if (res.ok) return { ok: true, item: res.data };
  if (res.error.code === 'INVALID_MEDIA' || res.error.code === 'MEDIA_IN_USE') {
    // These uploads can no longer be used; the next try sends the pictures afresh.
    kept.keys.clear();
    kept.checked = false;
  }
  return { ok: false, error: describeError(res.error, t) };
}
