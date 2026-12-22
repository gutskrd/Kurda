/**
 * Numbers, dates and lists as each language writes them, for every screen of both apps. The platform's own `Intl` does
 * the writing, except for Kurdish: some browsers have no Kurdish data at all and would print English months and 0–9, and
 * phones that have it name the months differently from release to release. Kurdish dates are therefore put together here
 * from the app's own names, and Kurdish numbers borrow the marks of a language that writes them the same way.
 */
import { dateTag } from './date-tag.js';

type Kurdish = 'ku' | 'ckb';

function kurdishOf(locale: string | undefined): Kurdish | null {
  const lang = locale?.split('-')[0];
  return lang === 'ku' || lang === 'ckb' ? lang : null;
}

/** The months by name, January first. */
export const KURDISH_MONTHS: Readonly<Record<Kurdish, readonly string[]>> = {
  ku: ['Kanûna paşîn', 'Sibat', 'Adar', 'Nîsan', 'Gulan', 'Hezîran', 'Tîrmeh', 'Tebax', 'Îlon', 'Çiriya pêşîn', 'Çiriya paşîn', 'Kanûna pêşîn'],
  ckb: ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەممووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم'],
};

/** The days by name, Sunday first. */
export const KURDISH_DAYS: Readonly<Record<Kurdish, readonly string[]>> = {
  ku: ['Yekşem', 'Duşem', 'Sêşem', 'Çarşem', 'Pêncşem', 'În', 'Şemî'],
  ckb: ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە'],
};

/** How a date's parts stand together, and what stands between a weekday, a date and a time. */
const KURDISH_ORDER: Readonly<Record<Kurdish, { full: string; day: string; month: string; figures: string; between: string; and: string }>> = {
  ku: { full: '{day} {month} {year}', day: '{day} {month}', month: '{month} {year}', figures: '.', between: ', ', and: ' û ' },
  ckb: { full: '{day}ی {month}ی {year}', day: '{day}ی {month}', month: '{month}ی {year}', figures: '/', between: '، ', and: ' و ' },
};

/**
 * The tag a number is formatted with. Kurmancî writes 1.299, 3,4 and 4,99 € as German does, and its percent sign in front
 * as Turkish does; Soranî writes ١٬٢٩٩ with the Arabic digits, taking the currency's place from Arabic and everything
 * else from Persian, whose units stay in letters its readers know (MB).
 */
function numberTag(locale: string | undefined, style: Intl.NumberFormatOptions['style']): string | undefined {
  const kurdish = kurdishOf(locale);
  if (kurdish === 'ku') return style === 'percent' ? 'tr' : 'de';
  if (kurdish === 'ckb') return style === 'currency' ? 'ar-u-nu-arab' : 'fa-u-nu-arab';
  return locale;
}

const numberFormats = new Map<string, Intl.NumberFormat>();

/** A formatter for numbers in a language, kept, because making one costs far more than using it. Throws where `Intl` would. */
export function numberFormat(locale: string | undefined, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${locale ?? ''} ${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(numberTag(locale, options.style), options);
    numberFormats.set(key, format);
  }
  return format;
}

