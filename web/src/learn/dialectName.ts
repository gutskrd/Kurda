/** How a course's variety is named and marked, apart from the lesson map so a game invite can use it without loading the map. */
import { isSoraniDialect } from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';

/**
 * A variety's name for the reader: Kurmancî and Soranî in every Latin-script language, and in their own script for
 * Soranî, Arabic and Persian readers. A variety Hevalo does not teach keeps the name it came with.
 */
export function dialectName(t: Translate, dialect: string): string {
  if (isSoraniDialect(dialect)) return t('road.dialect.ckb');
  const d = dialect.trim().toLowerCase();
  if (d === 'kurmanji' || d === 'kurmancî' || d === 'kurmanci' || d === 'kmr') return t('road.dialect.kmr');
  return dialect;
}

/**
 * The attributes Kurdish text needs to be spoken as Kurdish and laid out right: `ku` for Kurmancî, `ckb` with `rtl` for
 * Soranî, as the alphabet page marks its letters.
 */
export function kurdishText(dialect: string | null | undefined): { lang: 'ku' | 'ckb'; dir: 'ltr' | 'rtl' } {
  return isSoraniDialect(dialect) ? { lang: 'ckb', dir: 'rtl' } : { lang: 'ku', dir: 'ltr' };
}
