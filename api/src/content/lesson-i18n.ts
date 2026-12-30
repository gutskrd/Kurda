/**
 * The road in the learner's lesson language (shared lesson-langs.ts). Its translators write one catalogue per language
 * (content/lessons/road/i18n/<locale>.json), keyed by the exact English of the unit files: `strings` for every English
 * text a learner reads, `answers` for the accepted meanings of a to-English item by its first English answer, and
 * `glossary` for the meanings of the road's word forms. The catalogues are read once; English is the source, so an
 * English learner gets the stored content untouched, and a text a catalogue lacks stays English and is logged once.
 *
 * `englishTexts` says which texts of an exercise are English. Delivery, grading and the road check all read it, so
 * whatever a learner is shown in their language is what is checked for a translation.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type pg from 'pg';
import { z } from 'zod';
import { GAP, LESSON_LANGS, isLessonLang, resolveLessonLang, type AnswerCheck, type LessonLang, type Meanings, type NewWord } from '@kurda/shared';
import type { ExerciseType } from './repository.js';
import { answerCheckOf, checkAnswer, revealExercise, type CheckResult } from './exercises.js';
import { leaning, varietyOf, wordsOf } from './item-words.js';
import { glossaryKey, roadGlossary, type Glossary, type GlossaryEntry } from './road-glossary.js';

export const ROAD_I18N_DIR = new URL('../../content/lessons/road/i18n/', import.meta.url);

/** One language's translations, as read. */
export interface LessonCatalogue {
  locale: LessonLang;
  strings: ReadonlyMap<string, string>;
  answers: ReadonlyMap<string, readonly string[]>;
  /** by `glossaryKey` */
  glossary: ReadonlyMap<string, readonly string[]>;
}

const catalogueSchema = z.object({
  locale: z.string().refine((l) => isLessonLang(l) && l !== 'en', { message: 'must be a lesson language other than English' }),
  strings: z.record(z.string(), z.string()).default({}),
  answers: z.record(z.string(), z.array(z.string())).default({}),
  glossary: z.record(z.string(), z.array(z.string())).default({}),
});

/** A key as texts are matched by: NFC, so a translator's editor composing or decomposing ê changes nothing. */
const keyOf = (text: string): string => text.normalize('NFC');

const nonEmpty = (list: readonly string[]): string[] => list.map((s) => s.trim()).filter(Boolean);

