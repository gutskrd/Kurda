/**
 * A learner's very first lesson against real Postgres: it plays only its first `FIRST_LESSON_ITEMS` exercises, starting
 * it again keeps it short, and once a lesson is finished every lesson, that one included, plays in full.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from './repository.js';
import { FIRST_LESSON_ITEMS } from './sessions.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

interface View {
  sessionId: string;
  exercises: Array<{ id: string }>;
}

describe.skipIf(!DATABASE_URL)('first lesson (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let courseId: string;
  let lessonId: string;
  const ids: string[] = [];
  const players: Player[] = [];
  const suffix = Date.now().toString(36);
  // eleven exercises: translations, with a spoken one just past the short lesson's end
  const words = ['sêv', 'nan', 'av', 'şîr', 'çay', 'mast', 'goşt', 'penîr', 'hêk', null, 'gûz'];

  const authed = (player: Player, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${player.token}` }, remoteAddress: '10.34.0.1' });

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
      remoteAddress: `10.34.1.${players.length + 1}`,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    players.push(player);
    return player;
  }

  async function start(player: Player): Promise<View> {
    const res = await authed(player, 'GET', `/lessons/${lessonId}/session?hearts=1`);
    expect(res.statusCode).toBe(200);
    return res.json() as View;
  }

  const say = (player: Player, sid: string, i: number) => authed(player, 'POST', `/sessions/${sid}/answers`, { exerciseId: ids[i]!, answer: { text: words[i] ?? 'x' } });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `first-${suffix}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'First' });
    const unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    lessonId = await repo.createLesson(skillId, 1, 'D', 'Lesson');
    for (const [i, word] of words.entries()) {
      ids.push(
        word === null
          ? await repo.addExercise(lessonId, i + 1, 'speaking', { prompt: 'Say: I am fine', reference: 'Ez baş im' })
          : await repo.addExercise(lessonId, i + 1, 'translate', { prompt: `word ${i}`, accepted: [word] }),
      );
    }
    await repo.publishLesson(lessonId);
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
    await pool.query(
      `UPDATE lessons SET status = 'archived' WHERE skill_id IN (SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`,
      [courseId],
    );
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await app.close();
  });

  it('plays only the first few exercises of a learner’s first lesson, even started again, then every lesson in full', async () => {
    const player = await register('first');
    const short = await start(player);
    expect(short.exercises.map((e) => e.id)).toEqual(ids.slice(0, FIRST_LESSON_ITEMS));
    // one past the short lesson's end is not in it
    expect((await say(player, short.sessionId, FIRST_LESSON_ITEMS)).json().code).toBe('EXERCISE_NOT_IN_LESSON');

    const again = await authed(player, 'POST', `/sessions/${short.sessionId}/restart`);
    expect(again.statusCode).toBe(200);
    const fresh = again.json() as View;
    expect(fresh.exercises).toHaveLength(FIRST_LESSON_ITEMS);
    for (let i = 0; i < FIRST_LESSON_ITEMS; i++) expect((await say(player, fresh.sessionId, i)).statusCode).toBe(200);
    const done = await authed(player, 'POST', `/sessions/${fresh.sessionId}/complete`);
    expect(done.statusCode).toBe(200);
    // the spoken item past the end was never in the lesson, so nothing counts as put off
    expect(done.json()).toMatchObject({ correct: FIRST_LESSON_ITEMS, total: FIRST_LESSON_ITEMS, accuracy: 1 });

    const full = await start(player);
    expect(full.exercises.map((e) => e.id)).toEqual(ids);
  });
});
