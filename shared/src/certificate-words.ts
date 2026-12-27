/**
 * The words printed on the road certificate, in each language the apps speak. The title stays Kurmanji in every one
 * (`CERTIFICATE_TITLE`); the rest is in the language the holder used Hevalo in when it was issued, and is the same in
 * the download, in the apps and on the page that checks it.
 */
import type { CertificateTier } from './certificate.js';
import type { AppLocale } from './locales.js';
import { persianDigits } from './digits.js';
import { KURDISH_MONTHS } from './locale-text.js';

/** The title on every certificate, as Kurmanji calls one. */
export const CERTIFICATE_TITLE = 'Bawername';

/** How a language says a count of something, by plural category (`#` the number); `other` serves any category left out. */
export type Counted = { readonly other: string } & Partial<Readonly<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>>>;

export interface CertificateWords {
  dir: 'ltr' | 'rtl';
  /** under the title, small capitals */
  subtitle: string;
  /** the line before the holder's name */
  presented: string;
  /** what was done, under the name: `{chapters}` and `{lessons}` are the road's size when it was issued, counted as below */
  body: string;
  chapters: Counted;
  lessons: Counted;
  /** the stamp in words, under the body, by its apples */
  stamp: Readonly<Record<CertificateTier, string>>;
  /** under the signature: on whose behalf it is signed */
  signer: string;
  /** under the number: where it is checked, `{site}` the site's name */
  codeLabel: string;
  /** the months, January first */
  months: readonly string[];
  /** a date from `{day}`, `{month}` and `{year}` */
  date: string;
}

