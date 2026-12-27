import type { CompareLocale } from '../alphabet/letters.js';
import type { AppLocale } from '../locales.js';
import { kurdishNumber } from './number.js';

/**
 * Words to know (colours, numbers, the days and the months), taught like the alphabet: tiles to tap and hear in both
 * dialects, and a round to check yourself with. Soranî comes in its own script with Latin letters under it, for Kurds who
 * read only one script; a Kurdish reader's meaning is the word in the other dialect (`meaningLocale`). Each set carries
 * what makes it a set: a colour's swatch and phrase, a number's value, a day's place in the week (counted from Saturday,
 * with the number in its name), and each month's season on both calendars. All of it awaits a native speaker's check.
 */

export type Dialect = 'kmr' | 'ckb';
export type WordSetId = 'colours' | 'numbers' | 'days' | 'months';
export const WORD_SET_IDS: readonly WordSetId[] = ['colours', 'numbers', 'days', 'months'];

export function isWordSetId(value: unknown): value is WordSetId {
  return typeof value === 'string' && (WORD_SET_IDS as readonly string[]).includes(value);
}

/** A word or phrase in every app language besides Kurdish. */
export type Gloss = Record<CompareLocale, string>;

/** One word in both dialects: Soranî in its own script, and in Latin letters. */
export interface Word {
  kmr: string;
  ckb: string;
  ckbLatin: string;
}

interface Base<S extends WordSetId> extends Word {
  set: S;
  /** unique within its set; part of its sound's key */
  id: string;
}

export interface Colour extends Base<'colours'> {
  hex: string;
  meaning: Gloss;
  /** the colour after a word, as Kurdish puts it: gula sor, a red rose */
  example: Word & { meaning: Gloss };
}

export interface NumberWord extends Base<'numbers'> {
  value: number;
}

