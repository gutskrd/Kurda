import { numberText, POLL_CHOICE_MAX, STICKERS_MAX, type AppLocale, type PollProblem, type PostProblem } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';
import { describeError } from '../lib/api';
import { restrictionOf, type Restriction } from '../reports/restriction';
import type { ApiError } from '../lib/types';

/** The composer's error codes in the reader's language, since the API's messages are English and for developers. */
const CODE_KEY: Record<string, MessageKey> = {
  // The post.
  EMPTY_POST: 'composer.error.empty',
  TITLE_REQUIRED: 'composer.error.titleRequired',
  TOO_LONG: 'composer.error.tooLong',
  MEME_NEEDS_PICTURE: 'composer.error.memeNeedsPicture',
  POLL_NEEDS_QUESTION: 'composer.error.pollQuestion',
  POLL_WITH_PICTURES: 'composer.error.pollWithPictures',
  QUOTE_NOT_FOUND: 'composer.error.quoteNotFound',
  QUOTE_NOT_ALLOWED: 'composer.error.quoteNotAllowed',
  INVALID_MEDIA: 'composer.error.pictureGone',
  MEDIA_IN_USE: 'composer.error.pictureGone',
  TRUST_VELOCITY: 'composer.error.slowDown',
  AUTO_MODERATED: 'composer.error.restricted',
  MUTED: 'composer.error.restricted',
  // A picture's upload.
  UPLOAD_TOO_LARGE: 'composer.upload.tooLarge',
  IMAGE_TOO_LARGE: 'composer.upload.tooLarge',
  HEIC_UNSUPPORTED: 'composer.upload.heic',
  INVALID_IMAGE: 'composer.upload.notPicture',
  MALFORMED_IMAGE: 'composer.upload.notPicture',
  EMPTY_UPLOAD: 'composer.upload.notPicture',
  MEDIA_UNAVAILABLE: 'picture.storageOff',
  MEDIA_STORAGE_LIMIT_REACHED: 'composer.upload.paused',
  MEDIA_OP_LIMIT_REACHED: 'composer.upload.paused',
  MEDIA_UPLOAD_FAILED: 'composer.upload.failed',
};

/**
 * An account limit behind a refused post or picture (reports/restriction.ts). A bare MUTED is a group mute, which
 * posts never meet, so it keeps the composer's own words.
 */
export function accountLimitOf(error: ApiError): Restriction | null {
  const restriction = restrictionOf(error);
  return restriction && restriction.kind !== 'groupMuted' ? restriction : null;
}

/** `maxPictures` is the writer's own limit, which a refused slideshow is told. */
export function composerErrorText(error: ApiError, t: Translate, maxPictures?: number): string {
  // An account limit says what it stops and until when, and a refused picture why (pictures/words.ts).
  if (accountLimitOf(error) || error.code === 'IMAGE_REJECTED') return describeError(error, t);
  if (error.code === 'TOO_MANY_PICTURES' && maxPictures) return t('composer.error.tooManyPictures', { max: maxPictures });
  if (error.code === 'DECOR_TOO_MANY_STICKERS') return t('composer.error.tooManyStickers', { max: STICKERS_MAX });
  // The poll's reason rides beside the code (lib/api.ts keeps it in `details`).
  const pollProblem = (error.details as { problem?: unknown } | undefined)?.problem;
  if (error.code === 'POLL_INVALID' && isPollProblem(pollProblem)) return pollProblemText(pollProblem, t);
  const key = error.code ? CODE_KEY[error.code] : undefined;
  // A rate limit with a countdown goes to describeError, which shows it.
  if (key && !(error.kind === 'rate_limited' && error.retryAfterSec)) return t(key);
  return describeError(error, t);
}

const POLL_PROBLEMS: readonly PollProblem[] = ['count', 'empty', 'too-long', 'repeated', 'days'];
const isPollProblem = (value: unknown): value is PollProblem => (POLL_PROBLEMS as readonly unknown[]).includes(value);

/** Why a poll cannot go up yet, in the composer's words. */
export function pollProblemText(problem: PollProblem, t: Translate): string {
  switch (problem) {
    case 'count':
      return t('composer.error.pollCount');
    case 'empty':
      return t('composer.error.pollEmpty');
    case 'too-long':
      return t('composer.error.pollTooLong', { max: POLL_CHOICE_MAX });
    case 'repeated':
      return t('composer.error.pollRepeated');
    case 'days':
      return t('composer.error.pollDays');
  }
}

/** Why the Post button is off, for the line beside it. */
export function problemText(problem: PostProblem, t: Translate, locale: AppLocale): string {
  switch (problem.code) {
    case 'EMPTY_POST':
      return t('composer.error.empty');
    case 'TITLE_REQUIRED':
      return t('composer.error.titleRequired');
    case 'TOO_MANY_PICTURES':
      return t('composer.error.tooManyPictures', { max: problem.max });
    case 'TOO_MANY_PAGES':
      return t('composer.error.tooManyPages', { max: numberText(problem.max, locale) });
    case 'MEME_NEEDS_PICTURE':
      return t('composer.error.memeNeedsPicture');
    case 'POLL_NEEDS_QUESTION':
      return t('composer.error.pollQuestion');
    case 'POLL_WITH_PICTURES':
      return t('composer.error.pollWithPictures');
    case 'POLL_INVALID':
      return pollProblemText(problem.problem, t);
    case 'TOO_LONG':
      return problem.field === 'title'
        ? t('composer.tooLong.title', { max: numberText(problem.max, locale) })
        : problem.field === 'altText'
          ? t('composer.tooLong.alt', { max: numberText(problem.max, locale) })
          : problem.field === 'sourceCredit'
            ? t('composer.tooLong.source', { max: numberText(problem.max, locale) })
            : t('composer.tooLong.body', { max: numberText(problem.max, locale) });
  }
}