const WORDS: Readonly<Record<AppLocale, CertificateWords>> = {
  ku: {
    dir: 'ltr',
    subtitle: 'Rêya Kurmancî',
    presented: 'Ev bawername tê dayîn',
    body: 'ji bo ku hemû Rêya Kurmancî li ser Hevalo qedand: {chapters} û {lessons}.',
    chapters: { other: '# beş' },
    lessons: { other: '# ders' },
    stamp: {
      1: 'Sêvek · her ders qediya',
      2: 'Du sêv · her ders du caran qediya',
      3: 'Sê sêvên zêrîn · her ders sê caran qediya',
    },
    signer: 'Li ser navê Hevalo',
    codeLabel: 'Li {site} kontrol bike',
    months: KURDISH_MONTHS.ku,
    date: '{day} {month} {year}',
  },
  ckb: {
    dir: 'rtl',
    subtitle: 'ڕێگای کورمانجی',
    presented: 'ئەم بڕوانامەیە دەدرێت بە',
    // a Soranî word between the Latin name and the numbers keeps them in reading order
    body: 'بۆ تەواوکردنی هەموو ڕێگای کورمانجی لە Hevalo، کە {chapters} و {lessons}یە.',
    chapters: { other: '# بەش' },
    lessons: { other: '# وانە' },
    stamp: {
      1: 'یەک سێو · هەموو وانەیەک تەواو کرا',
      2: 'دوو سێو · هەموو وانەیەک دوو جار تەواو کرا',
      3: 'سێ سێوی زێڕین · هەموو وانەیەک سێ جار تەواو کرا',
    },
    signer: 'بە ناوی Hevalo',
    codeLabel: 'لە {site} بیپشکنە',
    months: KURDISH_MONTHS.ckb,
    date: '{day}ی {month}ی {year}',
  },
  en: {
    dir: 'ltr',
    subtitle: 'Certificate of completion',
    presented: 'This certificate is awarded to',
    body: 'for completing the whole Kurmancî path on Hevalo: {chapters} and {lessons}.',
    chapters: { one: '# chapter', other: '# chapters' },
    lessons: { one: '# lesson', other: '# lessons' },
    stamp: {
      1: 'One apple · every lesson finished',
      2: 'Two apples · every lesson finished twice',
      3: 'Three golden apples · every lesson finished three times',
    },
    signer: 'On behalf of Hevalo',
    codeLabel: 'Check it at {site}',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    date: '{day} {month} {year}',
  },
  nl: {
    dir: 'ltr',
    subtitle: 'Certificaat van voltooiing',
    presented: 'Dit certificaat wordt uitgereikt aan',
    body: 'voor het voltooien van de hele Kurmancî-weg op Hevalo: {chapters} en {lessons}.',
    chapters: { one: '# hoofdstuk', other: '# hoofdstukken' },
    lessons: { one: '# les', other: '# lessen' },
    stamp: {
      1: 'Eén appel · elke les afgerond',
      2: 'Twee appels · elke les twee keer afgerond',
      3: 'Drie gouden appels · elke les drie keer afgerond',
    },
    signer: 'Namens Hevalo',
    codeLabel: 'Controleer op {site}',
    months: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
    date: '{day} {month} {year}',
  },
  sv: {
    dir: 'ltr',
    subtitle: 'Kursintyg',
    presented: 'Det här intyget tilldelas',
    body: 'för att ha gått hela vägen i Kurmancî på Hevalo: {chapters} och {lessons}.',
    chapters: { one: '# kapitel', other: '# kapitel' },
    lessons: { one: '# lektion', other: '# lektioner' },
    stamp: {
      1: 'Ett äpple · alla lektioner klara',
      2: 'Två äpplen · alla lektioner klara två gånger',
      3: 'Tre guldäpplen · alla lektioner klara tre gånger',
    },
    signer: 'För Hevalo',
    codeLabel: 'Kontrollera det på {site}',
    months: ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'],
    date: '{day} {month} {year}',
  },
  de: {
    dir: 'ltr',
    subtitle: 'Abschlusszertifikat',
    presented: 'Dieses Zertifikat wird verliehen an',
    body: 'für den Abschluss des gesamten Kurmancî-Wegs auf Hevalo: {chapters} und {lessons}.',
    chapters: { other: '# Kapitel' },
    lessons: { one: '# Lektion', other: '# Lektionen' },
    stamp: {
      1: 'Ein Apfel · jede Lektion abgeschlossen',
      2: 'Zwei Äpfel · jede Lektion zweimal abgeschlossen',
      3: 'Drei goldene Äpfel · jede Lektion dreimal abgeschlossen',
    },
    signer: 'Im Namen von Hevalo',
    codeLabel: 'Prüfen auf {site}',
    months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    date: '{day}. {month} {year}',
  },
  es: {
    dir: 'ltr',
    subtitle: 'Certificado de finalización',
    presented: 'Este certificado se otorga a',
    body: 'por completar todo el camino del kurmancî en Hevalo: {chapters} y {lessons}.',
    chapters: { one: '# capítulo', other: '# capítulos' },
    lessons: { one: '# lección', other: '# lecciones' },
    stamp: {
      1: 'Una manzana · cada lección completada',
      2: 'Dos manzanas · cada lección completada dos veces',
      3: 'Tres manzanas de oro · cada lección completada tres veces',
    },
    signer: 'En nombre de Hevalo',
    codeLabel: 'Compruébalo en {site}',
    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    date: '{day} de {month} de {year}',
  },
  fr: {
    dir: 'ltr',
    subtitle: 'Certificat de réussite',
    presented: 'Ce certificat est décerné à',
    body: 'pour avoir parcouru tout le chemin du kurmancî sur Hevalo : {chapters} et {lessons}.',
    chapters: { one: '# chapitre', other: '# chapitres' },
    lessons: { one: '# leçon', other: '# leçons' },
    stamp: {
      1: 'Une pomme · chaque leçon terminée',
      2: 'Deux pommes · chaque leçon terminée deux fois',
      3: 'Trois pommes d’or · chaque leçon terminée trois fois',
    },
    signer: 'Au nom de Hevalo',
    codeLabel: 'À vérifier sur {site}',
    months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    date: '{day} {month} {year}',
  },
  tr: {
    dir: 'ltr',
    subtitle: 'Tamamlama sertifikası',
    presented: 'Bu sertifika verilmiştir:',
    body: 'Hevalo’daki Kurmancî yolunun tamamını bitirdiği için: {chapters} ve {lessons}.',
    chapters: { other: '# bölüm' },
    lessons: { other: '# ders' },
    stamp: {
      1: 'Bir elma · her ders tamamlandı',
      2: 'İki elma · her ders iki kez tamamlandı',
      3: 'Üç altın elma · her ders üç kez tamamlandı',
    },
    signer: 'Hevalo adına',
    codeLabel: '{site} adresinden doğrula',
    months: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
    date: '{day} {month} {year}',
  },
  ar: {
    dir: 'rtl',
    subtitle: 'شهادة إتمام',
    presented: 'تُمنح هذه الشهادة إلى',
    // an Arabic word between the Latin name and the numbers keeps them in reading order
    body: 'تقديرًا لإتمام طريق الكرمانجية كاملًا على Hevalo، وهو {chapters} و{lessons}.',
    chapters: { one: 'فصل واحد', two: 'فصلان', few: '# فصول', many: '# فصلًا', other: '# فصل' },
    lessons: { one: 'درس واحد', two: 'درسان', few: '# دروس', many: '# درسًا', other: '# درس' },
    stamp: {
      1: 'تفاحة واحدة · كل درس أُنجز',
      2: 'تفاحتان · كل درس أُنجز مرتين',
      3: 'ثلاث تفاحات ذهبية · كل درس أُنجز ثلاث مرات',
    },
    signer: 'نيابةً عن Hevalo',
    codeLabel: 'تحقّق منها على {site}',
    months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    date: '{day} {month} {year}',
  },
  fa: {
    dir: 'rtl',
    subtitle: 'گواهی پایان دوره',
    presented: 'این گواهی‌نامه اهدا می‌شود به',
    // a Persian word between the Latin name and the numbers keeps them in reading order
    body: 'برای به پایان رساندن همهٔ راه کرمانجی در Hevalo، با {chapters} و {lessons}.',
    chapters: { other: '# فصل' },
    lessons: { other: '# درس' },
    stamp: {
      1: 'یک سیب · هر درس یک بار تمام شد',
      2: 'دو سیب · هر درس دو بار تمام شد',
      3: 'سه سیب طلایی · هر درس سه بار تمام شد',
    },
    signer: 'از طرف Hevalo',
    codeLabel: 'اعتبار آن را در {site} ببینید',
    months: ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'],
    date: '{day} {month} {year}',
  },
};

