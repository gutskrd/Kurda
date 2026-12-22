/**
 * The check for the road's translation catalogues (lesson-i18n.ts): for each catalogue there is, every English text a
 * learner reads in the unit files has a translation, as does every to-English item's answers and every word form of the
 * road's word list; the choices of one exercise stay different from each other once translated; and a grammar note's
 * Kurdish examples are kept, as are a tip's cards (`tipShape`). One English meaning may stand for two Kurdish words only where they
 * are synonyms (`sharedMeanings`). Each problem names its language, unit, lesson, exercise and field, as road-check.ts does.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parseTip, type TipCard } from '@kurda/shared';
import { ROAD_DIR, type RoadProblem } from './road-check.js';
import { englishTexts, readLessonCatalogues, ROAD_I18N_DIR, type LessonCatalogue } from './lesson-i18n.js';
import { ROAD_GLOSSARY_FILE, glossaryKey } from './road-glossary.js';
import type { ExerciseType } from './repository.js';

type Fields = Record<string, unknown>;
const fields = (v: unknown): Fields => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : {});
const items = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

/** A choice as two are told apart on screen and by grading: letters and spacing, not case or punctuation around them. */
const choiceKey = (s: string): string => s.normalize('NFC').toLowerCase().replace(/[.!?,;:"'“”‘’«»¿¡…]/g, '').replace(/\s+/g, ' ').trim();

/**
 * The Kurdish a grammar note shows as examples: everything in bold or italics, which the road's notes keep for Kurdish
 * ("**Ez sêvê dixwim.**", "*-ê*"). A translation keeps each one as written.
 */
export function grammarExamples(md: string): string[] {
  return [...md.matchAll(/\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*/g)].map((m) => (m[1] ?? m[2])!.trim()).filter(Boolean);
}

/**
 * Whether a bold or italic stretch of a grammar note is Kurdish rather than English stress ("the **thing done**"): it
 * has a Kurdish letter, or a word of the road's list, or is only an ending ("-ê").
 */
export function isKurdishExample(span: string, forms: ReadonlySet<string>): boolean {
  const words = span.normalize('NFC').toLowerCase().match(/[\p{L}’']+/gu) ?? [];
  return words.length === 0 || /^[-–]/.test(span.trim()) || words.some((w) => /[êîûçş]/.test(w) || forms.has(w));
}

/** What of a tip's cards a translation keeps: who says each, and each example's Kurdish, marks and all. */
export function tipShape(cards: readonly TipCard[]): string {
  return cards.map((c) => `${c.who}: ${c.examples.map((e) => e.kurdish.map((s) => (s.mark ? `==${s.text}==` : s.text)).join('')).join(' | ')}`).join('\n');
}

/** The road's unit documents by number, as written. */
export function roadUnitDocs(dir: URL = ROAD_DIR): Map<number, unknown> {
  const out = new Map<number, unknown>();
  if (!existsSync(dir)) return out;
  for (const file of readdirSync(dir).filter((f) => /^unit-\d{2}\.json$/.test(f)).sort()) {
    out.set(Number(file.slice(5, 7)), JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
  }
  return out;
}

/** The word forms of the road's list, as written there. */
export function roadGlossaryForms(file: URL = ROAD_GLOSSARY_FILE): string[] {
  if (!existsSync(file)) return [];
  return Object.keys(fields(fields(JSON.parse(readFileSync(file, 'utf8'))).words));
}

/** Every problem with one language's catalogue against the unit files and the word list. */
export function checkRoadCatalogue(catalogue: LessonCatalogue, docs: ReadonlyMap<number, unknown>, glossaryForms: readonly string[]): RoadProblem[] {
  const kurdishForms = new Set(glossaryForms.map((f) => f.normalize('NFC').toLowerCase()));
  const lang = catalogue.locale;
  const problems: RoadProblem[] = [];
  const reported = new Set<string>();
  const add = (where: Omit<RoadProblem, 'message'>, message: string): void => {
    problems.push({ ...where, message: `${lang}: ${message}` });
  };
  const has = (en: string): string | null => {
    const found = catalogue.strings.get(en.normalize('NFC'));
    return found !== undefined && found.trim() !== '' ? found : null;
  };
  /** A text every learner reads, said missing once per text however often the units use it. */
  const need = (where: Omit<RoadProblem, 'message'>, en: string): string | null => {
    const found = has(en);
    if (found === null && !reported.has(`s:${en}`)) {
      reported.add(`s:${en}`);
      add(where, `no translation of “${en}”`);
    }
    return found;
  };

  for (const [unit, doc] of docs) {
    const d = fields(doc);
    const course = text(fields(d.course).titleEn);
    if (course) need({ unit, field: 'course.titleEn' }, course);
    items(d.units).forEach((u, ui) => {
      const uf = `units[${ui}]`;
      const unitTitle = text(fields(u).titleEn);
      if (unitTitle) need({ unit, field: `${uf}.titleEn` }, unitTitle);
      items(fields(u).skills).forEach((s, si) => {
        const sf = `${uf}.skills[${si}]`;
        const skill = fields(s);
        const skillTitle = text(skill.titleEn);
        if (skillTitle) need({ unit, field: `${sf}.titleEn` }, skillTitle);
        const md = text(skill.grammarMd);
        if (md) {
          const note = need({ unit, field: `${sf}.grammarMd` }, md);
          if (note !== null) {
            const kept = note.normalize('NFC');
            for (const example of grammarExamples(md).filter((e) => isKurdishExample(e, kurdishForms))) {
              if (!kept.includes(example.normalize('NFC'))) add({ unit, field: `${sf}.grammarMd` }, `the grammar note’s translation drops the Kurdish example “${example}”`);
            }
            // a tip told by the characters stays their cards: the same speakers in turn, over the same examples
            const tip = parseTip(md);
            if (tip) {
              const told = parseTip(note);
              if (!told) add({ unit, field: `${sf}.grammarMd` }, 'the tip’s translation is no longer the characters’ cards');
              else if (tipShape(told) !== tipShape(tip)) add({ unit, field: `${sf}.grammarMd` }, 'the tip’s translation changes who says a card or the Kurdish under it');
            }
          }
        }
        items(skill.lessons).forEach((l) => {
          const lesson = fields(l);
          const key = text(lesson.key) ?? undefined;
          const lessonTitle = text(lesson.titleEn);
          if (lessonTitle) need({ unit, lesson: key, field: 'titleEn' }, lessonTitle);
          items(lesson.exercises).forEach((e, ei) => {
            const ex = fields(e);
            const exercise = typeof ex.position === 'number' ? ex.position : ei + 1;
            const at = { unit, lesson: key, exercise };
            const shown = new Map<string, string>();
            for (const t of englishTexts(ex.type as ExerciseType, ex.payload)) {
              if (t.maybe) continue;
              const field = `payload.${t.path.map((p) => (typeof p === 'number' ? `[${p}]` : p)).join('.').replace(/\.\[/g, '[')}`;
              if (t.kind === 'answers') {
                const answers = catalogue.answers.get(t.text.normalize('NFC')) ?? [];
                if (answers.length === 0 && !reported.has(`a:${t.text}`)) {
                  reported.add(`a:${t.text}`);
                  add({ ...at, field }, `no answers for the meaning “${t.text}”`);
                }
                continue;
              }
              const found = need({ ...at, field }, t.text);
              if (found !== null) shown.set(field, found);
            }
            // the choices a learner tells apart: an item's options, and a match's meanings
            const groups = [/^payload\.options\[/, /^payload\.pairs\[\d+\]\.right$/];
            for (const group of groups) {
              const seen = new Map<string, string>();
              for (const [field, value] of shown) {
                if (!group.test(field)) continue;
                const k = choiceKey(value);
                const before = seen.get(k);
                if (before !== undefined) add({ ...at, field }, `“${value}” is the same choice as ${before} once translated: the learner cannot tell them apart`);
                else seen.set(k, field);
              }
            }
          });
        });
      });
    });
  }

  for (const form of glossaryForms) {
    const meanings = catalogue.glossary.get(glossaryKey(form)) ?? [];
    if (meanings.length === 0) add({ lesson: 'glossary', field: form }, `no meaning for the word form “${form}”`);
  }
  return problems;
}

/** English meanings the road rightly gives to more than one Kurdish word, which mean the same in every language. */
const SYNONYMS: ReadonlySet<string> = new Set(['Thank you!', 'because', 'celebration', 'if', 'love', 'not']);

/**
 * Every word meaning given to two Kurdish words that are not synonyms. A translation is found by its English, so "spring" for both
 * *kanî* and *bihar* would show one of them wrong in every other language.
 */
export function sharedMeanings(docs: ReadonlyMap<number, unknown>): RoadProblem[] {
  const problems: RoadProblem[] = [];
  const firstWord = new Map<string, string>();
  for (const [unit, doc] of docs) {
    const lessons = items(fields(doc).units).flatMap((u) => items(fields(u).skills)).flatMap((s) => items(fields(s).lessons));
    for (const lesson of lessons.map(fields)) {
      for (const ex of items(lesson.exercises).map(fields)) {
        const payload = fields(ex.payload);
        const words = [
          ...items(payload.new).map((w, i) => ({ ku: text(fields(w).ku), en: text(fields(w).en), field: `payload.new[${i}].en` })),
          ...items(payload.pairs).map((p, i) => ({ ku: text(fields(p).left), en: text(fields(p).right), field: `payload.pairs[${i}].right` })),
        ];
        for (const { ku, en, field } of words) {
          if (!ku || !en || SYNONYMS.has(en)) continue;
          const first = firstWord.get(en);
          if (first === undefined) firstWord.set(en, ku);
          else if (choiceKey(first) !== choiceKey(ku)) {
            problems.push({ unit, lesson: text(lesson.key) ?? undefined, exercise: Number(ex.position), field, message: `“${en}” is the meaning of both “${first}” and “${ku}”: say each apart` });
          }
        }
      }
    }
  }
  return problems;
}

/** Every catalogue there is, checked; none yet is no problem, and a file that does not read is one. */
export function checkRoadCatalogues(dir: URL = ROAD_I18N_DIR): RoadProblem[] {
  let catalogues: Map<string, LessonCatalogue>;
  try {
    catalogues = readLessonCatalogues(dir);
  } catch (err) {
    return [{ lesson: 'catalogue', message: (err as Error).message }];
  }
  if (catalogues.size === 0) return [];
  const docs = roadUnitDocs();
  const forms = roadGlossaryForms();
  return [...sharedMeanings(docs), ...[...catalogues.values()].flatMap((c) => checkRoadCatalogue(c, docs, forms))];
}