export interface Day extends Base<'days'> {
  /** where it falls in the Kurdish week: Saturday 0 … Friday 6 */
  order: number;
  /** the number inside its name — Yekşem 1 … Pêncşem 5 — or null for Şemî and În */
  count: number | null;
  meaning: Gloss;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** A day of the year, on the calendar on the wall. */
export interface DayOfYear {
  month: number;
  day: number;
}

export interface CalendarMonth extends Base<'months'> {
  calendar: 'gregorian';
  /** 1 for January */
  number: number;
  season: Season;
  meaning: Gloss;
  /** the other name Kurmancî has for it, where it has one */
  also?: string;
}

export interface KurdishMonth extends Base<'months'> {
  calendar: 'kurdish';
  /** 1 for Xakelêwe, the month that starts at Newroz */
  number: number;
  season: Season;
  /** its first and last days, about: the solar year shifts by a day now and then */
  from: DayOfYear;
  to: DayOfYear;
}

export type Month = CalendarMonth | KurdishMonth;
export type SetWord = Colour | NumberWord | Day | Month;

export const COLOURS: readonly Colour[] = [
  {
    set: 'colours', id: 'red', kmr: 'sor', ckb: 'سوور', ckbLatin: 'sûr', hex: '#D93A3A',
    meaning: { en: 'red', de: 'rot', nl: 'rood', sv: 'röd', fr: 'rouge', es: 'rojo', tr: 'kırmızı', ar: 'أحمر', fa: 'قرمز' },
    example: {
      kmr: 'gula sor', ckb: 'گوڵی سوور', ckbLatin: 'gułî sûr',
      meaning: { en: 'a red rose', de: 'eine rote Rose', nl: 'een rode roos', sv: 'en röd ros', fr: 'une rose rouge', es: 'una rosa roja', tr: 'kırmızı bir gül', ar: 'وردة حمراء', fa: 'یک گل رز قرمز' },
    },
  },
  {
    set: 'colours', id: 'blue', kmr: 'şîn', ckb: 'شین', ckbLatin: 'şîn', hex: '#2F6FD6',
    meaning: { en: 'blue', de: 'blau', nl: 'blauw', sv: 'blå', fr: 'bleu', es: 'azul', tr: 'mavi', ar: 'أزرق', fa: 'آبی' },
    example: {
      kmr: 'asmanê şîn', ckb: 'ئاسمانی شین', ckbLatin: 'asmanî şîn',
      meaning: { en: 'the blue sky', de: 'der blaue Himmel', nl: 'de blauwe lucht', sv: 'den blå himlen', fr: 'le ciel bleu', es: 'el cielo azul', tr: 'mavi gökyüzü', ar: 'السماء الزرقاء', fa: 'آسمان آبی' },
    },
  },
  {
    set: 'colours', id: 'green', kmr: 'kesk', ckb: 'سەوز', ckbLatin: 'sewz', hex: '#2E9E5B',
    meaning: { en: 'green', de: 'grün', nl: 'groen', sv: 'grön', fr: 'vert', es: 'verde', tr: 'yeşil', ar: 'أخضر', fa: 'سبز' },
    example: {
      kmr: 'dara kesk', ckb: 'داری سەوز', ckbLatin: 'darî sewz',
      meaning: { en: 'a green tree', de: 'ein grüner Baum', nl: 'een groene boom', sv: 'ett grönt träd', fr: 'un arbre vert', es: 'un árbol verde', tr: 'yeşil bir ağaç', ar: 'شجرة خضراء', fa: 'یک درخت سبز' },
    },
  },
  {
    set: 'colours', id: 'yellow', kmr: 'zer', ckb: 'زەرد', ckbLatin: 'zerd', hex: '#F2C230',
    meaning: { en: 'yellow', de: 'gelb', nl: 'geel', sv: 'gul', fr: 'jaune', es: 'amarillo', tr: 'sarı', ar: 'أصفر', fa: 'زرد' },
    example: {
      kmr: 'sêva zer', ckb: 'سێوی زەرد', ckbLatin: 'sêwî zerd',
      meaning: { en: 'a yellow apple', de: 'ein gelber Apfel', nl: 'een gele appel', sv: 'ett gult äpple', fr: 'une pomme jaune', es: 'una manzana amarilla', tr: 'sarı bir elma', ar: 'تفاحة صفراء', fa: 'یک سیب زرد' },
    },
  },
  {
    set: 'colours', id: 'black', kmr: 'reş', ckb: 'ڕەش', ckbLatin: 'řeş', hex: '#1E1E1E',
    meaning: { en: 'black', de: 'schwarz', nl: 'zwart', sv: 'svart', fr: 'noir', es: 'negro', tr: 'siyah', ar: 'أسود', fa: 'سیاه' },
    example: {
      kmr: 'pisîka reş', ckb: 'پشیلەی ڕەش', ckbLatin: 'pişîley řeş',
      meaning: { en: 'a black cat', de: 'eine schwarze Katze', nl: 'een zwarte kat', sv: 'en svart katt', fr: 'un chat noir', es: 'un gato negro', tr: 'siyah bir kedi', ar: 'قطة سوداء', fa: 'یک گربهٔ سیاه' },
    },
  },
  {
    set: 'colours', id: 'white', kmr: 'spî', ckb: 'سپی', ckbLatin: 'spî', hex: '#FFFFFF',
    meaning: { en: 'white', de: 'weiß', nl: 'wit', sv: 'vit', fr: 'blanc', es: 'blanco', tr: 'beyaz', ar: 'أبيض', fa: 'سفید' },
    example: {
      kmr: 'berfa spî', ckb: 'بەفری سپی', ckbLatin: 'befrî spî',
      meaning: { en: 'white snow', de: 'weißer Schnee', nl: 'witte sneeuw', sv: 'vit snö', fr: 'la neige blanche', es: 'nieve blanca', tr: 'beyaz kar', ar: 'ثلج أبيض', fa: 'برف سفید' },
    },
  },
  {
    set: 'colours', id: 'brown', kmr: 'qehweyî', ckb: 'قاوەیی', ckbLatin: 'qaweyî', hex: '#8A5A36',
    meaning: { en: 'brown', de: 'braun', nl: 'bruin', sv: 'brun', fr: 'marron', es: 'marrón', tr: 'kahverengi', ar: 'بني', fa: 'قهوه‌ای' },
    example: {
      kmr: 'çavên qehweyî', ckb: 'چاوی قاوەیی', ckbLatin: 'çawî qaweyî',
      meaning: { en: 'brown eyes', de: 'braune Augen', nl: 'bruine ogen', sv: 'bruna ögon', fr: 'des yeux marron', es: 'ojos marrones', tr: 'kahverengi gözler', ar: 'عيون بنية', fa: 'چشم‌های قهوه‌ای' },
    },
  },
  {
    set: 'colours', id: 'orange', kmr: 'porteqalî', ckb: 'پرتەقاڵی', ckbLatin: 'pirteqałî', hex: '#F08A24',
    meaning: { en: 'orange', de: 'orange', nl: 'oranje', sv: 'orange', fr: 'orange', es: 'naranja', tr: 'turuncu', ar: 'برتقالي', fa: 'نارنجی' },
    example: {
      kmr: 'kirasê porteqalî', ckb: 'کراسی پرتەقاڵی', ckbLatin: 'kirasî pirteqałî',
      meaning: { en: 'an orange shirt', de: 'ein orangefarbenes Hemd', nl: 'een oranje overhemd', sv: 'en orange skjorta', fr: 'une chemise orange', es: 'una camisa naranja', tr: 'turuncu bir gömlek', ar: 'قميص برتقالي', fa: 'یک پیراهن نارنجی' },
    },
  },
  {
    set: 'colours', id: 'purple', kmr: 'mor', ckb: 'مۆر', ckbLatin: 'mor', hex: '#7B4BC4',
    meaning: { en: 'purple', de: 'lila', nl: 'paars', sv: 'lila', fr: 'violet', es: 'morado', tr: 'mor', ar: 'بنفسجي', fa: 'بنفش' },
    example: {
      kmr: 'kulîlka mor', ckb: 'گوڵی مۆر', ckbLatin: 'gułî mor',
      meaning: { en: 'a purple flower', de: 'eine lila Blume', nl: 'een paarse bloem', sv: 'en lila blomma', fr: 'une fleur violette', es: 'una flor morada', tr: 'mor bir çiçek', ar: 'زهرة بنفسجية', fa: 'یک گل بنفش' },
    },
  },
  {
    set: 'colours', id: 'pink', kmr: 'pembe', ckb: 'پەمەیی', ckbLatin: 'pemeyî', hex: '#F28DB2',
    meaning: { en: 'pink', de: 'rosa', nl: 'roze', sv: 'rosa', fr: 'rose', es: 'rosa', tr: 'pembe', ar: 'وردي', fa: 'صورتی' },
    example: {
      kmr: 'pirtûka pembe', ckb: 'پەرتووکی پەمەیی', ckbLatin: 'pertûkî pemeyî',
      meaning: { en: 'a pink book', de: 'ein rosa Buch', nl: 'een roze boek', sv: 'en rosa bok', fr: 'un livre rose', es: 'un libro rosa', tr: 'pembe bir kitap', ar: 'كتاب وردي', fa: 'یک کتاب صورتی' },
    },
  },
  {
    set: 'colours', id: 'grey', kmr: 'gewr', ckb: 'خۆڵەمێشی', ckbLatin: 'xołemêşî', hex: '#8C8C8C',
    meaning: { en: 'grey', de: 'grau', nl: 'grijs', sv: 'grå', fr: 'gris', es: 'gris', tr: 'gri', ar: 'رمادي', fa: 'خاکستری' },
    example: {
      kmr: 'ewrê gewr', ckb: 'هەوری خۆڵەمێشی', ckbLatin: 'hewrî xołemêşî',
      meaning: { en: 'a grey cloud', de: 'eine graue Wolke', nl: 'een grijze wolk', sv: 'ett grått moln', fr: 'un nuage gris', es: 'una nube gris', tr: 'gri bir bulut', ar: 'غيمة رمادية', fa: 'یک ابر خاکستری' },
    },
  },
];

/** Zero to ten, the teens, the tens, a hundred and a thousand: enough to say any number up to 9999. */
const NUMBER_VALUES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 30, 40, 50, 60, 70, 80, 90, 100, 1000];

