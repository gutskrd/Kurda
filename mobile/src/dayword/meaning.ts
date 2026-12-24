import { dayWordKurdish, wordPictureName, type DayWordId } from '@kurda/shared';
import type { Locale } from '../i18n/translations';
import type { CourseScript } from '../learn/courseDialect';

/** A word said another way for whoever reads `locale`: its meaning, or for a reader of Kurdish the other Kurdish's word. */
export function meaningOf(word: DayWordId, locale: Locale, dialect: CourseScript): string {
  if (locale === 'ku' || locale === 'ckb') return dayWordKurdish(word, dialect === 'kmr' ? 'ckb' : 'kmr');
  return wordPictureName(word, locale);
}

/** The language a word of a Kurdish is read out in. */
export const spokenIn = (dialect: CourseScript): 'ku' | 'ckb' => (dialect === 'ckb' ? 'ckb' : 'ku');