/** A number as the language writes it: 1299 is 1,299, 1.299, ١٬٢٩٩ or ۱٬۲۹۹. */
export function numberText(value: number, locale: string | undefined, options?: Intl.NumberFormatOptions): string {
  try {
    return numberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

/** A list in a sentence ("Dara, Rojda and Baran"), or with `unit` as bare items ("3 gems, 1 potion"). */
export function listText(items: readonly string[], locale: string, type: 'conjunction' | 'unit' = 'conjunction'): string {
  const kurdish = kurdishOf(locale);
  if (kurdish) {
    const { between, and } = KURDISH_ORDER[kurdish];
    if (type === 'unit' || items.length < 2) return items.join(between);
    return `${items.slice(0, -1).join(between)}${and}${items[items.length - 1]!}`;
  }
  try {
    return new Intl.ListFormat(locale, { type }).format(items);
  } catch {
    // An older phone engine has no lists.
    return items.join(', ');
  }
}

/**
 * A moment as the language writes it, with the parts `options` asks for, as in `Intl.DateTimeFormat`. A date that is not
 * one gives an empty text.
 */
export function dateText(at: Date | number | string, locale: string | undefined, options: Intl.DateTimeFormatOptions): string {
  const moment = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(moment.getTime())) return '';
  const kurdish = kurdishOf(locale);
  if (kurdish) return kurdishDate(moment, kurdish, options);
  try {
    return new Intl.DateTimeFormat(dateTag(locale), options).format(moment);
  } catch {
    // A language the platform has no dates for falls back to the device's own; a time zone it does not know still throws.
    return new Intl.DateTimeFormat(undefined, options).format(moment);
  }
}

type Figure = (n: number, wide?: boolean) => string;

function kurdishDate(at: Date, lang: Kurdish, given: Intl.DateTimeFormatOptions): string {
  const options = spelledOut(given);
  const clock = wallClock(at, given.timeZone);
  const figure: Figure = (n, wide = false) => numberText(n, lang, { useGrouping: false, minimumIntegerDigits: wide ? 2 : 1 });
  const weekday = KURDISH_DAYS[lang][clock.getUTCDay()]!;
  const written = [
    // A narrow day is the one letter a calendar heads its column with.
    options.weekday && (options.weekday === 'narrow' ? [...weekday][0]! : weekday),
    kurdishDay(options, clock, figure, lang),
    options.hour && kurdishTime(options, clock, figure, lang),
  ];
  return written.filter(Boolean).join(KURDISH_ORDER[lang].between);
}

/**
 * A date whose UTC fields read what the clock shows at that moment in `timeZone`, or without one where the device is.
 * Only another zone needs the platform's help, which is slow to ask in a long list.
 */
function wallClock(at: Date, timeZone: string | undefined): Date {
  if (timeZone === 'UTC') return at;
  if (!timeZone) return new Date(at.getTime() - at.getTimezoneOffset() * 60_000);
  const fields = { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' } as const;
  const parts = new Intl.DateTimeFormat('en-GB', { ...fields, timeZone }).formatToParts(at);
  const part = (type: keyof typeof fields): number => Number(parts.find((p) => p.type === type)!.value);
  // Some engines call midnight 24.
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day'), part('hour') % 24, part('minute'), part('second')));
}

/** The day, month and year asked for: in figures when the month is one, else with the month by name. */
function kurdishDay(options: Intl.DateTimeFormatOptions, clock: Date, figure: Figure, lang: Kurdish): string {
  const { full, day, month, figures } = KURDISH_ORDER[lang];
  const year = clock.getUTCFullYear();
  const pieces = {
    day: options.day && figure(clock.getUTCDate(), options.day === '2-digit'),
    year: options.year && figure(options.year === '2-digit' ? year % 100 : year, options.year === '2-digit'),
  };
  if (options.month === 'numeric' || options.month === '2-digit') {
    return [pieces.day, figure(clock.getUTCMonth() + 1, options.month === '2-digit'), pieces.year].filter(Boolean).join(figures);
  }
  const name = options.month && KURDISH_MONTHS[lang][clock.getUTCMonth()]!;
  if (!name) return [pieces.day, pieces.year].filter(Boolean).join(' ');
  const order = pieces.day && pieces.year ? full : pieces.day ? day : pieces.year ? month : '{month}';
  return order.replace(/\{(day|month|year)\}/g, (_, key: 'day' | 'month' | 'year') => (key === 'month' ? name : (pieces[key] ?? '')));
}

/** The time of day: Kurmancî on the 24-hour clock, "18:05"; Soranî on the 12-hour one with before or after noon, "٦:٠٥ د.ن". */
function kurdishTime(options: Intl.DateTimeFormatOptions, clock: Date, figure: Figure, lang: Kurdish): string {
  const hour = clock.getUTCHours();
  const rest = [options.minute && figure(clock.getUTCMinutes(), true), options.second && figure(clock.getUTCSeconds(), true)].filter(Boolean);
  if (lang === 'ku') return [figure(hour, true), ...rest].join(':');
  return `${[figure(hour % 12 || 12, options.hour === '2-digit'), ...rest].join(':')} ${hour < 12 ? 'پ.ن' : 'د.ن'}`;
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