export const NUMBERS: readonly NumberWord[] = NUMBER_VALUES.map(
  (value): NumberWord => ({
    set: 'numbers',
    id: String(value),
    value,
    kmr: kurdishNumber(value, 'kmr'),
    ckb: kurdishNumber(value, 'ckb'),
    ckbLatin: kurdishNumber(value, 'ckb', { latin: true }),
  }),
);

/** The week as Kurdish counts it, from Saturday. */
export const DAYS: readonly Day[] = [
  {
    set: 'days', id: 'sat', order: 0, count: null, kmr: 'Şemî', ckb: 'شەممە', ckbLatin: 'şemme',
    meaning: { en: 'Saturday', de: 'Samstag', nl: 'zaterdag', sv: 'lördag', fr: 'samedi', es: 'sábado', tr: 'Cumartesi', ar: 'السبت', fa: 'شنبه' },
  },
  {
    set: 'days', id: 'sun', order: 1, count: 1, kmr: 'Yekşem', ckb: 'یەکشەممە', ckbLatin: 'yekşemme',
    meaning: { en: 'Sunday', de: 'Sonntag', nl: 'zondag', sv: 'söndag', fr: 'dimanche', es: 'domingo', tr: 'Pazar', ar: 'الأحد', fa: 'یکشنبه' },
  },
  {
    set: 'days', id: 'mon', order: 2, count: 2, kmr: 'Duşem', ckb: 'دووشەممە', ckbLatin: 'dûşemme',
    meaning: { en: 'Monday', de: 'Montag', nl: 'maandag', sv: 'måndag', fr: 'lundi', es: 'lunes', tr: 'Pazartesi', ar: 'الاثنين', fa: 'دوشنبه' },
  },
  {
    set: 'days', id: 'tue', order: 3, count: 3, kmr: 'Sêşem', ckb: 'سێشەممە', ckbLatin: 'sêşemme',
    meaning: { en: 'Tuesday', de: 'Dienstag', nl: 'dinsdag', sv: 'tisdag', fr: 'mardi', es: 'martes', tr: 'Salı', ar: 'الثلاثاء', fa: 'سه‌شنبه' },
  },
  {
    set: 'days', id: 'wed', order: 4, count: 4, kmr: 'Çarşem', ckb: 'چوارشەممە', ckbLatin: 'çwarşemme',
    meaning: { en: 'Wednesday', de: 'Mittwoch', nl: 'woensdag', sv: 'onsdag', fr: 'mercredi', es: 'miércoles', tr: 'Çarşamba', ar: 'الأربعاء', fa: 'چهارشنبه' },
  },
  {
    set: 'days', id: 'thu', order: 5, count: 5, kmr: 'Pêncşem', ckb: 'پێنجشەممە', ckbLatin: 'pêncşemme',
    meaning: { en: 'Thursday', de: 'Donnerstag', nl: 'donderdag', sv: 'torsdag', fr: 'jeudi', es: 'jueves', tr: 'Perşembe', ar: 'الخميس', fa: 'پنجشنبه' },
  },
  {
    set: 'days', id: 'fri', order: 6, count: null, kmr: 'În', ckb: 'هەینی', ckbLatin: 'heynî',
    meaning: { en: 'Friday', de: 'Freitag', nl: 'vrijdag', sv: 'fredag', fr: 'vendredi', es: 'viernes', tr: 'Cuma', ar: 'الجمعة', fa: 'جمعه' },
  },
];

