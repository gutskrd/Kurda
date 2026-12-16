import { decorErrorCode, type DecorProblem } from '@kurda/shared';
import type { ApiError } from '../lib/types';
import type { MessageKey } from '../i18n/en';
import type { Translate } from '../i18n/I18nProvider';
import { DECOR_PROBLEM, decorMax } from './paper';

/**
 * The letters' own refusals in plain words (api/src/letters/service.ts). The page checks letters before sending, so
 * most come from a second tab or a pen pal acting first; anything else is described as usual.
 */
const TEXT: Readonly<Record<string, MessageKey>> = {
  BIRD_OUT: 'letters.error.birdOut',
  PEN_PALS_FULL: 'letters.error.full',
  NOT_YOUR_TURN: 'letters.error.notYourTurn',
  LETTERS_TODAY: 'letters.error.today',
  LETTERS_ENDED: 'letters.thread.closed',
  LETTERS_BANDS: 'letters.error.bands',
  // from 13 to 15 without a parent's yes: the same sentence as the page's own
  LETTERS_NEED_PARENT: 'letters.refusal.parent',
  LETTER_SHORT: 'letters.problem.short',
  LETTER_LONG: 'letters.problem.long',
  LETTER_LINK: 'letters.problem.link',
  LETTER_CONTACT: 'letters.problem.contact',
  VISITOR_HERE: 'letters.error.visitorHere',
  NO_BIRDS_OUT: 'letters.error.noBirds',
  CALLS_TODAY: 'letters.callsDone',
  NO_VISITOR: 'letters.visitor.gone',
  BIRD_GONE: 'letters.visitor.gone',
};

/** The paper's own refusals (shared decorErrorCode: 'note-contact' comes back as DECOR_NOTE_CONTACT), said as the composer says them. */
const DECOR_CODES: Readonly<Record<string, DecorProblem>> = Object.fromEntries((Object.keys(DECOR_PROBLEM) as DecorProblem[]).map((problem) => [decorErrorCode(problem), problem]));

export function letterErrorText(error: ApiError, t: Translate): string | null {
  const decor = error.code ? DECOR_CODES[error.code] : undefined;
  if (decor) return t(DECOR_PROBLEM[decor], { max: decorMax(decor) });
  const key = error.code ? TEXT[error.code] : undefined;
  return key ? t(key) : null;
}
