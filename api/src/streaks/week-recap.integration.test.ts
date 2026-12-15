/** GET /me/week-recap against real Postgres: last week's counts in the learner's zone, and a league place said only to adults. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { removeCourses } from '../test/courses.js';
import { makeLearner, removeLearners } from '../test/progress.js';
import { weekRecapExtras } from './week-recap.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('your week in Kurdish (integration)', () => {
  loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let pool: pg.Pool;
  const courses: string[] = [];
  const lessons: string[] = [];
  let story = '';
  let entry = '';
  const suffix = Date.now().toString(36);
  let seq = 0;
  // A Wednesday: with weeks from Monday, last week is 7 to 13 December, and the league week that closed is 7 December's.
  const now = new Date('2026-12-16T09:00:00Z');

  async function finished(userId: string, lessonId: string, at: string): Promise<void> {
    await pool.query(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, correct_count, started_at, expires_at, completed_at)
       VALUES ($1, $2, 6, 6, $3::timestamptz - interval '5 minutes', $3::timestamptz + interval '1 hour', $3::timestamptz)`,
      [userId, lessonId, at],
    );
  }

  async function planted(userId: string, source: string, at: string): Promise<void> {
    await pool.query(`INSERT INTO gardens (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [userId]);
    await pool.query(`INSERT INTO garden_things (user_id, kind, source, created_at) VALUES ($1, 'rose', $2, $3::timestamptz)`, [userId, source, at]);
  }

  async function leagueWeek(userId: string): Promise<void> {
    await pool.query(
      `INSERT INTO league_weeks (user_id, week_key, mode, tier, tier_after, outcome, rank, group_size, weekly_xp, goal_xp, goal_met)
       VALUES ($1, '2026-12-07', 'league', 'dilop', 'kani', 'promoted', 3, 30, 240, 150, true)`,
      [userId],
    );
  }

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    const courseId = await repo.createCourse({ slug: `week-recap-${suffix}`, titleKu: 'K', titleEn: 'Week recap' });
    courses.push(courseId);
    const unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit 1');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    for (let i = 1; i <= 3; i++) {
      const lessonId = await repo.createLesson(skillId, i, 'D', `Lesson ${i}`);
      await repo.addExercise(lessonId, 1, 'translate', { prompt: 'silav', accepted: ['silav'] });
      await repo.publishLesson(lessonId);
      lessons.push(lessonId);
    }
    story = (
      await pool.query<{ id: string }>(`INSERT INTO stories (slug, dialect, level, title, body) VALUES ($1, 'kurmanci', 1, 'Çîrok', 'x') RETURNING id`, [
        `week-recap-${suffix}`,
      ])
    ).rows[0]!.id;
    entry = (
      await pool.query<{ id: string }>(
        `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect) VALUES ($1, $1, $1, 'kurmanci') RETURNING id`,
        [`peyvrecap${suffix}`],
      )
    ).rows[0]!.id;
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await removeCourses(pool, courses);
    await pool.query(`DELETE FROM stories WHERE id = $1`, [story]);
    await pool.query(`DELETE FROM dict_entries WHERE id = $1`, [entry]);
    await pool.end();
  });

  it('counts last week’s stories, saved words, new garden things and lessons on the road, and an adult’s league place', async () => {
    const me = await makeLearner(pool, `wr${++seq}_${suffix}`);
    await finished(me.id, lessons[0]!, '2026-12-01T10:00:00Z');
    await finished(me.id, lessons[1]!, '2026-12-08T10:00:00Z');
    await finished(me.id, lessons[1]!, '2026-12-09T10:00:00Z');
    await finished(me.id, lessons[2]!, '2026-12-10T10:00:00Z');
    await pool.query(`INSERT INTO story_reading (user_id, story_id, share, finished_at) VALUES ($1, $2, 1, '2026-12-09T18:00:00Z')`, [me.id, story]);
    await pool.query(`INSERT INTO saved_words (user_id, entry_id, saved_at) VALUES ($1, $2, '2026-12-11T18:00:00Z')`, [me.id, entry]);
    await planted(me.id, 'bought', '2026-12-12T12:00:00Z');
    // Moved in from the old tree, and bought this week: neither is new last week.
    await planted(me.id, 'tree', '2026-12-12T12:00:00Z');
    await planted(me.id, 'bought', '2026-12-15T12:00:00Z');
    await leagueWeek(me.id);

    const recap = await weekRecapExtras(pool, me.id, 1, now);
    expect(recap).toMatchObject({ weekOf: '2026-12-07', stories: 1, savedWords: 1, planted: 1, lessonsBefore: 1, lessonsAfter: 3 });
    expect(recap?.league).toMatchObject({ weekKey: '2026-12-07', outcome: 'promoted', tierAfter: 'kani', rank: 3, groupSize: 30 });
  });

  it('reads the week where the learner lives and as their weeks start', async () => {
    const me = await makeLearner(pool, `wr${++seq}_${suffix}`, { timezone: 'Asia/Tokyo' });
    // Sunday 13 December at 20:00 UTC is already Monday morning in Tokyo, so it belongs to this week there.
    await planted(me.id, 'bought', '2026-12-13T20:00:00Z');
    await planted(me.id, 'bought', '2026-12-13T10:00:00Z');
    expect(await weekRecapExtras(pool, me.id, 1, now)).toMatchObject({ weekOf: '2026-12-07', planted: 1 });
    expect((await weekRecapExtras(pool, me.id, 0, now))?.weekOf).toBe('2026-12-06');
  });

  it('never tells a teen their place or the size of their group', async () => {
    const teen = await makeLearner(pool, `wr${++seq}_${suffix}`, { age: 16 });
    await leagueWeek(teen.id);
    const recap = await weekRecapExtras(pool, teen.id, 1, now);
    expect(recap?.league).toMatchObject({ outcome: 'promoted', goalMet: true, rank: null, groupSize: null });
  });

  it('says nothing for an account that does not exist', async () => {
    expect(await weekRecapExtras(pool, '00000000-0000-0000-0000-000000000000', 1, now)).toBeNull();
  });
});
