/**
 * Counts shown where room is short (a profile's figures, a tile's views, a purse): 999 as it is, 5000 as "5K", 12 345
 * as "12.3K", 128 450 as "128K", 1 240 000 as "1.2M", in the reader's language. Screen readers are given the whole number.
 */
import { numberText } from './number-text.js';

const LETTERS = ['K', 'M', 'B', 'T'] as const;

/**
 * What a language writes behind a count cut to thousands, millions and on. They stand here because an iPhone's engine
 * has none. Kurdish takes the letters every social app shows: its own ("H" and "MN", "G") are unfamiliar to its readers.
 */
const SHORT: Readonly<Record<string, readonly string[]>> = {
  nl: ['K', '\u00a0mln.', '\u00a0mld.', '\u00a0bln.'],
  de: ['\u00a0Tsd.', '\u00a0Mio.', '\u00a0Mrd.', '\u00a0Bio.'],
  es: ['\u00a0mil', '\u00a0M', '\u00a0mil\u00a0M', '\u00a0B'],
  fr: ['\u00a0k', '\u00a0M', '\u00a0Md', '\u00a0Bn'],
  sv: ['\u00a0tn', '\u00a0mn', '\u00a0md', '\u00a0bn'],
  tr: ['\u00a0B', '\u00a0Mn', '\u00a0Mr', '\u00a0Tn'],
  ar: ['\u00a0ألف', '\u00a0مليون', '\u00a0مليار', '\u00a0ترليون'],
  fa: ['\u00a0هزار', '\u00a0میلیون', '\u00a0میلیارد', '\u00a0تریلیون'],
};
/** Arabic counts three to nine of them in the plural. */
const ARABIC_THOUSANDS = '\u00a0آلاف';

/**
 * Which way a count is cut to the figures it is shown with. Down by default, so a balance or a bar's progress never
 * reads as more than it is (1 299 Zêr is "1.2K"); up for what is still needed, so a shortfall never reads as less.
 */
export type CompactCut = 'down' | 'up';

/** A count shortened for a tight spot, in `locale`'s words and digits. */
export function compactCount(value: number, locale: string, cut: CompactCut = 'down'): string {
  const n = Math.round(value);
  const size = Math.abs(n);
  if (size < 1000) return numberText(n, locale);
  const step = cut === 'up' ? Math.ceil : Math.floor;
  const { exp, decimals } = scaleOf(size, step);
  const unit = 1000 ** exp;
  const lead = (Math.sign(n) * step((size * 10 ** decimals) / unit)) / 10 ** decimals;
  const lang = locale.split('-')[0] ?? '';
  const few = lang === 'ar' && exp === 1 && [3, 4, 5, 6, 7, 8, 9].includes(Math.abs(lead));
  return `${numberText(lead, locale, { maximumFractionDigits: decimals })}${few ? ARABIC_THOUSANDS : (SHORT[lang] ?? LETTERS)[exp - 1]!}`;
}

/**
 * The power of a thousand a count is shown in, and its decimals: one while the leading part is under a hundred
 * ("12.3K"), none after ("128K"). A count cut up to a thousand of one unit is shown in the next ("1M", not "1000K").
 */
function scaleOf(size: number, step: (x: number) => number): { exp: number; decimals: number } {
  let exp = Math.min(Math.floor(Math.log10(size) / 3), LETTERS.length);
  // a power of a thousand the logarithm lands just short of
  if (exp < LETTERS.length && size >= 1000 ** (exp + 1)) exp += 1;
  let decimals = size / 1000 ** exp >= 100 ? 0 : 1;
  if (exp < LETTERS.length && step((size * 10 ** decimals) / 1000 ** exp) >= 1000 * 10 ** decimals) {
    exp += 1;
    decimals = 1;
  }
  return { exp, decimals };
}
