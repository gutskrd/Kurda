/** GET /me/welcome-back and the warm-up it offers, against real Postgres: each tier's view, and a warm-up's order and size. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { WARMUP_SIZE, addDays } from '@kurda/shared';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { PracticeService } from '../practice/service.js';
import { removeCourses } from '../test/courses.js';
import { makeLearner, removeLearners } from '../test/progress.js';
import { welcomeBack } from './welcome-back.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('welcome back by days away (integration)', () => {
  loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let pool: pg.Pool;
  const courses: string[] = [];
  const units: string[][] = [];
  const lessons: string[] = [];
  const suffix = Date.now().toString(36);
  let seq = 0;
  const now = new Date('2026-11-18T09:00:00Z');
  const today = '2026-11-18';

  const learner = () => makeLearner(pool, `wb${++seq}_${suffix}`);

  /** A learner whose last learning day is `missed` days before yesterday, as of `on`, with a history behind it. */
  async function away(userId: string, missed: number, on = today): Promise<void> {
    await pool.query(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak, last_active_on, last_learned_on, days_learned)
       VALUES ($1, 0, 9, $2::date, $2::date, 23)`,
      [userId, addDays(on, -(missed + 1))],
    );
  }

  /** Review items for these exercises: `interval` days apart, due `dueDays` from now. */
  async function items(userId: string, ids: string[], interval: (i: number) => number, dueDays = -3): Promise<void> {
    for (const [i, id] of ids.entries()) {
      await pool.query(
        `INSERT INTO review_items (user_id, item_id, repetitions, interval_days, easiness, due_at)
         VALUES ($1, $2, 2, $3, 2.5, now() + make_interval(days => $4))`,
        [userId, id, interval(i), dueDays + i],
      );
    }
  }

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    const courseId = await repo.createCourse({ slug: `welcome-back-${suffix}`, titleKu: 'K', titleEn: 'Welcome back' });
    courses.push(courseId);
    for (let u = 1; u <= 2; u++) {
      const unitId = await repo.createUnit(courseId, u, 'Y', `Unit ${u}`);
      const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
      const lessonId = await repo.createLesson(skillId, 1, 'D', u === 1 ? 'Greetings' : 'Food');
      lessons.push(lessonId);
      const ids: string[] = [];
      for (let i = 1; i <= 6; i++) ids.push(await repo.addExercise(lessonId, i, 'translate', { prompt: `word ${u}.${i}`, accepted: ['peyv'] }));
      units.push(ids);
      await repo.publishLesson(lessonId);
    }
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await removeCourses(pool, courses);
    await pool.end();
  });

  it('says nothing to someone who never learned or learned yesterday, and only names a day or two away', async () => {
    const fresh = await learner();
    expect(await welcomeBack(pool, fresh.id, now)).toBeNull();
    const steady = await learner();
    await away(steady.id, 0);
    expect(await welcomeBack(pool, steady.id, now)).toBeNull();
    const short = await learner();
    await away(short.id, 2);
    expect(await welcomeBack(pool, short.id, now)).toEqual({
      daysMissed: 2,
      tier: 'kept',
      since: addDays(today, -3),
      warmup: 0,
      built: null,
      memories: null,
    });
  });

  it('offers a short warm-up after a few days, no longer than it should be', async () => {
    const u = await learner();
    await away(u.id, 5);
    await items(u.id, [...units[0]!, ...units[1]!], () => 4);
    const view = await welcomeBack(pool, u.id, now);
    expect(view).toMatchObject({ daysMissed: 5, tier: 'warm', warmup: WARMUP_SIZE.warm, built: null, memories: null });
  });

  it('shows what was built from a week away, and where they began from a month away', async () => {
    const u = await learner();
    await away(u.id, 45);
    await pool.query(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, started_at, expires_at, completed_at)
       VALUES ($1, $2, 6, $3::timestamptz - interval '5 minutes', $3::timestamptz + interval '1 day', $3),
              ($1, $4, 6, $5::timestamptz - interval '5 minutes', $5::timestamptz + interval '1 day', $5),
              ($1, $2, 6, $5::timestamptz - interval '5 minutes', $5::timestamptz + interval '1 day', $5)`,
      [u.id, lessons[0], '2026-06-02T18:00:00Z', lessons[1], '2026-07-10T18:00:00Z'],
    );
    const view = await welcomeBack(pool, u.id, now);
    expect(view).toMatchObject({
      daysMissed: 45,
      tier: 'memories',
      warmup: 0,
      built: { daysLearned: 23, longestStreak: 9, lessons: 2, garden: 0 },
      memories: { startedOn: '2026-06-02', firstLesson: 'Greetings', firstStory: null },
    });

    const built = await learner();
    await away(built.id, 12);
    expect(await welcomeBack(pool, built.id, now)).toMatchObject({ tier: 'built', built: { lessons: 0 }, memories: null });
  });

  it('warms up with the best-known items first, then one from each unit in turn, newest unit first', async () => {
    const u = await learner();
    const realToday = new Date().toISOString().slice(0, 10);
    await away(u.id, 4, realToday);
    // Unit 1's items have the longest intervals, so they open the warm-up; the rest come a unit at a time.
    await items(u.id, units[0]!, (i) => 30 - i);
    await items(u.id, units[1]!, (i) => 2 + i);
    const practice = new PracticeService(pool);
    const session = await practice.start(u.id, { mode: 'warmup' });
    if ('empty' in session) throw new Error('expected a warm-up');
    const order = session.exercises.map((e) => e.id);
    expect(order).toHaveLength(WARMUP_SIZE.warm);
    expect(order.slice(0, 3)).toEqual(units[0]!.slice(0, 3));
    expect(order.slice(3)).toEqual([units[1]![0], units[0]![3], units[1]![1]]);
  });
});