/** A catalogue file, checked as it is read; throws with the file's problems when it is not one. */
export function parseLessonCatalogue(raw: unknown, file = 'catalogue'): LessonCatalogue {
  const parsed = catalogueSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`${file}: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(file)'} ${i.message}`).join('; ')}`);
  const c = parsed.data;
  return {
    locale: c.locale as LessonLang,
    strings: new Map(Object.entries(c.strings).map(([en, text]) => [keyOf(en), text])),
    answers: new Map(Object.entries(c.answers).map(([en, list]) => [keyOf(en), nonEmpty(list)])),
    glossary: new Map(Object.entries(c.glossary).map(([form, list]) => [glossaryKey(form), nonEmpty(list)])),
  };
}

/** Every catalogue in `dir`, by language; a language without a file is not there, and its learners read English. */
export function readLessonCatalogues(dir: URL = ROAD_I18N_DIR): Map<LessonLang, LessonCatalogue> {
  const out = new Map<LessonLang, LessonCatalogue>();
  if (!existsSync(dir)) return out;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const catalogue = parseLessonCatalogue(JSON.parse(readFileSync(new URL(file, dir), 'utf8')), file);
    if (`${catalogue.locale}.json` !== file) throw new Error(`${file}: says it is ${catalogue.locale}`);
    out.set(catalogue.locale, catalogue);
  }
  return out;
}

/** What is logged of a text a catalogue lacks. */
export interface MissingLessonText {
  lang: LessonLang;
  kind: 'string' | 'answers' | 'glossary' | 'catalogue';
  text: string;
}

let source: URL = ROAD_I18N_DIR;
let loaded: Map<LessonLang, LessonCatalogue> | null = null;
let report: (missing: MissingLessonText) => void = () => undefined;
const reported = new Set<string>();
const glossaries = new Map<LessonLang, Glossary>();

/**
 * Where catalogues are read from, or the catalogues themselves (tests), and how a missing text is logged. Read again
 * on next use.
 */
export function useLessonCatalogues(options: { from?: URL | Map<LessonLang, LessonCatalogue>; log?: (missing: MissingLessonText) => void }): void {
  if (options.from instanceof Map) {
    loaded = options.from;
  } else if (options.from) {
    source = options.from;
    loaded = null;
  }
  if (options.log) report = options.log;
  reported.clear();
  glossaries.clear();
}

/** Logs a missing text once per language and text, however many learners meet it. */
function missing(lang: LessonLang, kind: MissingLessonText['kind'], text: string): void {
  const at = `${lang}\u0000${kind}\u0000${text}`;
  if (reported.has(at)) return;
  reported.add(at);
  report({ lang, kind, text });
}

function catalogues(): Map<LessonLang, LessonCatalogue> {
  if (!loaded) {
    try {
      loaded = readLessonCatalogues(source);
    } catch (err) {
      // a broken file must not stop lessons: everyone reads English until it is fixed, and the road check names it
      loaded = new Map();
      for (const lang of LESSON_LANGS) if (lang !== 'en') missing(lang, 'catalogue', (err as Error).message);
    }
  }
  return loaded;
}

/** The catalogue lessons are shown from for a language: none for English, or where the file is not there yet. */
export function lessonCatalogue(lang: LessonLang): LessonCatalogue | null {
  if (lang === 'en') return null;
  const found = catalogues().get(lang) ?? null;
  if (!found) missing(lang, 'catalogue', `no ${lang}.json`);
  return found;
}

/** The language lessons are really shown in: English where a language's catalogue is not there. */
export function shownLang(lang: LessonLang): LessonLang {
  return lessonCatalogue(lang) ? lang : 'en';
}

/** An English text in a language: its translation, or the English, logged once, when there is none. */
export function translated(lang: LessonLang, text: string): string {
  const catalogue = lessonCatalogue(lang);
  if (!catalogue || text === '') return text;
  const found = catalogue.strings.get(keyOf(text));
  if (found !== undefined && found.trim() !== '') return found;
  missing(lang, 'string', text);
  return text;
}

/**
 * An English text of the road with its translation in every language that has one, for the games, which show a meaning in
 * the reader's language and fall back to English themselves. Accepted English answers are filed under `answers`.
 */
export function inEveryLanguage(en: string): Meanings {
  const text = en.trim();
  const out: Meanings = { en: text };
  for (const [lang, catalogue] of catalogues()) {
    const found = catalogue.strings.get(keyOf(text)) ?? catalogue.answers.get(keyOf(text))?.[0];
    if (found !== undefined && found.trim() !== '') out[lang] = found.trim();
  }
  return out;
}

/** A title, a grammar note: what a skill, a unit or a lesson is called and says, in the language. */
export const lessonText = (lang: LessonLang, text: string): string => translated(lang, text);

/** A course, unit, skill or lesson title as its row stores it. */
export interface StoredTitle {
  title_en: string;
  title_ku: string;
}

/** The language a learner reads titles in: the lessons' own, or Kurmancî where the app around them is. */
export type TitleLang = LessonLang | 'ku';

/** A title of a course of `dialect`: a Soranî course's stay English, as its lessons do (`exerciseIn`). */
export function titleIn(lang: TitleLang, title: StoredTitle, dialect: string | null | undefined): string {
  if (varietyOf(dialect) === 'sorani') return title.title_en;
  return lang === 'ku' ? title.title_ku || title.title_en : translated(lang, title.title_en);
}

export function lessonTextOrNull(lang: LessonLang, text: string | null): string | null {
  return text === null ? null : translated(lang, text);
}

/** The words a skill or item brings in, with their meanings in the language. */
export function newWordsIn(lang: LessonLang, words: readonly NewWord[]): NewWord[] {
  return lang === 'en' ? [...words] : words.map((w) => ({ ku: w.ku, en: translated(lang, w.en) }));
}

/**
 * The road's word list with meanings in the language: a form the catalogue has takes its meanings there, any other
 * keeps the English (logged once). Built once per language.
 */
export function lessonGlossary(lang: LessonLang): Glossary {
  const road = roadGlossary();
  const catalogue = lessonCatalogue(lang);
  if (!catalogue) return road;
  const built = glossaries.get(lang);
  if (built) return built;
  const words = new Map<string, GlossaryEntry>();
  const untranslated: string[] = [];
  for (const [key, entry] of road.words) {
    const meanings = catalogue.glossary.get(key);
    if (!meanings || meanings.length === 0) untranslated.push(key);
    words.set(key, { ...entry, en: meanings && meanings.length > 0 ? [...meanings] : entry.en });
  }
  // one line for the list's gaps, which the road check names one by one
  if (untranslated.length > 0) missing(lang, 'glossary', `${untranslated.length} word forms, such as ${untranslated.slice(0, 5).join(', ')}`);
  const glossary = { dialect: road.dialect, words };
  glossaries.set(lang, glossary);
  return glossary;
}

// ---------- which texts of an exercise are English ----------

/** Where a text sits in a payload: `['options', 2]`, `['lines', 0, 'en']`. */
export type PayloadPath = ReadonlyArray<string | number>;

export interface EnglishText {
  path: PayloadPath;
  text: string;
  /** `answers`: a to-English item's accepted meanings, looked up by the first, which `path` holds the list of */
  kind: 'string' | 'answers';
  /** a text that may be Kurdish, on an item written before asks existed: translated where the catalogue has it, never missed */
  maybe?: true;
}

type Fields = Record<string, unknown>;
const fields = (v: unknown): Fields => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : {});
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

const QUOTED = /[“«"][^”»"]*[”»"]/g;

/**
 * Whether a conversation's question and answers are English. The first chapters ask in English and the later ones in
 * Kurmancî; a question in English leans English once any Kurmancî it quotes is set aside.
 */
export function conversationAsksInEnglish(prompt: string): boolean {
  return leaning(wordsOf(prompt.replace(QUOTED, ' '))) === 'meaning';
}

/** The translation of a stored item answers in its meaning: by its ask, or, on an item without one, when it says Kurdish none of its answers is. */
function answersInMeaning(type: ExerciseType, p: Fields): boolean {
  if (type !== 'translate') return false;
  if (p.ask !== undefined) return p.ask === 'to-english';
  const say = str(p.say);
  const accepted = Array.isArray(p.accepted) ? p.accepted.filter((a): a is string => typeof a === 'string') : [];
  return say !== null && !accepted.some((a) => a.trim() === say.trim());
}

/**
 * Every English text a learner reads in an exercise, by the exercise's type and what it asks: what a "what does this
 * mean" item offers, the line put into Kurdish, cues, new words' meanings, match cards' meanings, a conversation's
 * translations and its question when asked in English, and a to-English item's accepted meanings. Kurdish, the
 * pictures a picture item offers and what is said are never among them.
 */
export function englishTexts(type: ExerciseType, payload: unknown): EnglishText[] {
  const p = fields(payload);
  const out: EnglishText[] = [];
  const add = (path: PayloadPath, value: unknown, maybe = false): void => {
    const text = str(value);
    if (text !== null) out.push(maybe ? { path, text, kind: 'string', maybe: true } : { path, text, kind: 'string' });
  };
  const list = (key: string, maybe = false): void => {
    if (Array.isArray(p[key])) (p[key] as unknown[]).forEach((v, i) => add([key, i], v, maybe));
  };
  add(['cue'], p.cue);
  if (Array.isArray(p.new)) p.new.forEach((w, i) => add(['new', i, 'en'], fields(w).en));
  const ask = typeof p.ask === 'string' ? p.ask : undefined;
  switch (type) {
    case 'multiple_choice':
      if (ask === 'meaning') list('options');
      else if (ask === 'choose-kurdish') add(['prompt'], p.prompt);
      else if (ask === undefined) {
        add(['prompt'], p.prompt, true);
        list('options', true);
      }
      break;
    case 'translate':
      if (answersInMeaning(type, p)) {
        const first = Array.isArray(p.accepted) ? str(p.accepted[0]) : null;
        if (first !== null) out.push({ path: ['accepted'], text: first, kind: 'answers' });
      } else if (ask === 'to-kurdish') add(['prompt'], p.prompt);
      else if (ask === undefined) add(['prompt'], p.prompt, true);
      break;
    case 'writing':
      if (ask === 'to-kurdish') add(['prompt'], p.prompt);
      else if (ask === undefined) add(['prompt'], p.prompt, true);
      break;
    case 'listening':
      // the road's listening items have no line; an older one's hint may be either language
      add(['prompt'], p.prompt, true);
      break;
    case 'match_pairs':
      if (Array.isArray(p.pairs)) p.pairs.forEach((pair, i) => add(['pairs', i, 'right'], fields(pair).right));
      break;
    case 'conversation':
      if (Array.isArray(p.lines)) p.lines.forEach((line, i) => add(['lines', i, 'en'], fields(line).en));
      if (typeof p.prompt === 'string' && conversationAsksInEnglish(p.prompt)) {
        add(['prompt'], p.prompt);
        list('options');
      }
      break;
    case 'speaking':
      add(['meaning'], p.meaning);
      break;
  }
  // a missing-word line is Kurdish around its gap, whatever else the item is
  return out.filter((t) => !(t.path[0] === 'prompt' && t.text.includes(GAP)));
}

/** A copy of `value` with the text at `path` replaced; the stored payload is never changed. */
function setAt(value: unknown, path: PayloadPath, next: unknown): unknown {
  if (path.length === 0) return next;
  const [head, ...rest] = path;
  if (Array.isArray(value)) {
    const copy = [...value];
    copy[head as number] = setAt(copy[head as number], rest, next);
    return copy;
  }
  const copy = { ...fields(value) };
  copy[head as string] = setAt(copy[head as string], rest, next);
  return copy;
}

/** An exercise as a learner meets it, and the language its meanings are in. */
export interface ShownExercise {
  payload: unknown;
  /** English where the item stays English: an English learner, a Soranî course's item, a to-English item not yet translated */
  meaningLang: LessonLang;
}

/**
 * An exercise in the learner's lesson language: each English text (`englishTexts`) replaced by its translation, so
 * delivery, grading and the results screen all work on the same item. The structure never changes (the same options in
 * the same order, the same pairs), so a session's shuffle and a submitted answer mean the same thing in any language.
 * A Soranî course's items stay English, since their Kurdish and its meanings are told apart by script.
 */
export function exerciseIn(lang: LessonLang, type: ExerciseType, payload: unknown, dialect: string | null | undefined): ShownExercise {
  if (lang === 'en' || varietyOf(dialect) === 'sorani' || !lessonCatalogue(lang)) return { payload, meaningLang: 'en' };
  const catalogue = lessonCatalogue(lang)!;
  const texts = englishTexts(type, payload);
  let out = payload;
  for (const t of texts) {
    if (t.kind === 'answers') {
      const answers = catalogue.answers.get(keyOf(t.text));
      // until its translators reach it, a to-English item stays English whole, asked and graded as it always was
      if (!answers || answers.length === 0) {
        missing(lang, 'answers', t.text);
        return { payload, meaningLang: 'en' };
      }
      out = setAt(out, t.path, [...answers]);
    } else if (t.maybe) {
      const found = catalogue.strings.get(keyOf(t.text));
      if (found !== undefined && found.trim() !== '') out = setAt(out, t.path, found);
    } else {
      out = setAt(out, t.path, translated(lang, t.text));
    }
  }
  return { payload: out, meaningLang: lang };
}

/** An answer graded as the learner was asked it: the item in their language, a typed meaning by its language’s rules. */
export function checkAnswerIn(lang: LessonLang, type: ExerciseType, payload: unknown, answer: unknown, seed: string, dialect: string | null | undefined): CheckResult {
  const shown = exerciseIn(lang, type, payload, dialect);
  return checkAnswer(type, shown.payload, answer, seed, shown.meaningLang);
}

/** What grading needs of an item as the learner is asked it (`checkAnswerIn` grades with the same), for a downloaded lesson. */
export function answerCheckIn(lang: LessonLang, type: ExerciseType, payload: unknown, seed: string, dialect: string | null | undefined): AnswerCheck {
  const shown = exerciseIn(lang, type, payload, dialect);
  return answerCheckOf(type, shown.payload, seed, shown.meaningLang);
}

/** A missed item's question and right answer for the results screen, in the learner's language. */
export function revealExerciseIn(lang: LessonLang, type: ExerciseType, payload: unknown, dialect: string | null | undefined): { prompt?: string; correction?: string } {
  return revealExercise(type, exerciseIn(lang, type, payload, dialect).payload);
}

/** SQL for a user's lesson language from `users` under `alias`, read beside what a query already reads. */
export const lessonLangColumns = (alias: string): string => `${alias}.lesson_locale AS lesson_locale, ${alias}.locale AS app_locale`;

/** The language a learner's lessons are shown in, from those columns: English until one is chosen or the app's comes in it. */
export function learnerLang(row: { lesson_locale?: string | null; app_locale?: string | null } | undefined): LessonLang {
  return shownLang(resolveLessonLang(row?.lesson_locale, row?.app_locale) ?? 'en');
}

/**
 * The language a learner's titles are shown in, from the same columns. The Kurmancî app has a lesson language besides its
 * own, which explains the lessons; their titles belong to the app, so they are in Kurmancî.
 */
export function titleLang(row: { lesson_locale?: string | null; app_locale?: string | null } | undefined): TitleLang {
  return row?.app_locale === 'ku' ? 'ku' : learnerLang(row);
}

const langsOf = async (db: Pick<pg.Pool, 'query'>, userId: string): Promise<{ lesson_locale: string | null; app_locale: string | null } | undefined> =>
  (await db.query<{ lesson_locale: string | null; app_locale: string | null }>(`SELECT ${lessonLangColumns('u')} FROM users u WHERE u.id = $1`, [userId])).rows[0];

/** `learnerLang`, read on its own where nothing else reads the user. */
export const learnerLangOf = async (db: Pick<pg.Pool, 'query'>, userId: string): Promise<LessonLang> => learnerLang(await langsOf(db, userId));

/** `titleLang`, read on its own where nothing else reads the user. */
export const titleLangOf = async (db: Pick<pg.Pool, 'query'>, userId: string): Promise<TitleLang> => titleLang(await langsOf(db, userId));

/** The language a session was last shown in, which its answers are graded in: English for a session from before there was a choice. */
export function sessionLang(stored: string | null | undefined): LessonLang {
  return isLessonLang(stored) ? stored : 'en';
}

/**
 * For each catalogue there is, how many of a lesson's English texts it has no translation for: its title and each
 * exercise's (`englishTexts`). An editor who changes the English changes the key, so the admin's lesson editor says so.
 */
export function untranslatedTexts(titleEn: string, exercises: ReadonlyArray<{ type: ExerciseType; payload: unknown }>): Array<{ lang: LessonLang; texts: number }> {
  const out: Array<{ lang: LessonLang; texts: number }> = [];
  for (const catalogue of catalogues().values()) {
    const has = (en: string): boolean => (catalogue.strings.get(keyOf(en)) ?? '').trim() !== '';
    const texts = new Set<string>();
    if (titleEn.trim() !== '' && !has(titleEn)) texts.add(`s:${titleEn}`);
    for (const ex of exercises) {
      for (const t of englishTexts(ex.type, ex.payload)) {
        if (t.maybe) continue;
        if (t.kind === 'answers' ? (catalogue.answers.get(keyOf(t.text)) ?? []).length === 0 : !has(t.text)) texts.add(`${t.kind}:${t.text}`);
      }
    }
    if (texts.size > 0) out.push({ lang: catalogue.locale, texts: texts.size });
  }
  return out;
}
