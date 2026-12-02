import { describeError, type Translate } from '../api/errors';
import { restrictionOf, restrictionText, type Restriction } from '../reports/sendErrors';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';
import { REFUSAL_KEY, rejectionInBody } from '../pictures/review';

/**
 * What to say when a post or one of its pictures is refused: each code the composer can meet (the server's post codes
 * and the upload pipeline's) gets a sentence in the reader's language saying what to do next; anything
 * else falls back to the app's general wording.
 */

const POST_COPY: Record<string, TranslationKey> = {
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

/** `maxPictures` is the writer's own limit, which a refused slideshow is told. */
export function describePostError(error: ApiError, t: Translate, maxPictures?: number): string {
  if (error.code === 'TOO_MANY_PICTURES' && maxPictures) return t('composer.error.tooManyPictures', { max: maxPictures });
  const key = error.code ? POST_COPY[error.code] : undefined;
  return key ? t(key) : describeError(error, t);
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
