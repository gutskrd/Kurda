/**
 * A stored story as the admin reads it: the row and its columns, its question bank, the story input they amount to,
 * the lock every change takes first, and the transaction a change runs in.
 */
import type pg from 'pg';
import type {
  StoryDialect,
  StoryGlossEntry,
  StoryInput,
  StoryLanguage,
  StoryLength,
  StoryMetaTranslation,
  StoryNoteInput,
  StoryQuestionInput,
  StoryReflectionInput,
  StorySourceInput,
  StoryTradition,
  StoryTranslationReviewEntry,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import type { AdminStoryQuestion, StoryOrigin, StoryReviewStatus, StoryStatus } from './admin-types.js';
import { AUDIO_COUNT_SQL, UUID_RE, type Executor, type QuestionRow } from './service.js';

export interface StoryRow {
  id: string;
  slug: string;
  dialect: StoryDialect;
  language: StoryLanguage;
  level: number;
  title: string;
  summary: string | null;
  body: string;
  word_count: number;
  length: StoryLength | null;
  glossary: StoryGlossEntry[];
  status: StoryStatus;
  lock_version: number;
  source: StoryOrigin;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
  category: string | null;
  tradition: StoryTradition;
  author: string | null;
  story_source: string | null;
  source_url: string | null;
  attribution_note: string | null;
  translations: Record<string, string>;
  cover: string | null;
  reading_minutes: number | null;
  featured: boolean;
  featured_at: Date | null;
  review_status: StoryReviewStatus;
  reviewed_by: string | null;
  reviewed_at: Date | null;
  review_note: string | null;
  translation_group: string | null;
  meta_translations: Record<string, StoryMetaTranslation> | null;
  reflections: StoryReflectionInput[] | null;
  notes: StoryNoteInput[] | null;
  sources: StorySourceInput[] | null;
  translation_review: Record<string, StoryTranslationReviewEntry> | null;
  recordable_count: number;
  recorded_count: number;
}

export const STORY_COLUMNS = `s.id, s.slug, s.dialect, s.language, s.level, s.title, s.summary, s.body, s.word_count, s.length, s.glossary,
  s.status, s.lock_version, s.source, s.published_at, s.created_at, s.updated_at,
  s.category, s.tradition, s.author, s.story_source, s.source_url, s.attribution_note, s.translations, s.cover, s.reading_minutes,
  s.featured, s.featured_at, s.review_status, s.reviewed_by, s.reviewed_at, s.review_note, s.translation_group,
  s.meta_translations, s.reflections, s.notes, s.sources, s.translation_review, ${AUDIO_COUNT_SQL}`;

function questionInput(r: QuestionRow): AdminStoryQuestion {
  return {
    id: r.id,
    kind: r.kind,
    prompt: r.prompt,
    promptEn: r.prompt_en,
    options: r.options,
    correctIndex: r.correct_index,
    explanation: r.explanation,
    explanationEn: r.explanation_en,
    evidenceParagraph: r.evidence_paragraph,
    evidenceSentence: r.evidence_sentence,
    translations: r.translations ?? {},
  };
}

/** The stored story as `validateStory` and the importer see it. */
export function storyInputOf(row: StoryRow, questions: readonly StoryQuestionInput[]): StoryInput {
  return {
    dialect: row.dialect,
    language: row.language,
    level: row.level,
    title: row.title,
    summary: row.summary,
    body: row.body,
    glossary: row.glossary,
    questions: [...questions],
    category: row.category,
    tradition: row.tradition,
    author: row.author,
    source: row.story_source,
    sourceUrl: row.source_url,
    attributionNote: row.attribution_note,
    translations: row.translations ?? {},
    cover: row.cover,
    readingMinutes: row.reading_minutes,
    metaTranslations: row.meta_translations ?? {},
    reflections: row.reflections ?? [],
    notes: row.notes ?? [],
    sources: row.sources ?? [],
    translationReview: row.translation_review ?? {},
  };
}

/** Each story's question bank in order, an empty one for a story without questions. */
export async function questionsOf(db: Executor, ids: readonly string[]): Promise<Map<string, AdminStoryQuestion[]>> {
  const out = new Map<string, AdminStoryQuestion[]>(ids.map((id) => [id, []]));
  if (ids.length === 0) return out;
  const res = await db.query<QuestionRow>(
    `SELECT * FROM story_questions WHERE story_id = ANY($1::uuid[]) ORDER BY story_id, position`,
    [ids],
  );
  for (const r of res.rows) out.get(r.story_id)?.push(questionInput(r));
  return out;
}

/**
 * The story row under FOR UPDATE after the shared checks: 404 for no such story, 409 STALE when the editor's copy is
 * older than what is stored.
 */
export async function lockStory(db: Executor, id: string, lockVersion: number): Promise<StoryRow> {
  if (!UUID_RE.test(id)) throw new AppError('NOT_FOUND', 404, 'no such story');
  const res = await db.query<StoryRow>(`SELECT ${STORY_COLUMNS} FROM stories s WHERE s.id = $1 FOR UPDATE`, [id]);
  const row = res.rows[0];
  if (!row) throw new AppError('NOT_FOUND', 404, 'no such story');
  if (row.lock_version !== lockVersion) {
    throw new AppError('STALE', 409, 'someone else changed this story since you opened it, so reload it first');
  }
  return row;
}

/** Run `fn` in one transaction: committed if it returns, rolled back (and rethrown) if it throws. */
export async function inTransaction<T>(pool: pg.Pool, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
