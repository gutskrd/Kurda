/**
 * The book's own English, listed for its translators, and the check of each language's book catalogue (editions.ts)
 * against it. The book's own words are every English text it prints that the course's unit files do not have, which the
 * course's catalogues translate already: its labels and prose (wording.ts, prose.ts), each chapter's opening paragraph
 * and each lesson's scene as the book tells them, a few words on each of the road's people, the meanings on the
 * reference page, and the meanings of the plan's new words where the lessons word them otherwise. Each comes with where
 * it prints, the Kurdish and the names it quotes, and for a label how much room it has. A chapter's story is translated
 * in the story file itself (content/stories/road.json), paragraph for paragraph.
 *
 * A language is checked once its book catalogue has a translation in it: every book string translated (by the book's
 * catalogue, or by the course's where the course has the same English), its Kurdish and names kept letter for letter,
 * its `**` marks and `{names}` kept, a label within its room, nothing left that the book no longer prints; and every
 * story of the road's chapters translated with its words and questions. Arabic and Soranî may write a name in their own
 * script instead (`NAMES_IN_SCRIPT`), set apart with `**` where the English sets it apart.
 */
import { nameForms, nameFromScript } from '@kurda/shared';
import { BOOK_STRINGS, markedPieces, markedText, textKey, type BookStringName } from './wording.js';
import { AUTHOR, FRIENDS, LETTER } from './prose.js';
import { isCastEntry, roadBookChapters, type BookPlan, type BookStory } from './road-book.js';
import { readRoadBookSources, type RoadBookSources } from './sources.js';
import { BOOK_I18N_DIR, readBookCatalogues, type BookCatalogue } from './editions.js';
import { englishTexts, readLessonCatalogues, type LessonCatalogue } from '../content/lesson-i18n.js';
import { ENGLISH_WORDS } from '../content/item-words.js';
import type { RoadProblem } from '../content/road-check.js';
import type { ExerciseType } from '../content/repository.js';

/** One English text of the book's own, as its translators are given it. */
export interface BookSourceString {
  /** a short name for where it is: a label's name, `letter 2`, `u01s1l1 scene`, `u01 opening`, `Nazê`, `u01s1l1 sêv` */
  id: string;
  en: string;
  /** where it prints */
  where: string;
  kind: 'page' | 'prose' | 'chapter' | 'scene' | 'person' | 'meaning';
  /** the chapter it belongs to, where it belongs to one */
  chapter?: number;
  /** the Kurdish it quotes and the names it uses: kept letter for letter in every translation */
  keep: string[];
  /** for a label or a heading, roughly how many characters fit */
  max?: number;
}

type Fields = Record<string, unknown>;
const fields = (v: unknown): Fields => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : {});
const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

/** Every English text of the course's unit files, which the course's catalogues translate: titles, grammar notes, and each exercise's English (`englishTexts`). */
export function courseEnglish(docs: ReadonlyMap<number, unknown>): Set<string> {
  const out = new Set<string>();
  const add = (v: unknown): void => {
    const t = text(v);
    if (t) out.add(textKey(t));
  };
  for (const doc of docs.values()) {
    add(fields(fields(doc).course).titleEn);
    for (const unit of items(fields(doc).units)) {
      add(fields(unit).titleEn);
      for (const skill of items(fields(unit).skills)) {
        add(fields(skill).titleEn);
        add(fields(skill).grammarMd);
        for (const lesson of items(fields(skill).lessons)) {
          add(fields(lesson).titleEn);
          for (const e of items(fields(lesson).exercises)) for (const t of englishTexts(fields(e).type as ExerciseType, fields(e).payload)) if (!t.maybe) add(t.text);
        }
      }
    }
  }
  return out;
}

/** A word with a letter only Kurmanji writes, as a whole word: kept in any language. */
const KURDISH_WORD = /\p{L}*[çêîşûÇÊÎŞÛ]\p{L}*/gu;
const QUOTED = /“([^”]+)”/g;

