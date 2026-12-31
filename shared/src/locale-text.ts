/**
 * Dates and lists as each language writes them, for every screen of both apps. The platform's own `Intl` writes the
 * dates, except in Kurdish and Persian: some browsers have no Kurdish data at all and would print English months, phones
 * that have it name the months differently from release to release, and an iPhone may count Persian ones in another
 * calendar. Those are put together here from the app's own names. No phone's engine has lists.
 */
import { dateTag } from './date-tag.js';
import { inFigures, numberText } from './number-text.js';

/** The languages whose dates are written here. */
type Own = 'ku' | 'ckb' | 'fa';

function ownOf(locale: string | undefined): Own | null {
  const lang = locale?.split('-')[0];
  return lang === 'ku' || lang === 'ckb' || lang === 'fa' ? lang : null;
}

/** The months by name, January first. */
export const MONTH_NAMES: Readonly<Record<Own, readonly string[]>> = {
  ku: ['Kanûna paşîn', 'Sibat', 'Adar', 'Nîsan', 'Gulan', 'Hezîran', 'Tîrmeh', 'Tebax', 'Îlon', 'Cotmeh', 'Mijdar', 'Kanûna pêşîn'],
  ckb: ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم'],
  fa: ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'],
};

/** The days by name, Sunday first. */
export const DAY_NAMES: Readonly<Record<Own, readonly string[]>> = {
  ku: ['Yekşem', 'Duşem', 'Sêşem', 'Çarşem', 'Pêncşem', 'În', 'Şemî'],
  ckb: ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە'],
  fa: ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'],
};

/** How a date's parts stand together: with the month by name, in `figures`, and what follows a weekday and leads a time. */
const ORDER: Readonly<Record<Own, { full: string; day: string; month: string; figures: string; weekday: string; time: string }>> = {
  ku: { full: '{day} {month} {year}', day: '{day} {month}', month: '{month} {year}', figures: '{day}.{month}.{year}', weekday: ', ', time: ', ' },
  ckb: { full: '{day}ی {month}ی {year}', day: '{day}ی {month}', month: '{month}ی {year}', figures: '{day}/{month}/{year}', weekday: '، ', time: '، ' },
  fa: { full: '{day} {month} {year}', day: '{day} {month}', month: '{month} {year}', figures: '{year}/{month}/{day}', weekday: ' ', time: '، ' },
};

/** What stands between a list's items, and before its last. */
const LISTS: Readonly<Record<string, readonly [between: string, and: string]>> = {
  en: [', ', ' and '],
  ku: [', ', ' û '],
  ckb: ['، ', ' و '],
  nl: [', ', ' en '],
  de: [', ', ' und '],
  es: [', ', ' y '],
  fr: [', ', ' et '],
  sv: [', ', ' och '],
  tr: [', ', ' ve '],
  ar: ['، ', ' و'],
  fa: ['، ', ' و '],
};

/** A list in a sentence ("Dara, Rojda and Baran"), or with `unit` as bare items ("3 gems, 1 potion"). */
export function listText(items: readonly string[], locale: string, type: 'conjunction' | 'unit' = 'conjunction'): string {
  const lang = locale.split('-')[0]!;
  const [between, and] = LISTS[lang] ?? LISTS.en!;
  if (type === 'unit' || items.length < 2) return items.join(between);
  const last = items[items.length - 1]!;
  // Spanish says "e" before the sound of an i, so the two do not run together.
  const word = lang === 'es' && /^(?:[ií]|h[ií](?![ae]))/i.test(last) ? ' e ' : and;
  return `${items.slice(0, -1).join(between)}${word}${last}`;
}

/**
 * A moment as the language writes it, with the parts `options` asks for, as in `Intl.DateTimeFormat`. A date that is not
 * one gives an empty text.
 */
export function dateText(at: Date | number | string, locale: string | undefined, options: Intl.DateTimeFormatOptions): string {
  const moment = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(moment.getTime())) return '';
  const own = ownOf(locale);
  if (own) return ownDate(moment, own, options);
  try {
    return inFigures(platformDates(dateTag(locale), options).format(moment), locale);
  } catch {
    // A language the platform has no dates for falls back to the device's own; a time zone it does not know still throws.
    return platformDates(undefined, options).format(moment);
  }
}

const writers = new Map<string, Intl.DateTimeFormat>();

/**
 * The platform's writer for dates, kept: a phone is slow to make one, and a chat asks for the same with every message.
 * One without a time zone keeps the device's from when it was made, so a phone that has travelled gets a new one.
 */
