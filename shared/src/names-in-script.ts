/**
 * The road's names as Arabic and Soranî write them. A name shown as a label in the reader's language (who speaks, who
 * someone is) takes this form in those two languages and stays in Latin letters in every other; Kurmanji that is being
 * taught keeps its names in Latin letters whatever language is around it. The apps, the book and the translation checks
 * all read this table, so a name is added here and nowhere else.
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

/** The Kurmanji name a script form stands for in `lang`, or null when it is none. */
export function nameFromScript(text: string, lang: string | null | undefined): string | null {
  for (const [name, script] of namesOf(lang) ?? []) if (script === text.normalize('NFC')) return name;
  return null;
}

/**
 * Every way a text in `lang` may write `name`: as it is, and in Arabic and Soranî its script form, or the script form of
 * the longer name it is a word of (Dapîr in Dapîr Şemsê).
 */
export function nameForms(name: string, lang: string | null | undefined): string[] {
  const forms = new Set([name]);
  const key = name.normalize('NFC');
  for (const [whole, script] of namesOf(lang) ?? []) if (whole === key || whole.split(' ').includes(key)) forms.add(script);
  return [...forms];
}
