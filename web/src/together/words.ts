import { CHEER_WORDS, CIRCLE_MAX, CIRCLES_EACH, TOGETHER_REFUSALS, localeDir, type Cheer, type MilestoneKind, type TogetherGoal, type TogetherRefusal } from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { describeError } from '../lib/api';
import type { ApiError } from '../lib/types';

/** The page's own words for the reasons learning together can be refused, so nothing reads as the server's English. */
const REFUSED: Record<TogetherRefusal, MessageKey> = {
  not_connected: 'together.refused.not_connected',
  not_with_everyone: 'together.refused.not_with_everyone',
  switch: 'together.refused.switch',
};

export function refusalText(error: ApiError, t: Translate): string {
  switch (error.code) {
    case 'TOGETHER_CANT_ASK': {
      const reason = (error.details as { reason?: unknown } | null | undefined)?.reason;
      const known = TOGETHER_REFUSALS.find((r) => r === reason);
      return known ? t(REFUSED[known]) : t('together.refused.not_connected');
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

export const CHEER_MEANS: Record<Cheer, MessageKey> = {
  aferin: 'together.means.aferin',
  piroz: 'together.means.piroz',
  biji: 'together.means.biji',
  destxwes: 'together.means.destxwes',
};

export const MILESTONE_LINE: Record<MilestoneKind, MessageKey> = {
  days: 'together.milestone.days',
  chapter: 'together.milestone.chapter',
  road: 'together.milestone.road',
  story: 'together.milestone.story',
};

export const RECEIVED_LINE: Record<MilestoneKind, MessageKey> = {
  days: 'together.received.days',
  chapter: 'together.received.chapter',
  road: 'together.received.road',
  story: 'together.received.story',
};

/** The goal's progress in words, such as "3 of 9 learning days this week". */
export function goalLine(goal: Pick<TogetherGoal, 'kind' | 'progress' | 'target'>, t: Translate, number: (n: number) => string): string {
  const values = { progress: number(goal.progress), target: number(goal.target) };
  return goal.kind === 'days' ? t('together.goal.days', values) : t('together.goal.lessons', values);
}
