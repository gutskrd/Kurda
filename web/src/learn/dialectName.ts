/** How a course's variety is named and marked, apart from the lesson map so a game invite can use it without loading the map. */
import { isSoraniDialect } from '@kurda/shared';

/** A course's variety in its own spelling, the same in every interface language. */
export function dialectName(dialect: string): string {
  if (isSoraniDialect(dialect)) return 'Soranî';
  const d = dialect.trim().toLowerCase();
  if (d === 'kurmanji' || d === 'kurmancî' || d === 'kurmanci' || d === 'kmr') return 'Kurmancî';
  return dialect;
}

/**
 * The attributes Kurdish text needs to be spoken as Kurdish and laid out right: `ku` for Kurmancî, `ckb` with `rtl` for
 * Soranî, as the alphabet page marks its letters.
 */
export function kurdishText(dialect: string | null | undefined): { lang: 'ku' | 'ckb'; dir: 'ltr' | 'rtl' } {
  return isSoraniDialect(dialect) ? { lang: 'ckb', dir: 'rtl' } : { lang: 'ku', dir: 'ltr' };
}