/** Yesterday, today and tomorrow: what a day is called from where you stand. */
export const RELATIVE_DAYS: Readonly<Record<'yesterday' | 'today' | 'tomorrow', Word & { meaning: Gloss }>> = {
  yesterday: {
    kmr: 'duh', ckb: 'دوێنێ', ckbLatin: 'dwênê',
    meaning: { en: 'yesterday', de: 'gestern', nl: 'gisteren', sv: 'i går', fr: 'hier', es: 'ayer', tr: 'dün', ar: 'أمس', fa: 'دیروز' },
  },
  today: {
    kmr: 'îro', ckb: 'ئەمڕۆ', ckbLatin: 'emřo',
    meaning: { en: 'today', de: 'heute', nl: 'vandaag', sv: 'i dag', fr: 'aujourd’hui', es: 'hoy', tr: 'bugün', ar: 'اليوم', fa: 'امروز' },
  },
  tomorrow: {
    kmr: 'sibe', ckb: 'سبەی', ckbLatin: 'sibey',
    meaning: { en: 'tomorrow', de: 'morgen', nl: 'morgen', sv: 'i morgon', fr: 'demain', es: 'mañana', tr: 'yarın', ar: 'غدًا', fa: 'فردا' },
  },
};

/** The four seasons, each with the colour its months are tinted with. */
export const SEASONS: Readonly<Record<Season, Word & { meaning: Gloss; tint: string }>> = {
  spring: {
    kmr: 'bihar', ckb: 'بەهار', ckbLatin: 'behar', tint: '#5FB86A',
    meaning: { en: 'spring', de: 'Frühling', nl: 'lente', sv: 'vår', fr: 'printemps', es: 'primavera', tr: 'ilkbahar', ar: 'الربيع', fa: 'بهار' },
  },
  summer: {
    kmr: 'havîn', ckb: 'هاوین', ckbLatin: 'hawîn', tint: '#EBB52B',
    meaning: { en: 'summer', de: 'Sommer', nl: 'zomer', sv: 'sommar', fr: 'été', es: 'verano', tr: 'yaz', ar: 'الصيف', fa: 'تابستان' },
  },
  autumn: {
    kmr: 'payîz', ckb: 'پاییز', ckbLatin: 'payîz', tint: '#D9773A',
    meaning: { en: 'autumn', de: 'Herbst', nl: 'herfst', sv: 'höst', fr: 'automne', es: 'otoño', tr: 'sonbahar', ar: 'الخريف', fa: 'پاییز' },
  },
  winter: {
    kmr: 'zivistan', ckb: 'زستان', ckbLatin: 'zistan', tint: '#5B8FD4',
    meaning: { en: 'winter', de: 'Winter', nl: 'winter', sv: 'vinter', fr: 'hiver', es: 'invierno', tr: 'kış', ar: 'الشتاء', fa: 'زمستان' },
  },
};
export const SEASON_ORDER: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** Newroz, the Kurdish new year, on 21 March: the first day of Xakelêwe. */
export const NEWROZ: DayOfYear = { month: 3, day: 21 };

