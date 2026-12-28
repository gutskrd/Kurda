/**
 * Pure locale-aware formatting, with no React Native. Numbers and dates go through the shared locale-text, so separators,
 * names and date order follow the user's language on every phone. Event windows are stored in UTC and shown in the device's
 * time zone.
 */
import { compactCount, dateText, numberFormat, numberText, type CompactCut } from '@kurda/shared';
import { RTL_LOCALES, type Locale } from './translations.js';

export function isRTL(locale: Locale): boolean {
  return RTL_LOCALES.includes(locale);
}

/** Arabic-script letters; Latin ones are those of Kurmancî and the other Latin-script languages here. */
const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_LETTER = /[A-Za-z\u00C0-\u024F]/;

/**
 * A line in a right-to-left language that opens on a Latin word ("Hevalo تەنها…") with a right-to-left mark before it.
 * Phones lay a line out in the direction of its first letter, so without the mark the whole line would run from the
 * left. Text inside an isolate (a name between U+2068 and U+2069) does not count, as it does not for the phone either.
 */
export function fromRight(text: string): string {
  if (!ARABIC_LETTER.test(text)) return text;
  let isolated = 0;
  for (const ch of text) {
    if (ch === '\u2066' || ch === '\u2067' || ch === '\u2068') isolated += 1;
    else if (ch === '\u2069') isolated = Math.max(0, isolated - 1);
    else if (isolated > 0) continue;
    else if (ch === '\u200F' || ARABIC_LETTER.test(ch)) return text;
    else if (ch === '\u200E' || LATIN_LETTER.test(ch)) return `\u200F${text}`;
  }
  return text;
}

/**
 * Fills a catalogue string's `{name}` placeholders; a number is written by `digits` where given. A word filled in that
 * ends in a full stop of its own ("45 Min.") also ends the sentence.
 */
export function interpolate(template: string, vars?: Record<string, string | number>, digits?: (n: number) => string): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}(\.(?!\.))?/g, (whole, key: string, stop = '') => {
    if (!(key in vars)) return whole;
    const value = vars[key];
    const text = typeof value === 'number' && digits ? digits(value) : String(value);
    return text.endsWith('.') ? text : text + stop;
  });
}

/**
 * A number inside a sentence as its reader writes it: Soranî's own digits, a German decimal comma. Not grouped, so a
 * year or a count reads as before; amounts that want grouping pass `formatNumber` themselves.
 */
export function plainDigits(locale: Locale): (n: number) => string {
  return (n) => numberText(n, locale, { useGrouping: false, maximumFractionDigits: 20 });
}

/**
 * How much of how much ("20 / 3,000"), in that order in a line written from the right too, as numbers are read. Soranî's
 * and Persian's own digits keep to it only with a mark on either side of the stroke.
 */
export function outOf(count: string, most: string): string {
  return `\u2066${count} \u200E/\u200E ${most}\u2069`;
}

export function formatNumber(value: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return numberText(value, locale, options);
}

/** A countdown as m:ss, a started second counted whole; under a minute it keeps that shape, so the figure never jumps. */
export function clockText(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** A download's size in megabytes ("4.2 MB"), at least 0.1, with the unit in the reader's language where Intl knows it. */
export function formatSize(bytes: number, locale: Locale): string {
  const mb = Math.max(0.1, Math.round(bytes / 100_000) / 10);
  try {
    return numberFormat(locale, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(mb);
  } catch {
    return `${formatNumber(mb, locale)} MB`;
  }
}

/**
 * A count of people or things as every count on a screen is written (300, then "3.4K", "5.6M"), in the reader's
 * language and as the website writes it. A screen reader is given the whole number (`formatNumber`) beside it.
 */
export function formatCompact(value: number, locale: Locale, cut?: CompactCut): string {
  return compactCount(value, locale, cut);
}

/** What is counted and how many: "Friends · 3". The zero of Soranî and Persian is a dot itself, so there the number stands in brackets. It never wraps away from its word. */
export function countedWord(word: string, count: string): string {
  return /[\u0660-\u0669\u06F0-\u06F9]/.test(count) ? `${word}\u00A0(${count})` : `${word}\u00A0·\u00A0${count}`;
}

/** Facts told on one line: "Short · 5 questions". The zero of Soranî and Persian is a dot itself, so there commas stand between them. */
export function sideBySide(facts: readonly (string | null | undefined | false)[], locale: Locale): string {
  return facts.filter(Boolean).join(factsGap(locale));
}

/** What stands between two such facts, where each is drawn in its own style. */
export const factsGap = (locale: Locale): string => (locale === 'ckb' || locale === 'fa' ? '، ' : ' · ');

/**
 * A day named in full in the reader's language ("Thursday, 12 November"), in the device's time zone or an
 * explicit one, for saying which day something lasts through without a clock time or countdown.
 */
export function formatDay(date: Date, locale: Locale, timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', ...(timeZone ? { timeZone } : {}) };
  return dateText(date, locale, options);
}

/**
 * When something is expected, in the reader's language and time zone (or an explicit one): the time alone today,
 * the weekday and time within the coming week, and the date as well beyond that, where a weekday alone would be
 * ambiguous.
 */
export function formatExpectedAt(iso: string, locale: Locale, now: Date = new Date(), timeZone?: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  const zone = timeZone ? { timeZone } : {};
  const dayOf = (d: Date): string => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...zone }).format(d);
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  const options: Intl.DateTimeFormatOptions =
    dayOf(at) === dayOf(now)
      ? time
      : at.getTime() - now.getTime() < 6 * 86_400_000
        ? { weekday: 'long', ...time }
        : { weekday: 'short', day: 'numeric', month: 'short', ...time };
  return dateText(at, locale, { ...options, ...zone });
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  done: boolean;
}

/** Break a millisecond remainder into d/h/m/s; clamps at zero (`done`). */
export function countdownParts(remainingMs: number): CountdownParts {
  const clamped = Math.max(0, remainingMs);
  const totalSeconds = Math.floor(clamped / 1000);
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
    done: clamped === 0,
  };
}

/**
 * A compact countdown to a deadline in the reader's words: the two largest relevant units ("2d 3h", "5h 12m"),
 * down to whole minutes, ending at "1m" rather than ticking seconds. Empty once the deadline has passed. Its spaces are
 * no-break ones, so a sentence never splits it over two lines.
 */
export function formatCountdown(
  remainingMs: number,
  t: (key: 'time.daysHours' | 'time.hoursMinutes' | 'time.minutes', vars: Record<string, number>) => string,
): string {
  const { days, hours, minutes, done } = countdownParts(remainingMs);
  if (done) return '';
  const text =
    days > 0 ? t('time.daysHours', { days, hours }) : hours > 0 ? t('time.hoursMinutes', { hours, minutes }) : t('time.minutes', { count: Math.max(1, minutes) });
  return text.replace(/ /g, '\u00a0');
}

/** Milliseconds from `now` (default: the real clock) until an ISO instant. */
export function remainingUntil(iso: string, now: number = Date.now()): number {
  const target = Date.parse(iso);
  return Number.isNaN(target) ? 0 : target - now;
}
