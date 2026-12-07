import { NOTES_MAX, NOTE_MAX, STICKERS_MAX, decorErrorCode, type DecorProblem } from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import { restrictionOf, restrictionText, type Restriction } from '../reports/sendErrors';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';
import { REFUSAL_KEY, rejectionInBody } from '../pictures/review';

/**
 * What to say when a post or one of its pictures is refused: each code the composer can meet (the server's post codes,
 * its paper's, and the upload pipeline's) gets a sentence in the reader's language saying what to do next; anything
 * else falls back to the app's general wording.
 */

/** Why a post's paper, drawing, notes or stickers cannot go up as they are; the composer prevents most of these. */
export const POST_DECOR_PROBLEM: Record<DecorProblem, TranslationKey> = {
  shape: 'letters.paper.full',
  'too-big': 'letters.paper.full',
  'too-many-strokes': 'letters.paper.full',
  'too-many-points': 'letters.paper.full',
  'stroke-width': 'letters.paper.full',
  'off-page': 'letters.paper.full',
  'too-many-notes': 'composer.paper.notesFull',
  'too-many-stickers': 'composer.paper.stickersFull',
  'note-empty': 'letters.paper.noteLong',
  'note-long': 'letters.paper.noteLong',
  'note-contact': 'composer.paper.noteContact',
  'note-link': 'composer.paper.noteLink',
  'drawing-not-here': 'composer.error.drawingWithPictures',
};

const POST_COPY: Record<string, TranslationKey> = {
  // The paper's refusals, by the codes the server uses (shared decorErrorCode).
  ...Object.fromEntries((Object.keys(POST_DECOR_PROBLEM) as DecorProblem[]).map((problem) => [decorErrorCode(problem), POST_DECOR_PROBLEM[problem]])),
  EMPTY_POST: 'composer.error.empty',
  TITLE_REQUIRED: 'composer.error.titleRequired',
  TOO_LONG: 'composer.error.tooLong',
  MEME_NEEDS_PICTURE: 'composer.error.memeNeedsPicture',
  INVALID_MEDIA: 'composer.error.pictureUnusable',
  MEDIA_IN_USE: 'composer.error.pictureInUse',
  TRUST_VELOCITY: 'composer.error.slowDown',
  AUTO_MODERATED: 'composer.error.paused',
  MUTED: 'composer.error.paused',
  SUSPENDED: 'composer.error.paused',
};

/**
 * `maxPictures` is the writer's own limit, which a refused slideshow is told. A post with a drawing (`drawn`) that is
 * refused for the day's checks is told it is the drawing's checks that ran out. A drawing refused by the check comes
 * back as a picture's refusal (`error.rejection`), which the composer says in place with the way to ask a person.
 */
export function describePostError(error: ApiError, t: Translate, maxPictures?: number, drawn = false): string {
  if (error.code === 'TOO_MANY_PICTURES' && maxPictures) return t('composer.error.tooManyPictures', { max: maxPictures });
  if (error.code === 'RATE_LIMITED' && drawn) return t('composer.error.drawingsToday');
  if (error.code === 'IMAGE_REJECTED' && error.rejection) return t(REFUSAL_KEY[error.rejection.reason]);
  const key = error.code ? POST_COPY[error.code] : undefined;
  if (!key) return describeError(error, t);
  // The paper's sentences name its limits: the stickers' their own, the rest the notes'.
  if (error.code === decorErrorCode('too-many-stickers')) return t(key, { max: STICKERS_MAX });
  return error.code?.startsWith('DECOR_') ? t(key, { max: NOTES_MAX, most: NOTE_MAX }) : t(key);
}

const PICTURE_COPY: Record<string, TranslationKey> = {
  INVALID_IMAGE: 'composer.picture.notImage',
  HEIC_UNSUPPORTED: 'composer.picture.notImage',
  EMPTY_UPLOAD: 'composer.picture.unreadable',
  MALFORMED_IMAGE: 'composer.picture.unreadable',
  IMAGE_TOO_LARGE: 'composer.picture.tooLarge',
  UPLOAD_TOO_LARGE: 'composer.picture.tooLarge',
  IMAGE_REJECTED: 'composer.picture.rejected',
  MEDIA_UNAVAILABLE: 'picture.storageOff',
  MEDIA_STORAGE_LIMIT_REACHED: 'composer.picture.later',
  MEDIA_OP_LIMIT_REACHED: 'composer.picture.later',
  MEDIA_UPLOAD_FAILED: 'composer.picture.later',
  MUTED: 'composer.error.paused',
  SUSPENDED: 'composer.error.paused',
};

/**
 * A limit on the account behind a refused post or picture (reports/sendErrors.ts). A bare MUTED is a group's own mute,
 * which a post never meets, so it keeps the composer's own words.
 */
export function accountLimitOf(error: ApiError): Restriction | null {
  const restriction = restrictionOf(error);
  return restriction && restriction.kind !== 'groupMuted' ? restriction : null;
}

/**
 * A failed upload, from its status and body. A limit on the account says what it stops and until when, as every send
 * path does (reports/sendErrors.ts).
 */
export function describePictureFailure(status: number, body: string, t: Translate, locale?: string): string {
  let code: string | undefined;
  let details: unknown;
  try {
    ({ code, details } = JSON.parse(body) as { code?: string; details?: unknown });
  } catch {
    // Not JSON (a proxy's error page): the status decides.
  }
  const restriction = accountLimitOf({ kind: 'client', status, code, message: '', details });
  if (restriction) return restrictionText(restriction, t, locale);
  // A refused picture says why (pictures/review.ts).
  const rejection = rejectionInBody(status, body);
  if (rejection) return t(REFUSAL_KEY[rejection.reason]);
  const key = code ? PICTURE_COPY[code] : undefined;
  if (key) return t(key);
  if (status === 429) return t('composer.picture.tooMany');
  if (status === 401) return t('upload.sessionExpired');
  return t('picture.uploadFailed');
}