const seasonOf = (month: number): Season => SEASON_ORDER[Math.floor(((month + 9) % 12) / 3)]!;

/** The months on the wall calendar by their Kurdish names: Soranî's as Başûr and Rojava say them, and Kurmancî's older second names. */
export const CALENDAR_MONTHS: readonly CalendarMonth[] = (
  [
    ['jan', 'Kanûna Paşîn', 'کانوونی دووەم', 'kanûnî duwem', 'Rêbendan', { en: 'January', de: 'Januar', nl: 'januari', sv: 'januari', fr: 'janvier', es: 'enero', tr: 'Ocak', ar: 'كانون الثاني/يناير', fa: 'ژانویه' }],
    ['feb', 'Sibat', 'شوبات', 'şubat', 'Reşemî', { en: 'February', de: 'Februar', nl: 'februari', sv: 'februari', fr: 'février', es: 'febrero', tr: 'Şubat', ar: 'شباط/فبراير', fa: 'فوریه' }],
    ['mar', 'Adar', 'ئازار', 'azar', undefined, { en: 'March', de: 'März', nl: 'maart', sv: 'mars', fr: 'mars', es: 'marzo', tr: 'Mart', ar: 'آذار/مارس', fa: 'مارس' }],
    ['apr', 'Nîsan', 'نیسان', 'nîsan', undefined, { en: 'April', de: 'April', nl: 'april', sv: 'april', fr: 'avril', es: 'abril', tr: 'Nisan', ar: 'نيسان/أبريل', fa: 'آوریل' }],
    ['may', 'Gulan', 'ئایار', 'ayar', undefined, { en: 'May', de: 'Mai', nl: 'mei', sv: 'maj', fr: 'mai', es: 'mayo', tr: 'Mayıs', ar: 'أيار/مايو', fa: 'مه' }],
    ['jun', 'Hezîran', 'حوزەیران', 'ḧuzeyran', 'Pûşper', { en: 'June', de: 'Juni', nl: 'juni', sv: 'juni', fr: 'juin', es: 'junio', tr: 'Haziran', ar: 'حزيران/يونيو', fa: 'ژوئن' }],
    ['jul', 'Tîrmeh', 'تەممووز', 'temmûz', undefined, { en: 'July', de: 'Juli', nl: 'juli', sv: 'juli', fr: 'juillet', es: 'julio', tr: 'Temmuz', ar: 'تموز/يوليو', fa: 'ژوئیه' }],
    ['aug', 'Tebax', 'ئاب', 'ab', 'Gelawêj', { en: 'August', de: 'August', nl: 'augustus', sv: 'augusti', fr: 'août', es: 'agosto', tr: 'Ağustos', ar: 'آب/أغسطس', fa: 'اوت' }],
    ['sep', 'Îlon', 'ئەیلوول', 'eylûl', 'Rezber', { en: 'September', de: 'September', nl: 'september', sv: 'september', fr: 'septembre', es: 'septiembre', tr: 'Eylül', ar: 'أيلول/سبتمبر', fa: 'سپتامبر' }],
    ['oct', 'Cotmeh', 'تشرینی یەکەم', 'tişrînî yekem', 'Kewçêr', { en: 'October', de: 'Oktober', nl: 'oktober', sv: 'oktober', fr: 'octobre', es: 'octubre', tr: 'Ekim', ar: 'تشرين الأول/أكتوبر', fa: 'اکتبر' }],
    ['nov', 'Mijdar', 'تشرینی دووەم', 'tişrînî duwem', 'Sermawez', { en: 'November', de: 'November', nl: 'november', sv: 'november', fr: 'novembre', es: 'noviembre', tr: 'Kasım', ar: 'تشرين الثاني/نوفمبر', fa: 'نوامبر' }],
    ['dec', 'Kanûna Pêşîn', 'کانوونی یەکەم', 'kanûnî yekem', 'Berfanbar', { en: 'December', de: 'Dezember', nl: 'december', sv: 'december', fr: 'décembre', es: 'diciembre', tr: 'Aralık', ar: 'كانون الأول/ديسمبر', fa: 'دسامبر' }],
  ] as const
).map(([id, kmr, ckb, ckbLatin, also, meaning], i): CalendarMonth => ({
  set: 'months',
  calendar: 'gregorian',
  id,
  number: i + 1,
  season: seasonOf(i + 1),
  kmr,
  ckb,
  ckbLatin,
  meaning,
  ...(also ? { also } : {}),
}));

