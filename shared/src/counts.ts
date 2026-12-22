/**
 * Counts shown where room is short (a profile's figures, a tile's views, a purse): 999 as it is, 5000 as "5K", 12 345
 * as "12.3K", 128 450 as "128K", 1 240 000 as "1.2M", in the reader's language. Screen readers are given the whole number.
 */
import { numberFormat, numberText } from './locale-text.js';

/** Languages whose short form leaves thousands whole, and the word they shorten "thousand" to in its place. */
const THOUSANDS: Readonly<Record<string, string>> = { de: 'Tsd.' };

/**
 * Languages whose own short forms are unfamiliar to their readers (Kurmancî "H" and "MN", Soranî "G"), which take the
 * letters every social app shows instead, with their own digits and decimal mark: "3,4K", "5,6M".
 */
const LETTERED: ReadonlySet<string> = new Set(['ku', 'ckb']);
const LETTERS = ['', 'K', 'M', 'B', 'T'] as const;

/**
 * Which way a count is cut to the figures it is shown with. Down by default, so a balance or a bar's progress never
 * reads as more than it is (1 299 Zêr is "1.2K"); up for what is still needed, so a shortfall never reads as less.
 */
export type CompactCut = 'down' | 'up';

/** A count shortened for a tight spot, in `locale`'s words and digits. */
export function compactCount(value: number, locale: string, cut: CompactCut = 'down'): string {
  const n = Math.round(value);
  const size = Math.abs(n);
  if (size < 1000) return plain(n, locale);
  const step = cut === 'up' ? Math.ceil : Math.floor;
  const { exp, decimals } = scaleOf(size, step);
  const unit = 1000 ** exp;
  // cut to the figures it is shown with first, so the formatter's own rounding has nothing left to change
  const lead = (Math.sign(n) * step((size * 10 ** decimals) / unit)) / 10 ** decimals;
  const lang = locale.split('-')[0] ?? '';
  try {
    if (LETTERED.has(lang)) return `${fixed(lead, decimals, locale)}${LETTERS[exp]}`;
    const short = numberFormat(locale, { notation: 'compact', maximumFractionDigits: decimals }).format(lead * unit);
    const word = THOUSANDS[lang];
    // German keeps 5000 and 12.345 whole in its short form; those are written with "Tsd." as German readers expect.
    if (word && exp === 1 && !/\p{L}/u.test(short)) return `${fixed(lead, decimals, locale)}\u00a0${word}`;
    return short;
  } catch {
    return plain(n, locale);
  }
}

/**
 * The power of a thousand a count is shown in, and its decimals: one while the leading part is under a hundred
 * ("12.3K"), none after ("128K"). A count cut up to a thousand of one unit is shown in the next ("1M", not "1000K").
 */
function scaleOf(size: number, step: (x: number) => number): { exp: number; decimals: number } {
  let exp = Math.min(Math.floor(Math.log10(size) / 3), LETTERS.length - 1);
  // a power of a thousand the logarithm lands just short of
  if (exp < LETTERS.length - 1 && size >= 1000 ** (exp + 1)) exp += 1;
  let decimals = size / 1000 ** exp >= 100 ? 0 : 1;
  if (exp < LETTERS.length - 1 && step((size * 10 ** decimals) / 1000 ** exp) >= 1000 * 10 ** decimals) {
    exp += 1;
    decimals = 1;
  }
  return { exp, decimals };
}

function fixed(value: number, decimals: number, locale: string): string {
  return numberText(value, locale, { maximumFractionDigits: decimals });
}

function plain(n: number, locale: string): string {
  try {
    return numberText(n, locale);
  } catch {
    return String(n);
  }
}
