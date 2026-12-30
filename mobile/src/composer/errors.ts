import { NOTES_MAX, NOTE_MAX, POLL_CHOICE_MAX, POST_PAGES_MAX, STICKERS_MAX, decorErrorCode, type DecorProblem, type PollProblem, type PostProblem } from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import { restrictionOf, restrictionText, type Restriction } from '../reports/sendErrors';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';
import { limitErrorText } from '../limits/limitCopy';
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
  'too-many-photos': 'letters.paper.full',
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
  POLL_NEEDS_QUESTION: 'composer.error.pollQuestion',
  POLL_WITH_PICTURES: 'composer.error.pollWithPictures',
};

/** Why a poll cannot go up, by the reason the server and the composer share (`pollDraftProblem`). */
export const POLL_PROBLEM: Record<PollProblem, TranslationKey> = {
  count: 'composer.error.pollCount',
  empty: 'composer.error.pollEmpty',
  'too-long': 'composer.error.pollTooLong',
  repeated: 'composer.error.pollRepeated',
  days: 'composer.error.pollDays',
};

const isPollProblem = (value: unknown): value is PollProblem => typeof value === 'string' && value in POLL_PROBLEM;

/** A poll's problem in words; a reason this app does not know reads as its most common one. */
function pollProblemText(problem: unknown, t: Translate): string {
  const key = isPollProblem(problem) ? POLL_PROBLEM[problem] : 'composer.error.pollEmpty';
  return key === 'composer.error.pollTooLong' ? t(key, { max: POLL_CHOICE_MAX }) : t(key);
}

/**
 * What Post waits for, said over it when it is pressed, for the problems the composer has no place of its own for: a
 * poll's, a poll beside pictures, and more pages than a post may have. Null for the others, which are shown where they are (the title's hint, the count).
 */
export function blockerText(problem: PostProblem, t: Translate): string | null {
  if (problem.code === 'POLL_INVALID') return pollProblemText(problem.problem, t);
  if (problem.code === 'TOO_MANY_PAGES') return t('composer.pages.full', { max: problem.max });
  if (problem.code === 'POLL_NEEDS_QUESTION' || problem.code === 'POLL_WITH_PICTURES') return t(POST_COPY[problem.code]!);
  return null;
}

/**
 * `maxPictures` is the writer's own limit, which a refused slideshow is told. A post with a drawing (`drawn`) that is
 * refused for the day's checks is told it is the drawing's checks that ran out. A drawing refused by the check comes
 * back as a picture's refusal (`error.rejection`), which the composer says in place with the way to ask a person.
 */
export function describePostError(error: ApiError, t: Translate, maxPictures?: number, drawn = false): string {
  if (error.code === 'TOO_MANY_PICTURES' && maxPictures) return t('composer.error.tooManyPictures', { max: maxPictures });
  if (error.code === 'TOO_MANY_PAGES') return t('composer.pages.full', { max: POST_PAGES_MAX });
  if (error.code === 'RATE_LIMITED' && drawn) return t('composer.error.drawingsToday');
  if (error.code === 'IMAGE_REJECTED' && error.rejection) return t(REFUSAL_KEY[error.rejection.reason]);
  if (error.code === 'POLL_INVALID') return pollProblemText(error.problem, t);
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
  EMPTY_STICKER: 'stickers.cut.allRound',
  BAD_CUT: 'stickers.cut.allRound',
  MALFORMED_IMAGE: 'composer.picture.unreadable',
  IMAGE_TOO_LARGE: 'composer.picture.tooLarge',
  UPLOAD_TOO_LARGE: 'composer.picture.tooLarge',
  IMAGE_REJECTED: 'composer.picture.rejected',
  PICTURES_WAITING: 'composer.picture.othersWait',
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
  const limit = limitErrorText({ kind: 'client', status, code, message: '', details }, t);
  if (limit) return limit;
  const key = code ? PICTURE_COPY[code] : undefined;
  if (key) return t(key);
  if (status === 429) return t('composer.picture.tooMany');
  if (status === 401) return t('upload.sessionExpired');
  return t('picture.uploadFailed');
}