/**
 * The Kurdish solar months: the year starts at Newroz with spring, three months a season. The first six have 31 days, the
 * next five 30, and the last 29 (30 in a leap year).
 */
export const KURDISH_MONTHS: readonly KurdishMonth[] = (
  [
    ['xakelewe', 'Xakelêwe', 'خاکەلێوە', 'xakelêwe', [3, 21], [4, 20]],
    ['gulan', 'Gulan', 'گوڵان', 'gułan', [4, 21], [5, 21]],
    ['cozerdan', 'Cozerdan', 'جۆزەردان', 'cozerdan', [5, 22], [6, 21]],
    ['pusper', 'Pûşper', 'پووشپەڕ', 'pûşpeř', [6, 22], [7, 22]],
    ['gelawej', 'Gelawêj', 'گەلاوێژ', 'gelawêj', [7, 23], [8, 22]],
    ['xermanan', 'Xermanan', 'خەرمانان', 'xermanan', [8, 23], [9, 22]],
    ['rezber', 'Rezber', 'ڕەزبەر', 'řezber', [9, 23], [10, 22]],
    ['gelarezan', 'Gelarêzan', 'گەڵاڕێزان', 'gełařêzan', [10, 23], [11, 21]],
    ['sermawez', 'Sermawez', 'سەرماوەز', 'sermawez', [11, 22], [12, 21]],
    ['berfanbar', 'Berfanbar', 'بەفرانبار', 'befranbar', [12, 22], [1, 20]],
    ['rebendan', 'Rêbendan', 'ڕێبەندان', 'řêbendan', [1, 21], [2, 19]],
    ['resemi', 'Reşemî', 'ڕەشەمە', 'řeşeme', [2, 20], [3, 20]],
  ] as const
).map(([id, kmr, ckb, ckbLatin, from, to], i): KurdishMonth => ({
  set: 'months',
  calendar: 'kurdish',
  id,
  number: i + 1,
  season: SEASON_ORDER[Math.floor(i / 3)]!,
  kmr,
  ckb,
  ckbLatin,
  from: { month: from[0], day: from[1] },
  to: { month: to[0], day: to[1] },
}));

const MONTHS: readonly Month[] = [...CALENDAR_MONTHS, ...KURDISH_MONTHS];

