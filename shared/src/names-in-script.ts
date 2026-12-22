/**
 * The road's names as Arabic, Persian and Soranî write them. A name shown as a label in the reader's language (who
 * speaks, who someone is) takes this form in those languages and stays in Latin letters in every other; Kurmanji that is being
 * taught keeps its names in Latin letters whatever language is around it. The apps read this table, so a name is added
 * here and nowhere else.
 */

/** Each name by its Kurmanji spelling, as text in the language writes it. */
export const NAMES_IN_SCRIPT = {
  ar: {
    Hamo: 'حمو',
    Hevalo: 'هيفالو',
    Xezo: 'خيزو',
    Nazê: 'نازي',
    Baran: 'باران',
    Hêvî: 'هيفي',
    'Dapîr Şemsê': 'الجدّة شمسة',
    Şemsê: 'شمسة',
    Bişar: 'بشار',
    Ferhad: 'فرهاد',
    Mîrza: 'ميرزا',
    Azad: 'آزاد',
    Bozo: 'بوزو',
    Zerê: 'زيري',
    Kawa: 'كاوا',
    Kobanî: 'كوباني',
    Sêvan: 'سيفان',
    Amed: 'آمد',
    Miştenûr: 'مشتى نور',
    Dapîr: 'الجدّة',
    Şêro: 'شيرو',
    Newroz: 'نوروز',
    Hewlêr: 'هولير',
    Şengê: 'شنكي',
    Pengê: 'بنكي',
    Dehak: 'الضحّاك',
    'Mohamad Saleh Abdulrahman': 'محمد صالح عبد الرحمن',
  },
  fa: {
    Hamo: 'حمو',
    Hevalo: 'هوالو',
    Xezo: 'خزو',
    Nazê: 'نازه',
    Baran: 'باران',
    Hêvî: 'هیوی',
    'Dapîr Şemsê': 'مادربزرگ شمسه',
    Şemsê: 'شمسه',
    Bişar: 'بیشار',
    Ferhad: 'فرهاد',
    Mîrza: 'میرزا',
    Azad: 'آزاد',
    Bozo: 'بوزو',
    Zerê: 'زری',
    Kawa: 'کاوه',
    Kobanî: 'کوبانی',
    Sêvan: 'سیوان',
    Amed: 'آمد',
    Miştenûr: 'مشته‌نور',
    Dapîr: 'مادربزرگ',
    Şêro: 'شیرو',
    Newroz: 'نوروز',
    Hewlêr: 'هولیر',
    Şengê: 'شنگه',
    Pengê: 'پنگه',
    Dehak: 'ضحاک',
    'Mohamad Saleh Abdulrahman': 'محمد صالح عبدالرحمن',
  },
  ckb: {
    Hamo: 'حەمۆ',
    Hevalo: 'هەڤالۆ',
    Xezo: 'خەزۆ',
    Nazê: 'نازێ',
    Baran: 'باران',
    Hêvî: 'هێڤی',
    'Dapîr Şemsê': 'داپیرە شەمسێ',
    Şemsê: 'شەمسێ',
    Bişar: 'بیشار',
    Ferhad: 'فەرهاد',
    Mîrza: 'میرزا',
    Azad: 'ئازاد',
    Bozo: 'بۆزۆ',
    Zerê: 'زەرێ',
    Kawa: 'کاوە',
    Kobanî: 'کۆبانێ',
    Sêvan: 'سێڤان',
    Amed: 'ئامەد',
    Miştenûr: 'مشتەنوور',
    Dapîr: 'داپیرە',
    Şêro: 'شێرۆ',
    Newroz: 'نەورۆز',
    Hewlêr: 'هەولێر',
    Şengê: 'شەنگێ',
    Pengê: 'پەنگێ',
    Dehak: 'زوحاک',
    'Mohamad Saleh Abdulrahman': 'محەمەد ساڵح عەبدولڕەحمان',
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, string>>>>;

export type ScriptNamesLang = keyof typeof NAMES_IN_SCRIPT;

/** Whether a language writes the road's names in its own script. */
export function writesNamesInScript(lang: unknown): lang is ScriptNamesLang {
  return typeof lang === 'string' && Object.hasOwn(NAMES_IN_SCRIPT, lang);
}

/** A language's names by their Kurmanji spelling, composed the same way as the text they are looked for in. */
const tables = new Map<ScriptNamesLang, ReadonlyMap<string, string>>();
function namesOf(lang: unknown): ReadonlyMap<string, string> | null {
  if (!writesNamesInScript(lang)) return null;
  let table = tables.get(lang);
  if (!table) {
    table = new Map(Object.entries(NAMES_IN_SCRIPT[lang]).map(([name, script]) => [name.normalize('NFC'), script]));
    tables.set(lang, table);
  }
  return table;
}

/** A name as a label in `lang`: its script form where the language writes the name so, else the name as it is. */
export function nameIn(name: string, lang: string | null | undefined): string {
  return namesOf(lang)?.get(name.normalize('NFC')) ?? name;
}
