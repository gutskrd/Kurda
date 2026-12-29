import { CUT_BOX, writeCut, type MadeSticker, type PaperStroke, type PictureRejection, type StickerCut } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { describeError, type Translate } from '../api/errors';
import { describePictureFailure } from '../composer/errors';
import type { PickedPicture } from '../composer/picked';
import { LONGEST_SENT, readyToSend } from '../composer/readyToSend';
import { sendPicture } from '../composer/upload';
import { rejectionInBody, rejectionOf } from '../pictures/review';
import type { Photo } from './CutPage';
import type { Part } from './cutFrame';

/** Making a sticker: the photo as it is cut, what goes up of it, and the answer (api stickers/routes.ts). */

export type Making = { ok: true; made: MadeSticker } | { ok: false; said: string; rejection?: PictureRejection };

/** The longest side of what goes up: the server cuts at this size. */
const SENT = CUT_BOX + 24;

/**
 * The photo standing upright at the size it is worked on. A camera's photo may be stored lying on its side with a note
 * saying so, and a part measured on the one is not where it is on the other, so it is always written anew.
 */
export async function uprightPhoto(picture: PickedPicture): Promise<Photo> {
  const { width = 0, height = 0, contentType } = picture;
  const large = Math.max(width, height) > LONGEST_SENT;
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const work = ImageManipulator.manipulate(picture.uri);
  if (large) work.resize(width >= height ? { width: LONGEST_SENT } : { height: LONGEST_SENT });
  const image = await work.renderAsync();
  // A PNG may be a cut-out already, so it stays one.
  const png = contentType === 'image/png';
  const saved = await image.saveAsync({ compress: 0.9, format: png ? SaveFormat.PNG : SaveFormat.JPEG });
  image.release();
  work.release();
  return { uri: saved.uri, contentType: png ? 'image/png' : 'image/jpeg', width: saved.width, height: saved.height };
}

async function cropped(photo: Photo, part: Part): Promise<PickedPicture> {
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const [originX, originY] = [Math.floor(part.x), Math.floor(part.y)];
  const width = Math.max(1, Math.min(photo.width - originX, Math.round(part.width)));
  const height = Math.max(1, Math.min(photo.height - originY, Math.round(part.height)));
  const work = ImageManipulator.manipulate(photo.uri).crop({ originX, originY, width, height });
  if (Math.max(width, height) > SENT) work.resize(width >= height ? { width: SENT } : { height: SENT });
  const image = await work.renderAsync();
  const png = photo.contentType === 'image/png';
  const saved = await image.saveAsync({ compress: 0.88, format: png ? SaveFormat.PNG : SaveFormat.JPEG });
  image.release();
  work.release();
  return { uri: saved.uri, contentType: photo.contentType, width: saved.width, height: saved.height };
}

export async function makeFromPhoto(client: ApiClient, photo: Photo, part: Part, cut: StickerCut, t: Translate, locale: string): Promise<Making> {
  try {
    const picture = await readyToSend(await cropped(photo, part));
    const res = await sendPicture(client, `/me/stickers/own?cut=${encodeURIComponent(writeCut(cut))}`, picture);
    if (!res) return { ok: false, said: t('upload.sessionExpired') };
    if (res.status === 201) return { ok: true, made: JSON.parse(res.body) as MadeSticker };
    const rejection = rejectionInBody(res.status, res.body);
    return { ok: false, said: describePictureFailure(res.status, res.body, t, locale), ...(rejection ? { rejection } : {}) };
  } catch {
    return { ok: false, said: t('error.offline') };
  }
}

export async function makeFromDrawing(client: ApiClient, strokes: readonly PaperStroke[], t: Translate): Promise<Making> {
  const res = await client.post<MadeSticker>('/me/stickers/own/drawing', { strokes });
  if (res.ok) return { ok: true, made: res.data };
  const rejection = rejectionOf(res.error);
  return { ok: false, said: describeError(res.error, t), ...(rejection ? { rejection } : {}) };
}
