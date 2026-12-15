/**
 * Due review inside a lesson against real Postgres: a new session draws the learner's most overdue items from the
 * course's other lessons and spreads them through the lesson, a resumed one keeps them, they are graded and scheduled
 * like any item, a forgotten one costs no heart, and the score counts them.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from './repository.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

interface View {
  sessionId: string;
  exercises: Array<{ id: string; position?: number; review?: boolean; newWords?: unknown }>;
  hearts?: { left: number; max: number };
}

describe.skipIf(!DATABASE_URL)('review inside a lesson (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let repo: ContentRepository;
  const courses: string[] = [];
  let earlier: string;
  let lesson: string;
  const met = { oldest: '', older: '', notDue: '', listening: '', otherCourse: '', own: '' };
  const lessonItems: string[] = [];
  const players: Player[] = [];
  const suffix = Date.now().toString(36);

  const authed = (player: Player, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${player.token}` }, remoteAddress: '10.33.0.1' });

  async function register(name: string): Promise<Player> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${suffix}@it.kurda.app`,
        username: `${name}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(30),
      },
      remoteAddress: `10.33.1.${players.length + 1}`,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    players.push(player);
    return player;
  }

  /** Items met before, due `daysAgo` days ago (negative: not yet due). */
  async function due(player: Player, itemId: string, daysAgo: number): Promise<void> {
    await pool.query(
      `INSERT INTO review_items (user_id, item_id, repetitions, interval_days, easiness, due_at, last_reviewed_at)
       VALUES ($1, $2, 1, 1, 2.5, now() - make_interval(days => $3), now() - make_interval(days => $3 + 1))`,
      [player.id, itemId, daysAgo],
    );
  }

  /** A learner past their first week who has finished the earlier lesson and has its items, and others, to review. */
  async function returning(name: string): Promise<Player> {
    const player = await register(name);
    await pool.query(`UPDATE users SET created_at = now() - interval '30 days' WHERE id = $1`, [player.id]);
    await pool.query(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, expires_at, completed_at) VALUES ($1, $2, 4, now(), now() - interval '2 days')`,
      [player.id, earlier],
    );
    await due(player, met.oldest, 5);
    await due(player, met.older, 2);
    await due(player, met.notDue, -3);
    await due(player, met.listening, 9);
    await due(player, met.otherCourse, 9);
    await due(player, met.own, 9);
    return player;
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    repo = new ContentRepository(pool);

    const course = await repo.createCourse({ slug: `review-${suffix}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'Review' });
    courses.push(course);
    const unit = await repo.createUnit(course, 1, 'Y', 'Unit');
    const skill = await repo.createSkill(unit, 1, 'B', 'Basics');
    earlier = await repo.createLesson(skill, 1, 'A', 'Earlier');
    met.oldest = await repo.addExercise(earlier, 1, 'translate', { prompt: 'water', accepted: ['av'], new: [{ ku: 'av', en: 'water' }] });
    met.older = await repo.addExercise(earlier, 2, 'writing', { prompt: 'Write "bread"', accepted: ['nan'] });
    met.notDue = await repo.addExercise(earlier, 3, 'translate', { prompt: 'milk', accepted: ['şîr'] });
    met.listening = await repo.addExercise(earlier, 4, 'listening', { prompt: 'Hear', accepted: ['av'], audioUrl: 'https://cdn.example/a.mp3' });
    await repo.publishLesson(earlier);
    lesson = await repo.createLesson(skill, 2, 'B', 'Now');
    for (let i = 1; i <= 8; i++) lessonItems.push(await repo.addExercise(lesson, i, 'translate', { prompt: `w${i}`, accepted: [`k${i}`] }));
    met.own = lessonItems[0]!;
    await repo.publishLesson(lesson);

    const other = await repo.createCourse({ slug: `review-other-${suffix}`, dialect: 'kurmanji', titleKu: 'K2', titleEn: 'Other' });
    courses.push(other);
    const otherSkill = await repo.createSkill(await repo.createUnit(other, 1, 'Y', 'Unit'), 1, 'B', 'Basics');
    const otherLesson = await repo.createLesson(otherSkill, 1, 'C', 'Elsewhere');
    met.otherCourse = await repo.addExercise(otherLesson, 1, 'translate', { prompt: 'sun', accepted: ['roj'] });
    await repo.publishLesson(otherLesson);
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      for (const p of players) await client.query(`DELETE FROM users WHERE id = $1`, [p.id]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    for (const course of courses) {
      await pool.query(
        `UPDATE lessons SET status = 'archived' WHERE skill_id IN (SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`,
        [course],
      );
      await pool.query(`DELETE FROM courses WHERE id = $1`, [course]);
    }
    await pool.end();
    await app.close();
  });

  it('spreads the most overdue items of the course’s other lessons through a new lesson, and keeps them on resume', async () => {
    const player = await returning('rvmix');
    const start = await authed(player, 'GET', `/lessons/${lesson}/session?hearts=1`);
    expect(start.statusCode).toBe(200);
    const view = start.json() as View;
    // a quarter of eight: the two most overdue, never not-yet-due, listening, another course’s or the lesson’s own
    expect(view.exercises.map((e) => e.id)).toEqual([
      lessonItems[0], lessonItems[1], met.oldest, lessonItems[2], lessonItems[3], lessonItems[4], met.older, lessonItems[5], lessonItems[6], lessonItems[7],
    ]);
    const review = view.exercises.find((e) => e.id === met.oldest)!;
    expect(review.review).toBe(true);
    expect(review.position).toBeUndefined();
    // the word was new in the lesson that brought it in, not now
    expect(review.newWords).toBeUndefined();
    expect(view.exercises.find((e) => e.id === lessonItems[0])).toMatchObject({ position: 1 });

    const again = (await authed(player, 'GET', `/lessons/${lesson}/session?hearts=1`)).json() as View;
    expect(again.sessionId).toBe(view.sessionId);
    expect(again.exercises.map((e) => e.id)).toEqual(view.exercises.map((e) => e.id));
  });

  it('schedules a forgotten review without costing a heart, and scores the lesson out of everything played', async () => {
    const player = await returning('rvheart');
    const view = (await authed(player, 'GET', `/lessons/${lesson}/session?hearts=1`)).json() as View;
    expect(view.hearts).toEqual({ left: 3, max: 3 });
    const answer = (exerciseId: string, text: string) => authed(player, 'POST', `/sessions/${view.sessionId}/answers`, { exerciseId, answer: { text } });

    const forgot = await answer(met.oldest, 'nan');
    expect(forgot.statusCode).toBe(200);
    expect(forgot.json()).toMatchObject({ accepted: false, hearts: { left: 3, max: 3 } });
    const lapse = await pool.query(`SELECT repetitions, interval_days FROM review_items WHERE user_id = $1 AND item_id = $2`, [player.id, met.oldest]);
    expect(lapse.rows[0]).toEqual({ repetitions: 0, interval_days: 1 });

    expect((await answer(met.older, 'nan')).json()).toMatchObject({ accepted: true });
    const missed = await answer(lessonItems[0]!, 'wrong');
    expect(missed.json()).toMatchObject({ accepted: false, hearts: { left: 2, max: 3 } });
    for (let i = 1; i < 8; i++) await answer(lessonItems[i]!, `k${i + 1}`);

    // an item the session did not draw cannot be answered in it
    const stray = await answer(met.notDue, 'şîr');
    expect(stray.statusCode).toBe(404);
    expect(stray.json().code).toBe('EXERCISE_NOT_IN_LESSON');

    const done = await authed(player, 'POST', `/sessions/${view.sessionId}/complete`);
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ correct: 8, total: 10, accuracy: 0.8, hearts: { left: 2, max: 3 } });
    expect(done.json().mistakes.map((m: { exerciseId: string }) => m.exerciseId).sort()).toEqual([met.oldest, lessonItems[0]].sort());
  });

  it('keeps a learner’s first lesson to its own items', async () => {
    const player = await register('rvfirst');
    await due(player, met.oldest, 5);
    const view = (await authed(player, 'GET', `/lessons/${lesson}/session`)).json() as View;
    expect(view.exercises.some((e) => e.review)).toBe(false);
  });
});
