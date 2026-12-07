/** How the dictionary sets a Kurdish word, whichever screen shows it. */
import type { TextStyle } from 'react-native';
import { isSoraniDialect, textScript } from '@kurda/shared';

/** A Kurdish word as a screen reader and the page should take it: Soranî's Arabic script right to left, Kurmancî left to right. */
export function kurdishWord(word: string): { lang: 'ku' | 'ckb'; style: TextStyle } {
  const sorani = textScript(word) === 'arabic';
  return { lang: sorani ? 'ckb' : 'ku', style: { writingDirection: sorani ? 'rtl' : 'ltr' } };
}

/** The dictionary's name for a dialect ("kurmanji", "sorani") as the key of its name in the reader's language, if it is one. */
export function dialectKey(dialect: string): 'dialect.kurmanci' | 'dialect.sorani' | null {
  if (isSoraniDialect(dialect)) return 'dialect.sorani';
  return ['kurmanji', 'kurmanci', 'kurmancî', 'kmr'].includes(dialect.trim().toLowerCase()) ? 'dialect.kurmanci' : null;
}
