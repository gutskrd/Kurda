/**
 * Build a Sentence's copies of the lessons' sentences against a real database: they go in from the course, follow a
 * correction, are archived when their lesson no longer teaches them, and a row a person edited stays theirs. Needs
 * DATABASE_URL. Everything the test put in is taken out again.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { ContentRepository } from '../content/repository.js';
import { removeCourses } from '../test/courses.js';
import { refreshLessonSentences } from './lesson-sentences.js';

const DATABASE_URL = process.env.DATABASE_URL;
const MARK = 'game_content:lesson-sentences:';
const s = Date.now().toString(36);
const tag = `zq${s.replace(/[^a-z]/g, '')}`;
const quiet = { info: () => undefined, warn: () => undefined };

describe.skipIf(!DATABASE_URL)('the lessons’ sentences in the games (integration)', () => {
  let pool: pg.Pool;
  let course = '';
  let lesson = '';
  let before: string[];
  let marks: string[];
  const exercises: string[] = [];
  const rows = async () =>
    (await pool.query<{ origin: string; status: string; payload: { ku: string; meanings: Record<string, string> } }>(
      `SELECT origin, status, payload FROM game_content WHERE kind = 'sentence' AND origin = ANY($1::text[]) ORDER BY array_position($1::text[], origin)`,
      [exercises.map((id) => `lesson:${id}`)],
    )).rows;
  const refresh = () => refreshLessonSentences(pool, quiet, null, ['kmr']);

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    before = (await pool.query<{ id: string }>(`SELECT id FROM game_content WHERE kind = 'sentence'`)).rows.map((r) => r.id);
    marks = (await pool.query<{ name: string }>(`SELECT name FROM content_seeds WHERE starts_with(name, $1)`, [MARK])).rows.map((r) => r.name);
    const repo = new ContentRepository(pool);
    course = await repo.createCourse({ slug: `sentences-${s}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'Sentences' });
    lesson = await repo.createLesson(await repo.createSkill(await repo.createUnit(course, 1, 'Y', 'Unit'), 1, 'S', 'Skill'), 1, 'D', 'Draft');
    await repo.addExercise(lesson, 1, 'translate', { prompt: 'The road is long.', accepted: [`Rêya ${tag} dirêj e.`] });
    await repo.addExercise(lesson, 2, 'translate', { prompt: 'The bread is hot.', accepted: [`Nanê ${tag} germ e.`] });
    const made = await pool.query<{ id: string }>(`SELECT id FROM exercises WHERE lesson_id = $1 ORDER BY position`, [lesson]);
    exercises.push(...made.rows.map((r) => r.id));
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM game_content WHERE kind = 'sentence' AND NOT (id = ANY($1::uuid[]))`, [before]);
    await pool.query(`DELETE FROM content_seeds WHERE starts_with(name, $1) AND NOT (name = ANY($2::text[]))`, [MARK, marks]);
    await removeCourses(pool, [course]);
    await pool.query(`DELETE FROM users WHERE username = $1`, [tag]);
    await pool.end();
  });

  it('puts them in, published, and does nothing while the course stays the same', async () => {
    const [result] = await refresh();
    expect(result!.made).toBeGreaterThanOrEqual(2);
    expect((await rows()).map((r) => [r.status, r.payload.ku, r.payload.meanings.en])).toEqual([
      ['published', `Rêya ${tag} dirêj e.`, 'The road is long.'],
      ['published', `Nanê ${tag} germ e.`, 'The bread is hot.'],
    ]);
    expect(await refresh()).toEqual([]);
  });

  it('follows a correction, archives what is no longer taught, and leaves an edited row alone', async () => {
    const editor = (await pool.query<{ id: string }>(`INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`, [`${tag}@example.com`, tag])).rows[0]!.id;
    const correct = (id: string, prompt: string, ku: string) =>
      pool.query(`UPDATE exercises SET payload = $2::jsonb WHERE id = $1`, [id, JSON.stringify({ prompt, accepted: [ku] })]);
    await correct(exercises[0]!, 'The road is very long.', `Rêya ${tag} pir dirêj e.`);
    await refresh();
    expect((await rows())[0]!.payload).toMatchObject({ ku: `Rêya ${tag} pir dirêj e.`, meanings: { en: 'The road is very long.' } });

    await pool.query(`UPDATE game_content SET updated_by = $2 WHERE kind = 'sentence' AND origin = $1`, [`lesson:${exercises[0]}`, editor]);
    await correct(exercises[0]!, 'The road is short.', `Rêya ${tag} kin e.`);
    await pool.query(`DELETE FROM exercises WHERE id = $1`, [exercises[1]]);
    const [result] = await refresh();
    expect(result!.archived).toBeGreaterThanOrEqual(1);
    expect((await rows()).map((r) => [r.status, r.payload.ku])).toEqual([
      ['published', `Rêya ${tag} pir dirêj e.`],
      ['archived', `Nanê ${tag} germ e.`],
    ]);
  });
});