/** A set's words, in the order its page shows them. */
export function wordSet(set: WordSetId): readonly SetWord[] {
  switch (set) {
    case 'colours':
      return COLOURS;
    case 'numbers':
      return NUMBERS;
    case 'days':
      return DAYS;
    case 'months':
      return MONTHS;
  }
}

export function findWord(set: WordSetId, id: string): SetWord | undefined {
  return wordSet(set).find((w) => w.id === id);
}

/** A group of a set's words, by what it holds. A set with one group shows it without a heading. */
export type WordGroupId = 'colours' | 'units' | 'teens' | 'tens' | 'big' | 'week' | 'gregorian' | 'kurdish';

export interface WordGroup {
  id: WordGroupId;
  words: readonly SetWord[];
}

/** How a set's page lays its words out: the numbers by how they are built, the months by calendar. */
export function wordGroups(set: WordSetId): WordGroup[] {
  switch (set) {
    case 'colours':
      return [{ id: 'colours', words: COLOURS }];
    case 'days':
      return [{ id: 'week', words: DAYS }];
    case 'numbers':
      return [
        { id: 'units', words: NUMBERS.filter((n) => n.value <= 10) },
        { id: 'teens', words: NUMBERS.filter((n) => n.value > 10 && n.value < 20) },
        { id: 'tens', words: NUMBERS.filter((n) => n.value >= 20 && n.value < 100) },
        { id: 'big', words: NUMBERS.filter((n) => n.value >= 100) },
      ];
    case 'months':
      return [
        { id: 'gregorian', words: CALENDAR_MONTHS },
        { id: 'kurdish', words: KURDISH_MONTHS },
      ];
  }
}

/** A word in a dialect, as the page writes it: Soranî in its own script, unless `latin` asks for its Latin letters. */
export function wordIn(word: Word, dialect: Dialect, { latin = false }: { latin?: boolean } = {}): string {
  return dialect === 'kmr' ? word.kmr : latin ? word.ckbLatin : word.ckb;
}

/**
 * What a word means in `locale`: its word in that language or a number's digits; for a Kurdish locale the word in that
 * dialect (pass `meaningLocale`'s answer). Null for a Kurdish month, whose meaning is its dates.
 */
export function wordGloss(word: SetWord, locale: AppLocale): string | null {
  if (locale === 'ku') return word.kmr;
  if (locale === 'ckb') return word.ckb;
  if (word.set === 'numbers') return String(word.value);
  if (word.set === 'months' && word.calendar === 'kurdish') return null;
  return word.meaning[locale];
}

/** A gloss in `locale`, for the words held with one (an example, a season, today): a Kurdish locale gets the dialect's own word. */
export function glossIn(word: Word & { meaning: Gloss }, locale: AppLocale): string {
  return locale === 'ku' ? word.kmr : locale === 'ckb' ? word.ckb : word.meaning[locale];
}

/** A day's name split at the number inside it (Yek + şem, یەک + شەممە), for marking it; null for Şemî and În. */
export function dayParts(day: Day, dialect: Dialect, { latin = false }: { latin?: boolean } = {}): { number: string; rest: string } | null {
  if (day.count === null) return null;
  const name = wordIn(day, dialect, { latin });
  const n = wordIn(NUMBERS[day.count]!, dialect, { latin });
  // Kurmancî writes a day with a capital: the number inside it is capitalised with it
  const head = name.slice(0, n.length);
  return head.toLocaleLowerCase('ku') === n ? { number: head, rest: name.slice(n.length) } : null;
}

/** The day after `day`, Friday's being Saturday: the week goes round. */
export function dayAfter(day: Day, by = 1): Day {
  return DAYS[(((day.order + by) % 7) + 7) % 7]!;
}

/** Where in the Kurdish week a date falls: Saturday 0 … Friday 6. */
export function kurdishWeekday(date: Date): number {
  return (date.getDay() + 1) % 7;
}

/** The month `by` after `month` in its own calendar, the year going round: December's next is January, Reşemî's Xakelêwe. */
export function monthAfter(month: Month, by = 1): Month {
  const all = month.calendar === 'gregorian' ? CALENDAR_MONTHS : KURDISH_MONTHS;
  return all[(((month.number - 1 + by) % 12) + 12) % 12]!;
}
