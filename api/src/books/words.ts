/**
 * The book's own English and its translations. Most of the book is the course's, which the course's catalogues translate
 * (content/lesson-i18n.ts); its tellings, chapter openings and reference page are its own, and are translated in
 * content/lessons/road/i18n/book/<language>.json, by the exact English.
 */
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import type { LessonLang } from '@kurda/shared';
import { ROAD_I18N_DIR, translated } from '../content/lesson-i18n.js';

const catalogue = z.object({ locale: z.string(), strings: z.record(z.string(), z.string()) });
const read = new Map<LessonLang, Readonly<Record<string, string>>>();

/** The book's own strings in a language; none for English. */
export function bookStrings(lang: LessonLang): Readonly<Record<string, string>> {
  const known = read.get(lang);
  if (known) return known;
  const file = new URL(`book/${lang}.json`, ROAD_I18N_DIR);
  const strings = lang !== 'en' && existsSync(file) ? catalogue.parse(JSON.parse(readFileSync(file, 'utf8'))).strings : {};
  read.set(lang, strings);
  return strings;
}

/** An English text of the book in a language: the book's translation, else the course's, else the English. */
export function bookText(lang: LessonLang, en: string): string {
  if (lang === 'en' || en === '') return en;
  return bookStrings(lang)[en] ?? translated(lang, en);
}
