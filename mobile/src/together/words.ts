/**
 * Learning together's words on the phone, as the website says them (web/src/together/words.ts): a refusal in the
 * screen's own words, a cheer in the reader's script, and a week's goal counted in words.
 */
import {
  CHEER_WORDS,
  CIRCLE_MAX,
  CIRCLES_EACH,
  localeDir,
  TOGETHER_REFUSALS,
  type Cheer,
  type MilestoneKind,
  type TogetherGoal,
  type TogetherRefusal,
  type TogetherView,
} from '@kurda/shared';
import { describeError, type Translate } from '../api/errors';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';

/** Why someone cannot be asked into a circle, said kindly rather than in the server's English. */
const REFUSED: Record<TogetherRefusal, TranslationKey> = {
  not_connected: 'together.refused.not_connected',
  not_with_everyone: 'together.refused.not_with_everyone',
  switch: 'together.refused.switch',
};

export function refusalText(error: ApiError, t: Translate): string {
  switch (error.code) {
    case 'TOGETHER_CANT_ASK': {
      const reason = (error.details as { reason?: unknown } | null | undefined)?.reason;
      const known = TOGETHER_REFUSALS.find((r) => r === reason);
      return t(known ? REFUSED[known] : 'together.refused.not_connected');
    }
    case 'TOGETHER_THEY_HAVE_MANY':
      return t('together.refused.theyHaveMany', { max: CIRCLES_EACH });
    case 'TOGETHER_FULL':
      return t('together.refused.full', { max: CIRCLE_MAX });
    case 'TOGETHER_TOO_MANY':
      return t('together.refused.tooMany', { max: CIRCLES_EACH });
    case 'TOGETHER_ALREADY_IN':
      return t('together.refused.alreadyIn');
    case 'TOGETHER_NOTHING_TO_CLAIM':
      return t('together.refused.nothing');
    case 'TOGETHER_NOT_FOUND':
      return t('together.refused.gone');
    default:
      return describeError(error, t);
  }
}

/** A cheer in the reader's script: Soranî's letters for those reading a language in Arabic script, Kurmanji's for everyone else. */
export function cheerWord(cheer: Cheer, locale: string): string {
  const word = CHEER_WORDS[cheer];
  return localeDir(locale) === 'rtl' ? word.arabic : word.latin;
}

/** What each cheer means, told to a screen reader beside the Kurdish word. */
export const CHEER_MEANS: Record<Cheer, TranslationKey> = {
  aferin: 'together.means.aferin',
  piroz: 'together.means.piroz',
  biji: 'together.means.biji',
  destxwes: 'together.means.destxwes',
};

export const MILESTONE_LINE: Record<MilestoneKind, TranslationKey> = {
  days: 'together.milestone.days',
  chapter: 'together.milestone.chapter',
  road: 'together.milestone.road',
  story: 'together.milestone.story',
};

export const RECEIVED_LINE: Record<MilestoneKind, TranslationKey> = {
  days: 'together.received.days',
  chapter: 'together.received.chapter',
  road: 'together.received.road',
  story: 'together.received.story',
};

/** The goal's progress in words, such as "3 of 9 learning days this week". */
export function goalLine(goal: Pick<TogetherGoal, 'kind' | 'progress' | 'target'>, t: Translate): string {
  const values = { progress: goal.progress, target: goal.target };
  return goal.kind === 'days' ? t('together.goal.days', values) : t('together.goal.lessons', values);
}

/**
 * The view with its lists always present, so an answer from a server that does not know learning together yet shows an
 * empty page rather than failing.
 */
export function viewOf(answer: Partial<TogetherView> | null | undefined): TogetherView {
  return {
    circles: Array.isArray(answer?.circles) ? answer.circles : [],
    canStart: answer?.canStart === true,
    milestones: Array.isArray(answer?.milestones) ? answer.milestones : [],
    received: Array.isArray(answer?.received) ? answer.received : [],
  };
}
