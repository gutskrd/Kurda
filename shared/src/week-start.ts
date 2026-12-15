/** Where a week starts and the calendar arithmetic around it, apart from the week's day names so a page that only needs the start stays small. */
import { DAY_MS } from './time.js';

/** The day a week starts on in the reader's language: Saturday where wall calendars start there (Kurdish, Arabic, Persian), Monday elsewhere. */
export function weekStartsOn(language: string): number {
  const lang = language.toLowerCase().split(/[-_]/)[0];
  return lang === 'ku' || lang === 'ckb' || lang === 'kmr' || lang === 'ar' || lang === 'fa' ? 6 : 1;
}

/** A 'YYYY-MM-DD' date as its UTC midnight, in milliseconds. */
export function toDay(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
}

/** A UTC millisecond time as its 'YYYY-MM-DD' date. */
export function fromDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The first day of the week `today` ('YYYY-MM-DD') falls in, for a week starting on `startsOn` (0 Sunday to 6 Saturday). */
export function firstDayOfWeek(today: string, startsOn: number): string {
  const now = toDay(today);
  return fromDay(now - ((new Date(now).getUTCDay() - startsOn + 7) % 7) * DAY_MS);
}

/** The calendar date `days` after `date` (negative for before). */
export function addDays(date: string, days: number): string {
  return fromDay(toDay(date) + days * DAY_MS);
}
