/** Who Am I?'s words: each answer in the dialect being played, the reader's gloss for the in-between ones, and a card's kind. */
import { I18nManager, type ViewStyle } from 'react-native';
import { dialectDirection, type GameDialect, type WhoAmIAnswer, type WhoAmISays } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';
import { directionFor } from '../reports/direction';

const CATEGORY_KEY: Record<string, TranslationKey> = {
  animal: 'games.whoAmI.cat.animal',
  object: 'games.whoAmI.cat.object',
  profession: 'games.whoAmI.cat.profession',
  food: 'games.whoAmI.cat.food',
  place: 'games.whoAmI.cat.place',
  nature: 'games.whoAmI.cat.nature',
};

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** Each answer in the dialect's own words, from the catalogue, the same in every language of the app. */
const WORD_KEY: Record<GameDialect, Record<WhoAmISays, TranslationKey>> = {
  kmr: { yes: 'games.whoAmI.yesKmr', sometimes: 'games.whoAmI.sometimesKmr', no: 'games.whoAmI.noKmr', unsure: 'games.whoAmI.unsureKmr' },
  ckb: { yes: 'games.whoAmI.yesCkb', sometimes: 'games.whoAmI.sometimesCkb', no: 'games.whoAmI.noCkb', unsure: 'games.whoAmI.unsureCkb' },
};

/**
 * The two in-between answers in the reader's own words, under the Kurdish. Yes and no are among the first words the
 * course teaches, so they stand alone.
 */
const GLOSS_KEY: Partial<Record<WhoAmISays, TranslationKey>> = { sometimes: 'games.whoAmI.sometimes', unsure: 'games.whoAmI.unsure' };

/**
 * An answer in the dialect's own words: the card's (yes, could be, no) or a friend's, which may also be not sure.
 * Always in the Kurdish being played, whatever the app language.
 */
export function answerWord(dialect: GameDialect, answer: WhoAmIAnswer | 'unsure', t: Translate): string {
  return t(WORD_KEY[dialect][answer]);
}

/** An answer in between in the reader's words; none for yes and no, and none when the reader's language is that Kurdish. */
export function gloss(dialect: GameDialect, answer: WhoAmISays, t: Translate): string | null {
  const key = GLOSS_KEY[answer];
  if (!key) return null;
  const own = t(key);
  return own.toLocaleLowerCase() === answerWord(dialect, answer, t).toLocaleLowerCase() ? null : own;
}

/** A row that starts where the dialect reads from, whatever the app is written in: in Soranî the yes stands on the right. */
export function dialectRow(dialect: GameDialect): ViewStyle['flexDirection'] {
  return directionFor(dialectDirection(dialect).dir === 'rtl', I18nManager.isRTL).row;
}

/** What kind of thing a hidden card is, in the reader's words; null when the card may not say. */
export function kindOf(category: string | null, t: Translate): string | null {
  return category !== null && CATEGORY_KEY[category] ? t(CATEGORY_KEY[category]!) : null;
}

export function kurdish(dialect: GameDialect): { writingDirection: 'rtl' | 'ltr' } {
  return { writingDirection: dialectDirection(dialect).dir };
}
