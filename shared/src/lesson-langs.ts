/**
 * The languages a Kurmancî lesson explains itself in, which one a learner gets, and how a typed meaning in each is
 * compared. English is the source the course is written in; the others are its translations
 * (api/content/lessons/road/i18n). Kurmancî is not one, since a beginner cannot be taught Kurmancî in Kurmancî, so a
 * learner whose app is in Kurmancî chooses one.
 */
import { westernDigits } from './digits.js';
import { APP_LOCALES, LOCALES_IN_REVIEW } from './locales.js';
import { INVISIBLE } from './kurdish-text.js';

export const LESSON_LANGS = ['en', 'de', 'nl', 'fr', 'es', 'sv', 'tr', 'ar', 'fa', 'ckb'] as const;
export type LessonLang = (typeof LESSON_LANGS)[number];

export function isLessonLang(value: unknown): value is LessonLang {
  return typeof value === 'string' && (LESSON_LANGS as readonly string[]).includes(value);
}

/**
 * The language lessons explain themselves in: the learner's own choice, else the app's language when lessons come in
 * it, else none yet. None is the Kurmancî app, whose learner is asked once which language to learn through.
 */
export function resolveLessonLang(lessonLocale: string | null | undefined, appLocale: string | null | undefined): LessonLang | null {
  if (isLessonLang(lessonLocale)) return lessonLocale;
  if (isLessonLang(appLocale)) return appLocale;
  return null;
}

/** The lesson languages a chooser lists: every one out of review (locales.ts), and any already in use. */
export function offeredLessonLangs(...inUse: ReadonlyArray<string | null | undefined>): readonly LessonLang[] {
  return LESSON_LANGS.filter((lang) => inUse.includes(lang) || !LOCALES_IN_REVIEW.includes(lang));
}

/** Arabic, Persian and Soranî are written right to left, and their meanings with them. */
export function lessonLangDir(lang: LessonLang): 'ltr' | 'rtl' {
  return lang === 'ar' || lang === 'fa' || lang === 'ckb' ? 'rtl' : 'ltr';
}

/** A language as its own speakers name it, since people look for their language by their own word for it. */
export function lessonLangName(lang: LessonLang): string {
  return APP_LOCALES.find((l) => l.code === lang)?.nativeName ?? lang;
}

/**
 * The first of a device's or browser's languages that lessons come in, by its language subtag (`de-AT` is German), for a
 * chooser to start on; English when none is, and never one still in review. A Kurdish tag other than Soranî is passed over: it is what is being learned.
 */
export function lessonLangFromTags(tags: ReadonlyArray<string | null | undefined>): LessonLang {
  const offered = offeredLessonLangs();
  for (const tag of tags) {
    const base = (tag ?? '').toLowerCase().split(/[-_]/)[0];
    if (isLessonLang(base) && offered.includes(base)) return base;
  }
  return 'en';
}

// ---------- a typed meaning, compared ----------

/**
 * Latin and Arabic-script punctuation, quotes of every language included: what comparing reads as a space. An apostrophe
 * is one too, so French "l’eau" is "l eau" and its article can be left out.
 */