/** The names of the road, people and places alike, with the other forms they are written in. */
export function roadNames(plan: BookPlan): string[] {
  return [...new Set((plan.names ?? []).flatMap((n) => [n.name, ...(n.forms ?? [])]))];
}

/**
 * What of an English text is Kurdish or a name, which a translation keeps as it is: the pieces it sets apart with `**`,
 * every word with a letter only Kurmanji writes, what it quotes in Kurmanji (a quotation whose words are all the
 * course's), and the road's names it uses.
 */
export function keptIn(en: string, names: readonly string[], kurdish: ReadonlySet<string>): string[] {
  const kept = new Set<string>(markedPieces(en));
  for (const m of en.matchAll(KURDISH_WORD)) kept.add(m[0]);
  for (const m of en.matchAll(QUOTED)) {
    const said = m[1]!.trim().replace(/[,.!?…]+$/u, '');
    const words = said.toLocaleLowerCase('ku').match(/\p{L}+/gu) ?? [];
    if (words.length > 0 && words.every((w) => kurdish.has(w))) kept.add(said);
  }
  for (const name of names) if (new RegExp(`(^|[^\\p{L}])${name}($|[^\\p{L}])`, 'u').test(en)) kept.add(name);
  return outermost(kept);
}

/** Whether `piece` stands in `text` as words of its own, not inside a longer word. */
const wordIn = (text: string, piece: string): boolean => new RegExp(`(^|[^\\p{L}])${piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(text);

/**
 * Whether a Kurdish word that is also an everyday English word (be, an, me) stands in an English text as Kurdish: in a
 * quotation of Kurdish or in italics, or beside another Kurdish word (“Rojbûna te pîroz be! Happy birthday!”). In an
 * English clause (“may your road be open”) it is English, and a translation need not keep it.
 */
export function standsAsKurdish(en: string, word: string, kurdish: ReadonlySet<string>): boolean {
  const key = (w: string): string => w.toLocaleLowerCase('ku');
  const isKurdish = (w: string | undefined): boolean => w !== undefined && (/[çêîşû]/u.test(key(w)) || (kurdish.has(key(w)) && !ENGLISH_WORDS.has(key(w))));
  const stretches = [...en.matchAll(/“([^”]+)”|\*([^*]+)\*/g)].map((m) => ({ from: m.index, to: m.index + m[0].length, words: (m[1] ?? m[2])!.match(/\p{L}+/gu) ?? [] }));
  const words = [...en.matchAll(/\p{L}+/gu)];
  return words.some((m, i) => {
    if (key(m[0]) !== key(word)) return false;
    const inside = stretches.find((s) => m.index >= s.from && m.index < s.to);
    // a quotation is Kurdish when all its words are; italics set Kurdish apart whatever they hold
    if (inside && (en[inside.from] === '*' || inside.words.every((w) => kurdish.has(key(w))))) return true;
    return isKurdish(words[i - 1]?.[0]) || isKurdish(words[i + 1]?.[0]);
  });
}

/** The pieces not inside another of them: a word kept inside a quotation kept is kept with it. */
const outermost = (pieces: Iterable<string>): string[] => {
  const all = [...new Set(pieces)];
  return all.filter((k) => !all.some((other) => other !== k && wordIn(other, k)));
};

/**
 * Whether a translation keeps a piece: as it is written, and a single letter as a word of its own. Its first letter may
 * be a capital or not, as a language that capitalises its nouns writes them (Tenûr, Govend); the rest stays exact. In
 * Arabic and Soranî (`lang`) a name may be written in the language's script instead, and Soranî, being Kurdish, may
 * write a Kurdish word the English keeps in its own letters.
 */
export function keeps(translation: string, piece: string, lang?: string): boolean {
  const said = textKey(translation);
  const k = textKey(piece);
  const first = k.charAt(0);
  const ways = new Set([k, first.toLocaleUpperCase('ku') + k.slice(1), first.toLocaleLowerCase('ku') + k.slice(1)]);
  if ([...ways].some((way) => ([...way].length === 1 ? wordIn(said, way) : said.includes(way)))) return true;
  if (lang === 'ckb' && SORANI_SPELLINGS[k] !== undefined && said.includes(textKey(SORANI_SPELLINGS[k]))) return true;
  return nameForms(k, lang).some((form) => form !== k && said.includes(textKey(form)));
}

/** Kurdish words the English keeps as they are, as Soranî spells them. */
const SORANI_SPELLINGS: Readonly<Record<string, string>> = { tenûr: 'تەنوور', dengbêj: 'دەنگبێژ', Kurmancî: 'کورمانجی' };

/** The pieces a text sets apart with `**`, a name written in the language's script read as the name it is. */
export const markedNames = (text: string, lang?: string): string[] => markedPieces(text).map((piece) => nameFromScript(piece, lang) ?? piece);

/** Every Kurdish word the course's lines and words have, as quotations are told by. */
function kurdishWords(sources: RoadBookSources): Set<string> {
  const out = new Set<string>();
  const add = (t: string | null | undefined): void => {
    for (const w of (t ?? '').toLocaleLowerCase('ku').match(/\p{L}+/gu) ?? []) out.add(w);
  };
  const chapters = roadBookChapters(sources.plan, sources.docs, sources.stories, [...sources.docs.keys()]);
  for (const c of chapters) {
    add(c.titleKu);
    for (const p of c.parts) {
      add(p.titleKu);
      for (const l of p.lessons) {
        add(l.titleKu);
        add(l.say);
        for (const w of l.words) add(w.ku);
        for (const s of l.sentences) add(s.ku);
        for (const d of l.dialogue?.lines ?? []) add(d.text);
      }
    }
    for (const line of c.practice.alone) add(line.ku);
  }
  for (const unit of sources.plan.units) for (const skill of unit.skills) for (const lesson of skill.lessons) for (const w of lesson.new) add(w.ku);
  return out;
}

/**
 * The book's own English: every text it prints that the course does not, each once, in the order the book prints it
 * (its pages' words and prose first, then chapter by chapter), with where it prints and what of it is kept.
 */
export function bookSourceStrings(sources: RoadBookSources, course: ReadonlySet<string>): BookSourceString[] {
  const names = roadNames(sources.plan);
  const kurdish = kurdishWords(sources);
  const out = new Map<string, BookSourceString>();
  const add = (entry: Omit<BookSourceString, 'keep'> & { keep?: readonly string[] }): void => {
    const key = textKey(entry.en);
    if (entry.en.trim() === '' || course.has(key)) return;
    const seen = out.get(key);
    if (seen) {
      seen.where = `${seen.where}; also ${entry.where}`;
      return;
    }
    out.set(key, { ...entry, keep: outermost([...keptIn(entry.en, names, kurdish), ...(entry.keep ?? [])]) });
  };

  for (const name of Object.keys(BOOK_STRINGS) as BookStringName[]) {
    const s = BOOK_STRINGS[name] as { en: string; where: string; max?: number; kurdish?: readonly string[] };
    add({ id: name, en: s.en, where: s.where, kind: 'page', ...(s.max ? { max: s.max } : {}), ...(s.kurdish ? { keep: s.kurdish } : {}) });
  }
  LETTER.forEach((spans, i) =>
    add({ id: `letter ${i + 1}`, en: markedText(spans), where: `Hamo’s letter, paragraph ${i + 1}; the names between ** are set in the semi-bold`, kind: 'prose' }),
  );
  for (const [who, about] of Object.entries(FRIENDS)) add({ id: `friend ${who}`, en: about, where: `the people pages: who ${who[0]!.toUpperCase()}${who.slice(1)} is`, kind: 'prose' });
  AUTHOR.paragraphs.forEach((p, i) => add({ id: `author ${i + 1}`, en: p, where: `the author’s note, paragraph ${i + 1}, in the author’s own words; the name is not translated`, kind: 'prose' }));

  // the reference page's meanings, each of a Kurdish word the page lists beside it
  for (const m of sources.extras.months) add({ id: `month ${m.ku}`, en: m.en, where: `the reference page, the twelve months: what ${m.ku} is called`, kind: 'meaning', max: 22 });
  for (const w of sources.extras.littleWords) {
    add({ id: `little word ${w.ku}`, en: w.en, where: `the reference page, the little words box: the meaning of ${w.ku}, beside it in two short lines at most`, kind: 'meaning', max: 40 });
  }
  for (const who of (sources.plan.names ?? []).filter(isCastEntry)) {
    add({ id: who.name, en: who.en, where: `the people pages, small under the name ${who.name}: three short lines at most`, kind: 'person', max: 90 });
  }
  const chapters = roadBookChapters(sources.plan, sources.docs, sources.stories, [...sources.docs.keys()]);
  for (const c of chapters) {
    const at = `u${String(c.number).padStart(2, '0')}`;
    add({ id: `${at} opening`, en: c.summary, where: `chapter ${c.number} (${c.titleKu}), its opening page: the paragraph under the chapter’s name`, kind: 'chapter', chapter: c.number });
    for (const p of c.parts) {
      for (const l of p.lessons) {
        add({
          id: `${l.key} scene`,
          en: l.beat,
          where: `chapter ${c.number}, lesson ${l.key} (${l.titleKu}): the scene told beside the lesson’s drawing, in three short lines (about 240 characters)`,
          kind: 'scene',
          chapter: c.number,
          max: 260,
        });
        for (const w of l.words) {
          // a meaning that names the word's own forms (“are (with tu: î after a consonant, yî after a vowel)”) keeps them,
          // but not an everyday English word the meaning uses as English (“may your road be open”)
          const forms = w.ku
            .split(/[\s/,;()…!?.]+/u)
            .filter((f) => f.length > 1 && wordIn(w.en, f) && (!ENGLISH_WORDS.has(f.toLocaleLowerCase('ku')) || standsAsKurdish(w.en, f, kurdish)));
          add({ id: `${l.key} ${w.ku}`, en: w.en, where: `chapter ${c.number}, lesson ${l.key}: the meaning of the new word ${w.ku} on its card and in the word list`, kind: 'meaning', chapter: c.number, keep: forms });
        }
      }
    }
  }
  return [...out.values()];
}

/** The text of a translation of the English `en`: the book's catalogue's, else the course's for the same English. */
function translationOf(en: string, book: BookCatalogue, course: LessonCatalogue | null): string | null {
  const key = textKey(en);
  const found = book.strings.get(key) ?? course?.strings.get(key);
  return found !== undefined && found.trim() !== '' ? found : null;
}

const PARAGRAPH = /\n\s*\n/;
const placeholders = (t: string): string[] => [...t.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
/** How long a text runs once printed: its marks gone, and each `{name}` filled with a figure or two. */
export const printedLength = (t: string): number => [...t.replaceAll('**', '').replace(/\{\w+\}/g, '12')].length;
const short = (t: string): string => (t.length > 90 ? `${t.slice(0, 88)}…` : t);
const storyOf = (stories: readonly BookStory[], chapter: number): BookStory | undefined => stories.find((s) => s.slug.startsWith(`road-${String(chapter).padStart(2, '0')}-`));

/** Every problem with one language's book catalogue, against the book's own English and the chapters' stories. */
export function checkBookCatalogue(
  book: BookCatalogue,
  course: LessonCatalogue | null,
  strings: readonly BookSourceString[],
  stories: readonly BookStory[],
  chapters: readonly number[],
  names: readonly string[] = [],
): RoadProblem[] {
  const lang = book.locale;
  const problems: RoadProblem[] = [];
  const add = (s: Pick<BookSourceString, 'id' | 'chapter'>, message: string, where = 'book'): void => {
    problems.push({ lesson: where, ...(s.chapter === undefined ? {} : { unit: s.chapter }), field: s.id, message: `${lang}: ${message}` });
  };
  for (const s of strings) {
    const t = translationOf(s.en, book, course);
    if (t === null) {
      add(s, `no translation of “${short(s.en)}”`);
      continue;
    }
    for (const k of s.keep) if (!keeps(t, k, lang)) add(s, `the translation drops “${k}”, which stays as it is`);
    if (markedPieces(s.en).sort().join('\u0000') !== markedNames(t, lang).sort().join('\u0000')) add(s, 'the translation does not set apart with ** what the English does');
    if (placeholders(s.en).join() !== placeholders(t).join()) add(s, `the translation must keep ${placeholders(s.en).join(', ') || 'no {name}'} as written`);
    if (s.max !== undefined && printedLength(t) > s.max) add(s, `“${short(t)}” is longer than the ${s.max} characters its place holds`);
  }
  const printed = new Set(strings.map((s) => textKey(s.en)));
  for (const en of book.strings.keys()) if (!printed.has(en)) add({ id: 'catalogue' }, `“${short(en)}” is not printed by the book: its English has changed or gone`);

  for (const n of chapters) {
    const story = storyOf(stories, n);
    if (!story) continue;
    const at = { id: story.slug, chapter: n };
    const english = (story.translations?.en ?? '').split(PARAGRAPH).filter((p) => p.trim() !== '');
    const told = story.translations?.[lang];
    if (english.length > 0) {
      if (!told || told.trim() === '') add(at, 'the story has no translation in its file', 'story');
      else {
        const paragraphs = told.split(PARAGRAPH).filter((p) => p.trim() !== '');
        if (paragraphs.length !== english.length) add(at, `the story’s translation has ${paragraphs.length} paragraphs, and the Kurdish ${english.length}`, 'story');
        const whole = english.join('\n');
        for (const name of names) {
          if (new RegExp(`(^|[^\\p{L}])${name}($|[^\\p{L}])`, 'u').test(whole) && !nameForms(name, lang).some((form) => told.includes(form))) add(at, `the story’s translation drops the name “${name}”`, 'story');
        }
      }
    }
    for (const g of story.glossary ?? []) if (text(g.meanings.en) && !text(g.meanings[lang])) add(at, `no meaning of the story’s word “${g.term}”`, 'story');
    (story.questions ?? []).forEach((q, i) => {
      if (text(q.promptEn) && !text(q.translations?.[lang]?.prompt)) add(at, `no translation of question ${i + 1}, “${short(q.promptEn!)}”`, 'story');
    });
  }
  return problems;
}

/** The languages whose book catalogue has a translation in it: those the check holds to the whole book. */
export function begunBookCatalogues(dir: URL = BOOK_I18N_DIR): BookCatalogue[] {
  return [...readBookCatalogues(dir).values()].filter((c) => c.strings.size > 0);
}

/**
 * Every begun book catalogue, checked; none begun is no problem (each such edition prints in English), and a file that
 * does not read is one.
 */
export function checkBookCatalogues(dir: URL = BOOK_I18N_DIR, sources: RoadBookSources = readRoadBookSources()): RoadProblem[] {
  let begun: BookCatalogue[];
  try {
    begun = begunBookCatalogues(dir);
  } catch (err) {
    return [{ lesson: 'book', message: (err as Error).message }];
  }
  if (begun.length === 0) return [];
  const strings = bookSourceStrings(sources, courseEnglish(sources.docs));
  const courses = readLessonCatalogues();
  const names = roadNames(sources.plan);
  return begun.flatMap((c) => checkBookCatalogue(c, courses.get(c.locale) ?? null, strings, sources.stories, [...sources.docs.keys()], names));
}
