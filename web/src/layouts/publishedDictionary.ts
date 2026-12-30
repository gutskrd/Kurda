import type { AppLocale } from '@kurda/shared';

/**
 * The published dictionary, in Kurmancî for Kurmancî readers and English for everyone else. These are real files outside
 * the site's routes, so link to them with a plain anchor.
 */
export function publishedDictionary(locale: AppLocale): string {
  return locale === 'ku' ? '/ferheng/' : '/dictionary/';
}
