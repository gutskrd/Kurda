/**
 * How many of a gift, in words: "3 × Çay" from the one pattern each language words its own way, said for one as well so
 * a given gift always shows its amount, and how many a gift's notice says came.
 */
import type { Translate } from '../api/errors';
import { formatNumber } from '../i18n/format';
import type { Locale } from '../i18n/translations';

/** A gift's name with how many of it, "3 × Çay", "1 × Çay". */
export function countedName(name: string, quantity: number, t: Translate, locale: Locale): string {
  return t('gift.count', { count: formatNumber(Math.max(1, quantity), locale), name });
}

/** "3 × Çay" in the words round the name, so the name itself can keep its own language. */
export function countedAround(name: string, quantity: number, t: Translate, locale: Locale): { before: string; after: string } {
  const text = countedName(name, quantity, t, locale);
  const at = text.indexOf(name);
  return at < 0 ? { before: '', after: '' } : { before: text.slice(0, at), after: text.slice(at + name.length) };
}

/**
 * How many came, written for the reader, when a gift's notice was for several ("3"); null for one. The notice never
 * names the gift, which stays a surprise until it is unwrapped.
 */
export function noticeGiftCount(data: Record<string, unknown>, locale: Locale): string | null {
  const quantity = typeof data.quantity === 'string' ? Number(data.quantity) : NaN;
  return Number.isInteger(quantity) && quantity > 1 ? formatNumber(quantity, locale) : null;
}