const PUNCTUATION = /[.,!?;:"'“”‘’‚„‹›«»()[\]{}¡¿…—–‐\-/\\*؟،؛ʼ]/gu;

/** Combining marks: accents in Latin script, short vowels and their kin in Arabic script. */
const MARKS = /\p{M}/gu;

/** Arabic short vowels, shadda, sukun, the superscript alef and Qur’anic marks, which a learner may type or leave out. */
const TASHKEEL = /[ً-ٰٟۖ-ۭ]/g;

/** Articles that may stand before a meaning or not: Kurmancî has no word for "the", and "a" is an ending often not carried over. */
const LEADING_ARTICLES: Readonly<Partial<Record<LessonLang, ReadonlySet<string>>>> = {
  de: new Set(['der', 'die', 'das', 'ein', 'eine']),
  nl: new Set(['de', 'het', 'een']),
  fr: new Set(['le', 'la', 'les', 'l', 'un', 'une']),
  es: new Set(['el', 'la', 'los', 'las', 'un', 'una']),
  sv: new Set(['en', 'ett']),
  fa: new Set(['یک']),
};

/** Arabic letters written several ways, read as one: hamza seats on alef, alef maqsura, ta marbuta, and a Persian keyboard’s yeh and kaf. */
const ARABIC_LETTERS: Readonly<Record<string, string>> = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ی': 'ي', 'ة': 'ه', 'ک': 'ك' };

/**
 * Soranî letters an Arabic or Persian keyboard types in their place. `ه` is read as the consonant `ھ` and never as the
 * vowel `ە`, a different letter.
 */
const SORANI_LETTERS: Readonly<Record<string, string>> = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ه': 'ھ', 'ۀ': 'ە' };

/** Persian letters written several ways, read as one: an Arabic keyboard’s yeh and kaf, alef with its marks, and the hamza seats. */
const PERSIAN_LETTERS: Readonly<Record<string, string>> = {
  'ي': 'ی', 'ى': 'ی', 'ئ': 'ی', 'ك': 'ک', 'آ': 'ا', 'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا', 'ؤ': 'و', 'ة': 'ه', 'ۀ': 'ه', 'ە': 'ه', 'ھ': 'ه', 'ء': '',
};

/** Persian letters that sound alike, so the wrong one is a spelling slip: "صابون" typed with a س. */
const PERSIAN_ALIKE: Readonly<Record<string, string>> = { 'ص': 'س', 'ث': 'س', 'ض': 'ز', 'ظ': 'ز', 'ذ': 'ز', 'ط': 'ت', 'ح': 'ه', 'غ': 'ق' };

/**
 * Persian with the parts of one word written together, since a half-space, a space and nothing at all are all typed
 * between them: می‌خورم, می خورم and میخورم; کتاب‌ها and کتاب ها. The ezafe after a silent ه, written هٔ or ه‌ی, is left out.
 */
function persianJoined(text: string): string {
  return text
    .replace(/ه(?:\u200c|\s+)ی(?=[\s\p{P}]|$)/gu, 'ه')
    .replace(/(^|[\s\p{P}])(ن?می)\s+(?=\p{L})/gu, '$1$2')
    .replace(/(\p{L})\s+(ها|های|هایی|هایم|هایت|هایش|هایمان|هایتان|هایشان|تر|ترین|ام|ای|ایم|اید|اند)(?=[\s\p{P}]|$)/gu, '$1$2');
}

const GERMAN_LETTERS: Readonly<Record<string, string>> = { 'ß': 'ss', 'ä': 'ae', 'ö': 'oe', 'ü': 'ue' };

/** Lower case as the language writes it: Turkish I is ı and İ is i, elsewhere İ is a plain i. */
function lower(lang: LessonLang, text: string): string {
  if (lang === 'tr') return text.toLocaleLowerCase('tr');
  return text.toLowerCase().replace(/i̇/g, 'i');
}

/** Accents taken off, all of them, or all but those `keep` names (a base letter and its mark, decomposed). */
function unaccented(text: string, keep?: RegExp): string {
  const decomposed = text.normalize('NFD');
  return (keep ? decomposed.replace(/(\P{M})(\p{M}+)/gu, (all, base: string) => (keep.test(all) ? all : base)) : decomposed.replace(MARKS, '')).normalize('NFC');
}

/** One word as comparing reads it, in a language; `loose` also forgives every accent, as a slip rather than a mistake. */
function wordKey(lang: LessonLang, word: string, loose: boolean): string {
  let w = word;
  switch (lang) {
    case 'de':
      w = loose ? unaccented(w).replace(/ß/g, 'ss') : w.replace(/[ßäöü]/g, (ch) => GERMAN_LETTERS[ch] ?? ch);
      break;
    case 'fr':
      w = unaccented(w).replace(/œ/g, 'oe').replace(/æ/g, 'ae');
      break;
    case 'es':
      // Accents are optional; ñ is a letter of its own, forgiven only as a slip.
      w = loose ? unaccented(w) : unaccented(w, /^ñ$/u);
      break;
    case 'tr':
      // The circumflex of "kâr" is optional; ç ğ ı ö ş ü are letters, forgiven only as a slip.
      w = loose ? unaccented(w).replace(/ı/g, 'i') : unaccented(w, /^\P{M}(?!̂)\p{M}+$/u);
      break;
    case 'sv':
      // å ä ö are letters of their own, and the accent of "idé" is optional.
      w = loose ? unaccented(w) : unaccented(w, /^(a\u030A|[ao]\u0308)$/u);
      break;
    case 'nl':
      w = w.replace(/ĳ/g, 'ij');
      if (loose) w = unaccented(w);
      break;
    case 'ar':
      w = w.replace(TASHKEEL, '').replace(/./gu, (ch) => ARABIC_LETTERS[ch] ?? ch);
      // A final alef of the accusative ("حليبا") is grammar rather than meaning, forgiven as a slip on longer words.
      if (loose && w.length >= 4) w = w.replace(/ا$/u, '');
      break;
    case 'fa':
      w = w.replace(TASHKEEL, '').replace(/./gu, (ch) => PERSIAN_LETTERS[ch] ?? ch);
      if (loose) w = w.replace(/./gu, (ch) => PERSIAN_ALIKE[ch] ?? ch);
      break;
    case 'ckb':
      w = w.replace(TASHKEEL, '').replace(/./gu, (ch) => SORANI_LETTERS[ch] ?? ch);
      break;
    case 'en':
      if (loose) w = unaccented(w);
      break;
  }
  return w;
}

/** A meaning's words as comparing reads them: NFC, invisible marks gone, lower case, punctuation a space, digits western. */
function wordsOf(lang: LessonLang, text: string, loose: boolean): string[] {
  const whole = lang === 'fa' ? persianJoined(text.normalize('NFC')) : text.normalize('NFC');
  const plain = westernDigits(lower(lang, whole.replace(INVISIBLE, '').replace(/­/g, '')));
  return plain
    .replace(PUNCTUATION, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => wordKey(lang, w, loose))
    .filter(Boolean);
}

/** The words without a leading article, when more follow it. */
function withoutArticle(lang: LessonLang, words: string[]): string[] {
  const articles = LEADING_ARTICLES[lang];
  return articles && words.length > 1 && articles.has(words[0]!) ? words.slice(1) : words;
}

/**
 * A typed meaning as it is graded in a lesson language other than English: two answers with one key are the same
 * answer. Case (Turkish dotted and dotless i included), punctuation, spacing and invisible marks never count; German ß
 * is ss and ä ö ü may be written ae oe ue; French and Spanish accents are optional, and so is the Swedish é; a leading article is left out; Arabic
 * short vowels and tatweel go, alef with hamza is alef, ى is ي and a final ة is ه; Persian takes the same letters as one
 * and joins the parts of a word (می‌خورم, می خورم); Soranî reads the yeh and kaf of other keyboards as its own and keeps
 * ە apart from ه.
 */
export function meaningKey(lang: LessonLang, text: string): string {
  return withoutArticle(lang, wordsOf(lang, text, false)).join(' ');
}

/**
 * The same with every accent and mark forgiven (umlauts, ñ, Swedish å ä ö, Turkish ç ğ ı ö ş ü), an Arabic word's accusative alef, and
 * Persian letters that sound alike: an answer that matches only this way is right with a slip, as a Kurdish answer missing its ê or ş is.
 */
export function meaningLooseKey(lang: LessonLang, text: string): string {
  return withoutArticle(lang, wordsOf(lang, text, true)).join(' ');
}

/** One word of a meaning as comparing reads it, for setting two answers side by side word by word. */
export function meaningWordKey(lang: LessonLang, word: string): string {
  return wordsOf(lang, word, false).join(' ');
}
