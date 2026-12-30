/**
 * Spoken lines said from memory, against real Postgres: a line comes with its meaning once the learner has met it, one
 * from a finished lesson comes back in the next day's lesson, a week later and a month later, and a line not said well
 * comes back sooner.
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
  exercises: Array<{ id: string; type: string; prompt?: string; meaning?: string; meaningLang?: string; review?: boolean }>;
}

describe.skipIf(!DATABASE_URL)('lines said from memory (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let course: string;
  let earlier: string;
  let lesson: string;
  let line: string;
  let overdue: string[];
  const players: Player[] = [];
  const suffix = Date.now().toString(36);

  const authed = (player: Player, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${player.token}` }, remoteAddress: '10.242.0.1' });

  async function learner(name: string): Promise<Player> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${suffix}@it.kurda.app`, username: `${name}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, ...bornYearsAgo(30) },
      remoteAddress: `10.242.1.${players.length + 1}`,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    players.push(player);
    return player;
  }

  const finished = (player: Player, id: string, hoursAgo: number, items = 6) =>
    pool.query(
      `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, started_at, expires_at, completed_at)
       VALUES ($1, $2, $4, now() - make_interval(hours => $3), now(), now() - make_interval(hours => $3))`,
      [player.id, id, hoursAgo, items],
    );

  const open = async (player: Player, id = lesson): Promise<View> => {
    const res = await authed(player, 'GET', `/lessons/${id}/session?hearts=1`);
    expect(res.statusCode).toBe(200);
    return res.json() as View;
  };

  /** Today's lesson: whether the line came back in it, how it went if it was said, and then so many hours go by. */
  async function lessonThen(player: Player, hours: number, rating?: 'good' | 'retry'): Promise<boolean> {
    const view = await open(player);
    const back = view.exercises.some((e) => e.id === line);
    if (back && rating) {
      const said = await authed(player, 'POST', `/sessions/${view.sessionId}/answers`, { exerciseId: line, answer: { type: 'speaking', recorded: true, selfRating: rating } });
      expect(said.statusCode).toBe(200);
    }
    await pool.query(`UPDATE lesson_sessions SET expires_at = now() - interval '1 second' WHERE id = $1`, [view.sessionId]);
    await pool.query(
      `UPDATE lesson_sessions SET started_at = started_at - make_interval(hours => $2), completed_at = completed_at - make_interval(hours => $2) WHERE user_id = $1`,
      [player.id, hours],
    );
    return back;
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    course = await repo.createCourse({ slug: `said-${suffix}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'Said' });
    const skill = await repo.createSkill(await repo.createUnit(course, 1, 'Y', 'Unit'), 1, 'B', 'Basics');
    earlier = await repo.createLesson(skill, 1, 'A', 'Earlier');
    const spoken = `Erê, spas ${suffix}!`;
    await repo.addExercise(earlier, 1, 'multiple_choice', { ask: 'meaning', prompt: spoken, options: ['No, thanks!', 'Yes, thanks!'], correctIndex: 1 });
    line = await repo.addExercise(earlier, 2, 'speaking', { ask: 'repeat', prompt: spoken, reference: spoken });
    await repo.addExercise(earlier, 3, 'speaking', { ask: 'repeat', prompt: `Na ${suffix}!`, reference: `Na ${suffix}!` });
    overdue = [];
    for (let i = 4; i <= 6; i++) overdue.push(await repo.addExercise(earlier, i, 'translate', { prompt: `m${i}`, accepted: [`k${i}`] }));
    await repo.publishLesson(earlier);
    lesson = await repo.createLesson(skill, 2, 'B', 'Now');
    for (let i = 1; i <= 8; i++) await repo.addExercise(lesson, i, 'translate', { prompt: `w${i}`, accepted: [`k${i}`] });
    await repo.publishLesson(lesson);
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
    await pool.query(`UPDATE lessons SET status = 'archived' WHERE id = ANY($1::uuid[])`, [[earlier, lesson]]);
    await pool.query(`DELETE FROM courses WHERE id = $1`, [course]);
    await pool.end();
    await app.close();
  });

  it('asks for a line of yesterday’s lesson by its meaning, in the place of one other item', async () => {
    const player = await learner('saidday');
    await finished(player, earlier, 20);
    await pool.query(
      `INSERT INTO review_items (user_id, item_id, repetitions, interval_days, easiness, due_at, last_reviewed_at)
       SELECT $1, id, 1, 1, 2.5, now() - interval '1 day', now() - interval '2 days' FROM unnest($2::text[]) AS id`,
      [player.id, overdue],
    );
    const { exercises } = await open(player);
    const back = exercises.filter((e) => e.review);
    expect(back).toHaveLength(2);
    expect(back[1]).toMatchObject({ id: line, type: 'speaking', prompt: `Erê, spas ${suffix}!`, meaning: 'Yes, thanks!' });
  });

  it('leaves a line of the last hours alone, one the first lesson stopped short of, and a learner who does not speak in lessons', async () => {
    const short = await learner('saidshort');
    await finished(short, earlier, 20, 1);
    expect((await open(short)).exercises.some((e) => e.type === 'speaking')).toBe(false);
    expect((await open(short, earlier)).exercises.some((e) => e.meaning)).toBe(false);

    const soon = await learner('saidsoon');
    await finished(soon, earlier, 3);
    expect((await open(soon)).exercises.some((e) => e.type === 'speaking')).toBe(false);

    const quiet = await learner('saidquiet');
    await finished(quiet, earlier, 20);
    await pool.query('UPDATE users SET skip_speaking = true WHERE id = $1', [quiet.id]);
    expect((await open(quiet)).exercises.some((e) => e.type === 'speaking')).toBe(false);
  });

  it('brings a line said well back after a week and after a month, and one not said yet the next day', async () => {
    const player = await learner('saidweek');
    await finished(player, earlier, 20);
    expect(await lessonThen(player, 24, 'retry')).toBe(true);
    expect(await lessonThen(player, 24, 'good')).toBe(true);
    expect(await lessonThen(player, 6 * 24, 'good')).toBe(false);
    expect(await lessonThen(player, 7 * 24, 'good')).toBe(true);
    expect(await lessonThen(player, 25 * 24)).toBe(false);
    expect(await lessonThen(player, 365 * 24, 'good')).toBe(true);
    expect(await lessonThen(player, 0)).toBe(false);
  });

  it('counts in the score only when it was said well', async () => {
    for (const [name, rating, total] of [['saidgood', 'good', 9], ['saidnot', 'retry', 8], ['saidoff', null, 8]] as const) {
      const player = await learner(name);
      await finished(player, earlier, 20);
      const view = await open(player);
      for (const ex of view.exercises) {
        const answer = ex.id === line ? { type: 'speaking', recorded: true, selfRating: rating } : { type: 'translate', text: ex.prompt!.replace('w', 'k') };
        if (ex.id === line && !rating) continue;
        expect((await authed(player, 'POST', `/sessions/${view.sessionId}/answers`, { exerciseId: ex.id, answer })).statusCode).toBe(200);
      }
      const done = await authed(player, 'POST', `/sessions/${view.sessionId}/complete`);
      expect(done.json(), name).toMatchObject({ correct: total, total, accuracy: 1, mistakes: [] });
    }
  });

  it('is repeated after its speaker the first time, and said from memory when the lesson is done again or practised', async () => {
    const player = await learner('saidagain');
    await finished(player, lesson, 20);
    const first = (await open(player, earlier)).exercises.filter((e) => e.type === 'speaking');
    expect(first.map((e) => e.meaning)).toEqual([undefined, undefined]);

    await finished(player, earlier, 1);
    const again = (await open(player, earlier)).exercises.filter((e) => e.type === 'speaking');
    expect(again.map((e) => e.meaning)).toEqual(['Yes, thanks!', undefined]);

    await pool.query(`UPDATE users SET lesson_locale = 'de' WHERE id = $1`, [player.id]);
    const practice = await authed(player, 'POST', '/practice/session', { mode: 'speak' });
    expect(practice.statusCode).toBeLessThan(300);
    const spoken = (practice.json() as View).exercises.find((e) => e.id === line)!;
    expect(spoken).toMatchObject({ meaningLang: 'de', prompt: `Erê, spas ${suffix}!` });
    expect(spoken.meaning).toMatch(/danke/i);
  });
});
