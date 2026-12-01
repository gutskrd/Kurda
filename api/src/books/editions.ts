/**
 * The book's own catalogues, one per lesson language beside the course's (content/lessons/road/i18n/book/<locale>.json),
 * and the wording of an edition made from them and the course's: `{ "locale": "de", "strings": { "<English>": "…" } }`,
 * keyed by the exact English as `bookSourceStrings` lists it. A catalogue with nothing translated yet is a language not
 * begun, whose book prints in English. Read once, since the files change only with a deploy.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { z } from 'zod';
import { isLessonLang, type LessonLang } from '@kurda/shared';
import { lessonCatalogue, ROAD_I18N_DIR } from '../content/lesson-i18n.js';
import { glossaryKey } from '../content/road-glossary.js';
import { ENGLISH, textKey, wordingFor, type Wording } from './wording.js';

export const BOOK_I18N_DIR = new URL('book/', ROAD_I18N_DIR);

/** One language's catalogue of the book's own words, as read. */
export interface BookCatalogue {
  locale: LessonLang;
  /** translations by their English (`textKey`), empty ones left out */
  strings: ReadonlyMap<string, string>;
}

const catalogueSchema = z.object({
  locale: z.string().refine((l) => isLessonLang(l) && l !== 'en', { message: 'must be a lesson language other than English' }),
  strings: z.record(z.string(), z.string()).default({}),
});

/** A catalogue file, checked as it is read; throws with the file's problems when it is not one. */
export function parseBookCatalogue(raw: unknown, file = 'catalogue'): BookCatalogue {
  const parsed = catalogueSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`${file}: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(file)'} ${i.message}`).join('; ')}`);
  const strings = new Map<string, string>();
  for (const [en, text] of Object.entries(parsed.data.strings)) if (text.trim() !== '') strings.set(textKey(en), text);
  return { locale: parsed.data.locale as LessonLang, strings };
}

/** Every book catalogue in `dir`, by language; a language without a file has none, and its book prints in English. */
export function readBookCatalogues(dir: URL = BOOK_I18N_DIR): Map<LessonLang, BookCatalogue> {
  const out = new Map<LessonLang, BookCatalogue>();
  if (!existsSync(dir)) return out;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const catalogue = parseBookCatalogue(JSON.parse(readFileSync(new URL(file, dir), 'utf8')), `book/${file}`);
    if (`${catalogue.locale}.json` !== file) throw new Error(`book/${file}: says it is ${catalogue.locale}`);
    out.set(catalogue.locale, catalogue);
  }
  return out;
}

let books: Map<LessonLang, BookCatalogue> | null = null;

/** The language a book is asked for in: one Hevalo teaches in, else English. */
export const bookLang = (asked: unknown): LessonLang => (isLessonLang(asked) ? asked : 'en');

/**
 * The wording of the book in a language: the course's catalogue for the course's texts, the book's for its own, and
 * English for whatever neither has yet. A book catalogue that does not read is no catalogue, so the book still prints;
 * the road check names the file.
 */
export function bookWording(lang: LessonLang): Wording {
  if (lang === 'en') return ENGLISH;
  if (!books) {
    try {
      books = readBookCatalogues();
    } catch {
      books = new Map();
    }
  }
  const course = lessonCatalogue(lang);
  return wordingFor(lang, { course: course ?? undefined, book: books.get(lang)?.strings, glossaryKey });
}
