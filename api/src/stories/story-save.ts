/**
 * Storing a story: its content and whole question bank written in one place, so the admin routes, the importer and the
 * starter seeding keep the word count, length, recording keys and dictionary links in step with the text; and the
 * Postgres refusals a save can meet.
 */
import { letterKey, type StoryDialect, type StoryGlossEntry } from '@kurda/shared';
import type { StoryDraft, StoryOrigin } from './admin-types.js';
import { dictionaryDialectsOf, storyTextFacts, type Executor } from './service.js';

export const PG_UNIQUE_VIOLATION = '23505';
export const PG_FOREIGN_KEY_VIOLATION = '23503';

export function pgCode(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined;
}

/**
 * The glossary with each term linked to its dictionary entry when it is a headword in the story's variety: normalised
 * like headwords (letters only, case folded; `letterKey`) and matched exactly, so "sêv" does not link to "sev". Several
 * entries for one headword take the first by spelling. Unmatched terms keep no link.
 */
export async function matchGlossary(db: Executor, dialect: StoryDialect, glossary: readonly StoryGlossEntry[]): Promise<StoryGlossEntry[]> {
  const keys = glossary.map((g) => letterKey(g.term));
  const wanted = [...new Set(keys.filter((k) => k !== ''))];
  const byKey = new Map<string, string>();
  if (wanted.length > 0) {
    const res = await db.query<{ id: string; headword_normalized: string }>(
      `SELECT id, headword_normalized FROM dict_entries
        WHERE headword_normalized = ANY($1::text[]) AND dialect = ANY($2::text[])
        ORDER BY headword, id`,
      [wanted, dictionaryDialectsOf(dialect)],
    );
    for (const r of res.rows) if (!byKey.has(r.headword_normalized)) byKey.set(r.headword_normalized, r.id);
  }
  return glossary.map((g, i) => {
    const entryId = byKey.get(keys[i]!);
    return entryId ? { term: g.term, meanings: g.meanings, entryId } : { term: g.term, meanings: g.meanings };
  });
}

/** How many fixed values `saveStory` binds, so a caller's own `set` clause can number its parameters after them (`saveParam`). */
const SAVE_VALUES = 25;

/** The placeholder of the i-th (from 1) extra parameter a caller adds to `saveStory`'s `set`. */
export function saveParam(i: number): string {
  return `$${1 + SAVE_VALUES + i}`;
}

/**
 * Write a story's content and whole bank into an existing or new row inside the caller's transaction. Does not validate
 * (the caller has) and touches status or lock_version only as `set` says.
 *
 * The admin routes, the importer and the starter seeding all store through here, so the word count, length, recording
 * keys and glossary links always match the text. The per-language review is written as the story carries it; the caller
 * decides it (`reviewAfterChange`).
 */
export async function saveStory(
  db: Executor,
  story: StoryDraft,
  target:
    | { id: string; set?: string; params?: unknown[] }
    | { insert: { source: StoryOrigin; createdBy: string | null; skipIfSlugTaken?: boolean } },
): Promise<string | null> {
  const facts = storyTextFacts(story.dialect, story.body);
  const glossary = await matchGlossary(db, story.dialect, story.glossary);
  const values = [
    story.slug,
    story.dialect,
    story.language ?? 'ku',
    story.level,
    story.title,
    story.summary,
    story.body,
    facts.wordCount,
    facts.length,
    JSON.stringify(glossary),
    facts.sentenceKeys,
    story.category,
    story.tradition,
    story.author,
    story.source,
    story.sourceUrl,
    story.attributionNote,
    JSON.stringify(story.translations ?? {}),
    story.cover,
    story.readingMinutes,
    JSON.stringify(story.metaTranslations ?? {}),
    JSON.stringify(story.reflections ?? []),
    JSON.stringify(story.notes ?? []),
    JSON.stringify(story.sources ?? []),
    JSON.stringify(story.translationReview ?? {}),
  ];
  let id: string;
  if ('insert' in target) {
    // seeding races another instance booting at the same time: the loser's insert is simply nothing
    const res = await db.query<{ id: string }>(
      `INSERT INTO stories (slug, dialect, language, level, title, summary, body, word_count, length, glossary, sentence_keys,
                            category, tradition, author, story_source, source_url, attribution_note, translations, cover, reading_minutes,
                            meta_translations, reflections, notes, sources, translation_review,
                            source, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15, $16, $17, $18::jsonb, $19, $20,
               $21::jsonb, $22::jsonb, $23::jsonb, $24::jsonb, $25::jsonb, $26, $27, $27)
       ${target.insert.skipIfSlugTaken ? 'ON CONFLICT (slug) DO NOTHING' : ''}
       RETURNING id`,
      [...values, target.insert.source, target.insert.createdBy],
    );
    if (!res.rows[0]) return null;
    id = res.rows[0].id;
  } else {
    const extra = target.params ?? [];
    await db.query(
      `UPDATE stories SET slug = $2, dialect = $3, language = $4, level = $5, title = $6, summary = $7, body = $8, word_count = $9,
              length = $10, glossary = $11::jsonb, sentence_keys = $12, category = $13, tradition = $14, author = $15, story_source = $16,
              source_url = $17, attribution_note = $18, translations = $19::jsonb, cover = $20, reading_minutes = $21,
              meta_translations = $22::jsonb, reflections = $23::jsonb, notes = $24::jsonb, sources = $25::jsonb, translation_review = $26::jsonb
              ${target.set ? `, ${target.set}` : ''}
       WHERE id = $1`,
      [target.id, ...values, ...extra],
    );
    id = target.id;
    await db.query(`DELETE FROM story_questions WHERE story_id = $1`, [id]);
  }
  // the questions in one statement rather than one each
  if (story.questions.length > 0) {
    await db.query(
      `INSERT INTO story_questions (story_id, position, kind, prompt, prompt_en, options, correct_index,
                                    explanation, explanation_en, evidence_paragraph, evidence_sentence, translations)
       SELECT $1::uuid, q.position, q.kind, q.prompt, q.prompt_en, q.options, q.correct_index,
              q.explanation, q.explanation_en, q.evidence_paragraph, q.evidence_sentence, COALESCE(q.translations, '{}'::jsonb)
         FROM jsonb_to_recordset($2::jsonb) AS q(position int, kind text, prompt text, prompt_en text, options jsonb, correct_index int,
                                                 explanation text, explanation_en text, evidence_paragraph int, evidence_sentence int,
                                                 translations jsonb)`,
      [
        id,
        JSON.stringify(
          story.questions.map((q, position) => ({
            position,
            kind: q.kind,
            prompt: q.prompt,
            prompt_en: q.promptEn,
            options: q.options,
            correct_index: q.correctIndex,
            explanation: q.explanation,
            explanation_en: q.explanationEn,
            evidence_paragraph: q.evidenceParagraph,
            evidence_sentence: q.evidenceSentence,
            translations: q.translations ?? {},
          })),
        ),
      ],
    );
  }
  return id;
}