/** The words for a language, English for any other. */
export function certificateWords(locale: string | null | undefined): CertificateWords {
  return (locale && (WORDS as Record<string, CertificateWords>)[locale]) || WORDS.en;
}

/** `{name}` filled in from `values`; a name with no value stays as it is. */
function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
}

/**
 * A count's plural category in the language, by the rules of the ten the apps speak: Arabic by the last two digits,
 * French counting 0 as one, the rest one and other. Written out so every app and the server agree without the runtime's
 * locale data.
 */
export function countCategory(locale: string | null | undefined, n: number): 'zero' | 'one' | 'two' | 'few' | 'many' | 'other' {
  if (locale === 'ar') {
    const last = n % 100;
    if (n === 0) return 'zero';
    if (n === 1) return 'one';
    if (n === 2) return 'two';
    if (last >= 3 && last <= 10) return 'few';
    if (last >= 11 && last <= 99) return 'many';
    return 'other';
  }
  if (locale === 'fr') return n === 0 || n === 1 ? 'one' : 'other';
  return n === 1 ? 'one' : 'other';
}

/** A number as the certificate's language writes it: Persian in its own digits, like the rest of its line. */
function digitsOf(locale: string | null | undefined, n: number): string {
  return locale === 'fa' ? persianDigits(n) : String(n);
}

/** `n` of something, said as the language says it. */
export function certificateCount(locale: string | null | undefined, counted: Counted, n: number): string {
  return (counted[countCategory(locale, n)] ?? counted.other).replace('#', digitsOf(locale, n));
}

/** A day as the language writes it, from a `YYYY-MM-DD` date. */
export function certificateDate(locale: string | null | undefined, isoDay: string): string {
  const words = certificateWords(locale);
  const [year, month, day] = isoDay.split('-').map(Number);
  return fill(words.date, { day: digitsOf(locale, day!), month: words.months[month! - 1] ?? '', year: digitsOf(locale, year!) });
}

/** What a certificate says, line by line, keyed as `CERTIFICATE_LINES` places them. */
export interface CertificateText {
  title: string;
  subtitle: string;
  presented: string;
  name: string;
  body: string;
  stamp: string;
  signer: string;
  date: string;
  code: string;
  codeLabel: string;
}

/** Every line of one certificate: its holder, the road's size and stamp when issued, the day, its number as people write it and the site that checks it. */
export function certificateText(c: {
  locale: string | null | undefined;
  name: string;
  tier: CertificateTier;
  chapters: number;
  lessons: number;
  /** `YYYY-MM-DD`, the day it was issued */
  issuedOn: string;
  /** the number as people write it (`formatCertificateCode`) */
  code: string;
  /** the site's name as printed, `hevalo.app/verify` */
  site: string;
}): CertificateText {
  const words = certificateWords(c.locale);
  return {
    title: CERTIFICATE_TITLE,
    subtitle: words.subtitle,
    presented: words.presented,
    name: c.name,
    body: fill(words.body, {
      chapters: certificateCount(c.locale, words.chapters, c.chapters),
      lessons: certificateCount(c.locale, words.lessons, c.lessons),
    }),
    stamp: words.stamp[c.tier],
    signer: words.signer,
    date: certificateDate(c.locale, c.issuedOn),
    code: c.code,
    codeLabel: fill(words.codeLabel, { site: c.site }),
  };
}
