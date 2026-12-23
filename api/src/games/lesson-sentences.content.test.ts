/**
 * The sentences Build a Sentence takes from the Kurmancî road, read from the unit files: each asks for its whole
 * meaning, and in every language a learner may read it in.
 */
import { describe, expect, it } from 'vitest';
import { LESSON_LANGS } from '@kurda/shared';
import { ROAD_I18N_DIR, useLessonCatalogues } from '../content/lesson-i18n.js';
import { roadUnitDocs } from '../content/road-i18n-check.js';
import { sentencesOf, type LessonSentence } from './sources.js';

useLessonCatalogues({ from: ROAD_I18N_DIR });

/** Every exercise in a unit file, wherever its lessons keep it. */
function* exercises(node: unknown): Generator<{ type: string; payload: unknown }> {
  if (Array.isArray(node)) for (const child of node) yield* exercises(child);
  else if (node !== null && typeof node === 'object') {
    const { type, payload } = node as { type?: unknown; payload?: unknown };
    if (typeof type === 'string' && payload !== undefined) yield { type, payload };
    for (const child of Object.values(node)) yield* exercises(child);
  }
}

const sentences: LessonSentence[] = [...exercises([...roadUnitDocs().values()])].flatMap((e) => sentencesOf({ id: 'road', ...e }, 'kmr'));
const colons = (text: string): number => text.split(':').length - 1;

describe('the road’s sentences for Build a Sentence', () => {
  it('has hundreds of them', () => {
    expect(new Set(sentences.map((s) => s.key)).size).toBeGreaterThan(500);
  });

  it('asks for the whole sentence, never the part after its colon', () => {
    const cut = sentences.filter((s) => colons(s.ku) > colons(s.meaning.en));
    expect(cut.map((s) => `${s.ku} = ${s.meaning.en}`)).toEqual([]);
  });

  it('says what each means in every language', () => {
    const missing = sentences.flatMap((s) => LESSON_LANGS.filter((lang) => !s.meaning[lang]).map((lang) => `${lang}: ${s.meaning.en}`));
    expect([...new Set(missing)]).toEqual([]);
  });
});
