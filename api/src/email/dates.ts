import { persianDigits, type AppLocale } from '@kurda/shared';

/**
 * Dates as each language's emails write them. Where every runtime names the months as readers expect, the month is
 * named; Kurmancî and Soranî month names are missing or odd in common locale data, and Arabic ones differ by region
 * (ديسمبر or كانون الأول), so those three get the day, month and year in figures. Persian names the Gregorian months the
 * apps show, not the Solar Hijri ones its locale data starts from.
 */
const NAMED_MONTHS: Partial<Record<AppLocale, string>> = { en: 'en-GB', de: 'de-DE', nl: 'nl-NL', fr: 'fr-FR', es: 'es-ES', sv: 'sv-SE', tr: 'tr-TR', fa: 'fa-u-ca-gregory' };

const pad = (n: number): string => String(n).padStart(2, '0');

/** A day where the reader is: "1 December 2026", "1. Dezember 2026", "1 de diciembre de 2026", or "01.12.2026". */
export function emailDay(at: Date, locale: AppLocale, timeZone = 'UTC'): string {
  const named = NAMED_MONTHS[locale];
  if (named) {
    const day = at.toLocaleDateString(named, { day: 'numeric', month: 'long', year: 'numeric', timeZone });
    // French writes the first of a month as an ordinal: 1er décembre
    return locale === 'fr' ? day.replace(/^1 /, '1er ') : day;
  }
  const parts = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')}.${part('month')}.${part('year')}`;
}

/** A moment in UTC, which every reader reads alike: "14. Dezember 2026, 18:00 UTC", or "14.12.2026, 18:00 UTC". */
export function emailMoment(at: Date, locale: AppLocale): string {
  const time = `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`;
  return locale === 'fa' ? `${emailDay(at, locale)}، ${persianDigits(time)} UTC` : `${emailDay(at, locale)}, ${time} UTC`;
}