function platformDates(tag: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${tag ?? ''} ${options.timeZone ?? new Date().getTimezoneOffset()} ${JSON.stringify(options)}`;
  let writer = writers.get(key);
  if (!writer) writers.set(key, (writer = new Intl.DateTimeFormat(tag, options)));
  return writer;
}

type Figure = (n: number, wide?: boolean) => string;

function ownDate(at: Date, lang: Own, given: Intl.DateTimeFormatOptions): string {
  const options = spelledOut(given);
  const clock = wallClock(at, given.timeZone);
  const figure: Figure = (n, wide = false) => numberText(n, lang, { useGrouping: false, minimumIntegerDigits: wide ? 2 : 1 });
  const { weekday: afterWeekday, time: beforeTime } = ORDER[lang];
  const name = DAY_NAMES[lang][clock.getUTCDay()]!;
  // A narrow day is the one letter a calendar heads its column with.
  const weekday = options.weekday ? (options.weekday === 'narrow' ? [...name][0]! : name) : '';
  const day = ownDay(options, clock, figure, lang);
  const time = options.hour ? ownTime(options, clock, figure, lang) : '';
  const date = [weekday, day].filter(Boolean).join(afterWeekday);
  return [date, time].filter(Boolean).join(day ? beforeTime : afterWeekday);
}

/**
 * A date whose UTC fields read what the clock shows at that moment in `timeZone`, or without one where the device is.
 * Only another zone needs the platform's help, which is slow to ask in a long list.
 */
function wallClock(at: Date, timeZone: string | undefined): Date {
  if (timeZone === 'UTC') return at;
  if (!timeZone) return new Date(at.getTime() - at.getTimezoneOffset() * 60_000);
  const fields = { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' } as const;
  const parts = platformDates('en-GB', { ...fields, timeZone }).formatToParts(at);
  const part = (type: keyof typeof fields): number => Number(parts.find((p) => p.type === type)!.value);
  // Some engines call midnight 24.
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day'), part('hour') % 24, part('minute'), part('second')));
}

/** The day, month and year asked for: in figures when the month is one, else with the month by name. */
function ownDay(options: Intl.DateTimeFormatOptions, clock: Date, figure: Figure, lang: Own): string {
  const { full, day, month, figures } = ORDER[lang];
  const year = clock.getUTCFullYear();
  const inFull = options.month === 'numeric' || options.month === '2-digit';
  const pieces = {
    day: options.day && figure(clock.getUTCDate(), options.day === '2-digit'),
    month: options.month && (inFull ? figure(clock.getUTCMonth() + 1, options.month === '2-digit') : MONTH_NAMES[lang][clock.getUTCMonth()]!),
    year: options.year && figure(options.year === '2-digit' ? year % 100 : year, options.year === '2-digit'),
  };
  // Persian joins a month to its year aloud, and writes that sound on a name that ends in a silent h.
  if (lang === 'fa' && pieces.year) pieces.month = pieces.month?.replace(/ه$/, 'هٔ');
  const asked = (['day', 'month', 'year'] as const).filter((part) => pieces[part]);
  const order = inFull ? figures : asked.length === 3 ? full : pieces.month && pieces.day ? day : pieces.month && pieces.year ? month : '{day} {month} {year}';
  const written = order.replace(/\{(day|month|year)\}/g, (_, part: 'day' | 'month' | 'year') => pieces[part] || '');
  // The marks round a part that was not asked for go with it.
  return written.replace(/^[ ./]+|[ ./]+$/g, '').replace(/([ ./])\1+/g, '$1');
}

/** The time of day: Kurmancî and Persian on the 24-hour clock, "08:05" and "۸:۰۵"; Soranî on the 12-hour one, "٦:٠٥ د.ن". */
function ownTime(options: Intl.DateTimeFormatOptions, clock: Date, figure: Figure, lang: Own): string {
  const hour = clock.getUTCHours();
  const wide = lang === 'ku' || options.hour === '2-digit';
  const rest = [options.minute && figure(clock.getUTCMinutes(), true), options.second && figure(clock.getUTCSeconds(), true)].filter(Boolean);
  const time = [figure(lang === 'ckb' ? hour % 12 || 12 : hour, wide), ...rest].join(':');
  return lang === 'ckb' ? `${time} ${hour < 12 ? 'پ.ن' : 'د.ن'}` : time;
}

/** The parts a `dateStyle` or `timeStyle` stands for. */
function spelledOut({ dateStyle, timeStyle, ...options }: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions {
  if (!dateStyle && !timeStyle) return options;
  const month = dateStyle === 'short' ? 'numeric' : 'long';
  return {
    ...(dateStyle === 'full' ? { weekday: 'long' } : {}),
    ...(dateStyle ? { day: 'numeric', month, year: 'numeric' } : {}),
    ...(timeStyle ? { hour: 'numeric', minute: '2-digit' } : {}),
    ...(timeStyle && timeStyle !== 'short' ? { second: '2-digit' } : {}),
  };
}
