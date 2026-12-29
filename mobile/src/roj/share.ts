import { PICTURE_CHECKS_PATH, checksLeftOf, type NewRoj, type PictureCheckAllowance, type RojCard, type RojGround, type RojItem, type RojKind, type RojLayers, type RojTray, type RojWho } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { describeError, isOffline, notReached, type Translate } from '../api/errors';
import { typeOf, type PickedPicture } from '../composer/picked';
import { readyToSend } from '../composer/readyToSend';
import type { uploadPicture } from '../composer/upload';
import type { Film } from './film/films';
import type { uploadFilm } from './film/uploadFilm';
import { isPainted } from './make';
import type { MadeCard } from './sending';

/**
 * Sharing a Roj: the day's picture checks for its pictures, the pictures themselves, then the Roj. What went through is
 * kept in `kept`, so trying again after a lost connection sends only what is missing. Nothing leaves the phone before
 * this, and nothing is shared once `wanted` says it was given up.
 */

export interface RojDraft {
  kind: RojKind;
  /** the painted card, in place of a picture */
  card: MadeCard | null;
  /** the large picture and a Rûbirû's small one, as they stand on the screen */
  picture: PickedPicture | null;
  face: PickedPicture | null;
  /** a video, in place of the pictures */
  film?: Film | null;
  ground: RojGround;
  layers: RojLayers;
  who?: RojWho;
}

export interface Kept {
  checked: boolean;
  /** The Roj itself was asked for once, and the answer may have been lost on the way. */
  asked: boolean;
  /** each uploaded picture's key, or a video's id, by the file it came from */
  keys: Map<string, string>;
}

export const nothingKept = (): Kept => ({ checked: false, asked: false, keys: new Map() });

/** `item` is null for one that had already arrived, when only the answer was lost; `offline` says that trying again later may do. */
export type Shared = { ok: true; item: RojItem | null } | { ok: false; error: string | null; offline?: boolean };

/** Whether something painted, asked for since `since`, is in the day already: it has no picture the server would know it by. */
async function arrivedBefore(client: ApiClient, draft: RojDraft, since: number): Promise<boolean> {
  const res = await client.get<RojTray>('/roj');
  const said = (layers: RojLayers, card: RojCard | null): string =>
    JSON.stringify([layers.texts.map((text) => text.text), layers.word?.id ?? null, card && [card.of, card.unit, card.title]]);
  const asked = said(draft.layers, draft.card?.card ?? null);
  return res.ok && res.data.own.some((item) => item.kind === draft.kind && Date.parse(item.createdAt) >= since - CLOCKS_APART_MS && said(item.layers, item.card) === asked);
}
/** What says that an upload is no longer there to be shared. */
const AFRESH: ReadonlySet<string> = new Set(['INVALID_MEDIA', 'MEDIA_IN_USE', 'VIDEO_NOT_FOUND', 'VIDEO_NOT_ARRIVED', 'VIDEO_SHARED']);
/** How far the phone's clock and the server's may differ. */
const CLOCKS_APART_MS = 5 * 60 * 1000;

export async function shareRoj({
  client,
  draft,
  kept,
  since,
  t,
  locale,
  onProgress,
  wanted,
  upload,
  sendFilm,
}: {
  client: ApiClient;
  draft: RojDraft;
  kept: Kept;
  /** When Share was pressed. */
  since: number;
  t: Translate;
  locale: string;
  onProgress: (fraction: number) => void;
  wanted: () => boolean;
  upload?: typeof uploadPicture;
  sendFilm?: typeof uploadFilm;
}): Promise<Shared> {
  const { film } = draft;
  if (film && !kept.keys.has(film.uri)) {
    const res = await (sendFilm ?? (await import('./film/uploadFilm')).uploadFilm)(client, film.uri, t, onProgress);
    if (!res.ok) return { ok: false, error: res.error, offline: res.offline === true };
    kept.keys.set(film.uri, res.id);
  }
  const id = film ? kept.keys.get(film.uri) : undefined;
  const pictures = film || isPainted(draft.kind) ? [] : [draft.picture, draft.face].filter((p): p is PickedPicture => p !== null);
  const missing = pictures.filter((p) => !kept.keys.has(p.uri));
  if (missing.length > 0 && !kept.checked) {
    const checks = await client.post<PictureCheckAllowance>(PICTURE_CHECKS_PATH, { count: missing.length });
    const left = checks.ok ? null : checksLeftOf(checks.error.details);
    if (!checks.ok && checks.error.status === 429 && left !== null) return { ok: false, error: left > 0 ? t('composer.checksLeft', { count: left }) : t('composer.checksNone') };
    // Without an answer the upload says itself what is wrong.
    kept.checked = checks.ok;
  }

  const sent = new Map(missing.map((p) => [p.uri, 0]));
  // Home shows how a day is getting on, and only loads what sends it once there is one.
  const send = missing.length > 0 ? (upload ?? (await import('../composer/upload')).uploadPicture) : null;
  const results = await Promise.all(
    missing.map(async (p) => {
      const ready = await readyToSend(p);
      const res = await send!(
        client,
        { uri: ready.uri, contentType: ready.contentType || typeOf(ready.uri), use: 'roj' },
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
  if (failed && !failed.ok) return { ok: false, error: failed.error, offline: failed.offline === true };
  if (!wanted()) return { ok: false, error: null };
  if (kept.asked && isPainted(draft.kind) && (await arrivedBefore(client, draft, since))) return { ok: true, item: null };

  const key = (p: PickedPicture | null): string | undefined => (p ? kept.keys.get(p.uri) : undefined);
  const { card } = draft;
  const shape: NewRoj = card
    ? { kind: 'card', card: { of: card.card.of, ...(card.id ? { id: card.id } : {}) }, layers: draft.layers }
    : draft.kind === 'words'
      ? { kind: 'words', ground: draft.ground, layers: draft.layers }
      : id
        ? { kind: 'video', videoId: id, layers: draft.layers }
        : { kind: draft.kind, pictureKey: key(draft.picture), ...(draft.kind === 'rubiru' ? { faceKey: key(draft.face) } : {}), layers: draft.layers };
  const roj: NewRoj = draft.who ? { ...shape, who: draft.who } : shape;
  const askedBefore = kept.asked;
  kept.asked = true;
  const res = await client.post<RojItem>('/roj', roj);
  if (res.ok) return { ok: true, item: res.data };
  // The pictures or the video of a try whose answer was lost are in a day: that try arrived.
  if (askedBefore && (res.error.code === 'MEDIA_IN_USE' || res.error.code === 'VIDEO_SHARED')) return { ok: true, item: null };
  if (!notReached(res.error)) kept.asked = false;
  if (AFRESH.has(res.error.code ?? '')) {
    // These uploads can no longer be used; the next try sends them afresh.
    kept.keys.clear();
    kept.checked = false;
  }
  return { ok: false, error: describeError(res.error, t), offline: isOffline(res.error) };
}
