/**
 * Lessons and practice an app judges itself, against real Postgres: the checks come only when asked for, answers sent
 * together with the finish earn, schedule and rate exactly what the same answers sent one by one do, each is dated when
 * it was given, and a sending or a finish that comes twice counts once.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { GIVEN_MAX, HEART_FREE_DAYS, LESSON_HEARTS, gradeAnswer, type GivenAnswer, type JudgedExercise } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { queriesDuring } from '../test/query-count.js';
import { ContentRepository } from './repository.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

interface View {
  sessionId: string;
  exercises: JudgedExercise[];
  answered: Record<string, { verdict: string; accepted: boolean }>;
  hearts?: { left: number; max: number };
}

describe.skipIf(!DATABASE_URL)('a lesson the app judges itself (integration)', () => {
  let app: FastifyInstance;
  let pool: pg.Pool;
  let courseId: string;
  let lessonId: string;
  const words: Array<{ id: string; word: string }> = [];
  const players: Player[] = [];
  const suffix = Date.now().toString(36);

  const call = (who: Player, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${who.token}` }, remoteAddress: '10.243.0.1' });

  /** A learner past their first week, as hearts need. */
  async function register(name: string): Promise<Player> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${suffix}@it.kurda.app`, username: `${name}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, ...bornYearsAgo(30) },
      remoteAddress: `10.243.1.${players.length + 1}`,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    players.push(player);
    await pool.query(`UPDATE users SET created_at = now() - make_interval(days => $2) WHERE id = $1`, [player.id, HEART_FREE_DAYS + 1]);
    return player;
  }

  const open = async (who: Player, query = '?checks=1'): Promise<View> => (await call(who, 'GET', `/lessons/${lessonId}/session${query}`)).json();
  /** An answer to each exercise in turn, wrong for the places named, given a few seconds apart up to now. */
  const answersTo = (exercises: readonly JudgedExercise[], wrong: readonly number[] = []): GivenAnswer[] =>
    exercises.map((ex, i) => {
      const word = words.find((w) => w.id === ex.id);
      const right = word ? { text: word.word } : { choice: ex.options!.indexOf('av') };
      return { exerciseId: ex.id, answer: wrong.includes(i) ? (word ? { text: 'xelet' } : { choice: ex.options!.indexOf('nan') }) : right, ago: (exercises.length - i) * 4000 };
    });
  const oneByOne = async (who: Player, path: string, answers: readonly GivenAnswer[]) => {
    for (const { exerciseId, answer } of answers) expect((await call(who, 'POST', `${path}/answers`, { exerciseId, answer })).statusCode).toBe(200);
  };
  /** What an answer taught the app: when each item comes up again and how able the learner is taken to be. */
  const learnt = async (who: Player) => ({
    items: (
      await pool.query(`SELECT item_id, repetitions, interval_days, easiness FROM review_items WHERE user_id = $1 ORDER BY item_id`, [who.id])
    ).rows,
    able: (await pool.query(`SELECT answers FROM learner_ability WHERE user_id = $1`, [who.id])).rows,
  });
  const givenAt = async (sessionId: string) =>
    (
      await pool.query<{ exercise_id: string; since: number }>(
        `SELECT a.exercise_id, extract(epoch FROM a.answered_at - s.started_at)::float8 AS since
           FROM session_answers a JOIN lesson_sessions s ON s.id = a.session_id WHERE s.id = $1 ORDER BY a.answered_at`,
        [sessionId],
      )
    ).rows;

  beforeAll(async () => {
    app = buildApp(loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `judged-${suffix}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'Judged' });
    const skillId = await repo.createSkill(await repo.createUnit(courseId, 1, 'Y', 'Unit'), 1, 'B', 'Basics');
    lessonId = await repo.createLesson(skillId, 1, 'D', 'Lesson');
    await repo.addExercise(lessonId, 1, 'multiple_choice', { prompt: 'Water?', options: ['av', 'nan', 'çay'], correctIndex: 0 });
    for (const [i, word] of ['sêv', 'nan', 'av', 'şîr', 'çay', 'penîr'].entries()) {
      words.push({ id: await repo.addExercise(lessonId, i + 2, 'translate', { prompt: `word ${i}`, accepted: [word] }), word });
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
    await pool.query(`UPDATE lessons SET status = 'archived' WHERE id = $1`, [lessonId]);
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await app.close();
  });

  it('sends the checks only to an app that asks for them, and they judge as the server does', async () => {
    const who = await register('jasked');
    const plain = await open(who, '');
    expect(plain.exercises.every((ex) => !('check' in ex) && !('afterAnswer' in ex))).toBe(true);

    const view = await open(who);
    expect(view.sessionId).toBe(plain.sessionId);
    for (const { exerciseId, answer } of answersTo(view.exercises, [0, 2])) {
      const here = gradeAnswer(view.exercises.find((ex) => ex.id === exerciseId)!.check, answer);
      const there = (await call(who, 'POST', `/sessions/${view.sessionId}/answers`, { exerciseId, answer })).json();
      expect(there).toMatchObject({ verdict: here.verdict, accepted: here.accepted });
      expect(there.correction).toEqual(here.correction);
    }
  });

  it('earns, schedules and rates the same for answers sent with the finish as for answers sent one by one', async () => {
    const [ana, bo] = [await register('jone'), await register('jall')];
    const [each, all] = [await open(ana), await open(bo)];
    await oneByOne(ana, `/sessions/${each.sessionId}`, answersTo(each.exercises, [1, 3]));
    const first = await call(ana, 'POST', `/sessions/${each.sessionId}/complete`);
    const second = await call(bo, 'POST', `/sessions/${all.sessionId}/complete`, { answers: answersTo(all.exercises, [1, 3]) });
    expect([first.statusCode, second.statusCode]).toEqual([200, 200]);
    const told = ({ correct, total, accuracy, xpAwarded, mistakes }: Record<string, unknown>) => ({ correct, total, accuracy, xpAwarded, mistakes });
    expect(told(second.json())).toEqual(told(first.json()));
    expect(second.json()).toMatchObject({ correct: 5, total: 7 });
    expect(await learnt(bo)).toEqual(await learnt(ana));
    expect((await learnt(bo)).items).toHaveLength(7);
  });

  it('counts a finish sent twice once, whatever its second sending says', async () => {
    const who = await register('jtwice');
    const view = await open(who);
    const done = await call(who, 'POST', `/sessions/${view.sessionId}/complete`, { answers: answersTo(view.exercises, [0]) });
    const again = await call(who, 'POST', `/sessions/${view.sessionId}/complete`, { answers: answersTo(view.exercises) });
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ correct: done.json().correct, total: 7 });
    expect((await pool.query(`SELECT count(*)::int AS n FROM xp_ledger WHERE user_id = $1 AND ref_id = $2`, [who.id, view.sessionId])).rows[0].n).toBe(1);
  });

  it('keeps what is sent as the learner leaves, once, for the lesson opened again', async () => {
    const who = await register('jleave');
    const view = await open(who);
    const given = answersTo(view.exercises, [1]);
    const put = () => call(who, 'PUT', `/sessions/${view.sessionId}/answers`, { answers: given.slice(0, 3) });
    expect((await put()).json()).toEqual({ kept: 3 });
    expect((await put()).json()).toEqual({ kept: 0 });
    const back = await open(who);
    expect(Object.keys(back.answered).sort()).toEqual(given.slice(0, 3).map((g) => g.exerciseId).sort());
    expect(back.answered[given[1]!.exerciseId]!.accepted).toBe(false);
    // A first answer stays the first, also when a later sending names the exercise again.
    const right = answersTo(view.exercises);
    const done = await call(who, 'POST', `/sessions/${view.sessionId}/complete`, { answers: right });
    expect(done.json()).toMatchObject({ correct: 6, total: 7 });
  });

  it('dates each answer when it was given, and none before the lesson began', async () => {
    const who = await register('jwhen');
    const view = await open(who);
    await pool.query(`UPDATE lesson_sessions SET started_at = now() - interval '1 minute' WHERE id = $1`, [view.sessionId]);
    const [first, second, third] = view.exercises.map((ex) => ex.id);
    const given = answersTo(view.exercises).slice(0, 3);
    const ago = [3_600_000, 20_000, 5_000];
    await call(who, 'PUT', `/sessions/${view.sessionId}/answers`, { answers: given.map((g, i) => ({ ...g, ago: ago[i] })) });
    const at = await givenAt(view.sessionId);
    expect(at.map((a) => a.exercise_id)).toEqual([first, second, third]);
    expect(at[0]!.since).toBe(0);
    expect(at[2]!.since - at[1]!.since).toBeCloseTo(15, 1);
  });

  it('stops at the answer that takes the last heart, as when each is sent as it is given', async () => {
    const who = await register('jhearts');
    const view = await open(who, '?hearts=1&checks=1');
    expect(view.hearts).toEqual({ left: LESSON_HEARTS, max: LESSON_HEARTS });
    const all = view.exercises.map((_, i) => i);
    const done = await call(who, 'POST', `/sessions/${view.sessionId}/complete`, { answers: answersTo(view.exercises, all) });
    expect(done.statusCode).toBe(409);
    expect(done.json().code).toBe('OUT_OF_HEARTS');
    const back = await open(who, '?hearts=1&checks=1');
    expect(Object.keys(back.answered)).toHaveLength(LESSON_HEARTS);
    expect(back.hearts!.left).toBe(0);
    // Started again it comes with its checks, if asked for.
    const again = await call(who, 'POST', `/sessions/${view.sessionId}/restart?checks=1`);
    expect(again.json().exercises.every((ex: JudgedExercise) => 'check' in ex)).toBe(true);
  });

  it('takes no answer to an exercise the lesson does not ask, from another learner, or more than a session holds', async () => {
    const [who, other] = [await register('jmine'), await register('jother')];
    const view = await open(who);
    const given = answersTo(view.exercises);
    const strange = { exerciseId: crypto.randomUUID(), answer: { text: 'av' }, ago: 0 };
    expect((await call(who, 'PUT', `/sessions/${view.sessionId}/answers`, { answers: [given[0], strange] })).statusCode).toBe(404);
    expect((await call(other, 'PUT', `/sessions/${view.sessionId}/answers`, { answers: given })).statusCode).toBe(404);
    expect((await call(who, 'PUT', `/sessions/${view.sessionId}/answers`, { answers: Array(GIVEN_MAX + 1).fill(given[0]) })).statusCode).toBe(400);
    expect((await call(who, 'PUT', `/sessions/${view.sessionId}/answers`, { answers: [{ ...given[0], ago: -1 }] })).statusCode).toBe(400);
    expect((await open(who)).answered).toEqual({});
  });

  it('costs the database no more for many answers than for few', async () => {
    const [few, many] = [await register('jfew'), await register('jmany')];
    const cost = async (who: Player, n: number) => {
      const view = await open(who);
      const body = { answers: answersTo(view.exercises).slice(0, n) };
      return (await queriesDuring(pool, () => call(who, 'PUT', `/sessions/${view.sessionId}/answers`, body))).count;
    };
    const [two, seven] = [await cost(few, 2), await cost(many, 7)];
    expect(seven).toBe(two);
    expect(seven).toBeLessThanOrEqual(16);
  });

  it('practises by the same rules', async () => {
    const [ana, bo] = [await register('pone'), await register('pall')];
    const exerciseIds = words.map((w) => w.id);
    // Only what a learner has met can be practised.
    for (const who of [ana, bo]) {
      await pool.query(`INSERT INTO review_items (user_id, item_id, repetitions, interval_days, easiness, due_at) SELECT $1, unnest($2::text[]), 1, 1, 2.5, now()`, [who.id, exerciseIds]);
    }
    const begin = async (who: Player, query = '?checks=1') => (await call(who, 'POST', `/practice/session${query}`, { exerciseIds })).json() as View;
    const each = await begin(ana, '');
    expect(each.exercises.every((ex) => !('check' in ex))).toBe(true);
    const all = await begin(bo);
    expect(all.exercises.every((ex) => 'check' in ex)).toBe(true);

    await oneByOne(ana, `/practice/sessions/${each.sessionId}`, answersTo(each.exercises, [1]));
    const first = await call(ana, 'POST', `/practice/sessions/${each.sessionId}/complete`);
    const given = answersTo(all.exercises, [1]);
    expect((await call(bo, 'PUT', `/practice/sessions/${all.sessionId}/answers`, { answers: given.slice(0, 2) })).json()).toEqual({ kept: 2 });
    const back = (await call(bo, 'GET', `/practice/sessions/${all.sessionId}?checks=1`)).json() as View;
    expect(Object.keys(back.answered)).toHaveLength(2);
    const second = await call(bo, 'POST', `/practice/sessions/${all.sessionId}/complete`, { answers: given });
    expect(second.json()).toMatchObject({ correct: 5, total: 6, xpAwarded: first.json().xpAwarded });
    expect(await learnt(bo)).toEqual(await learnt(ana));
    // Sent again, the finish changes nothing.
    const again = await call(bo, 'POST', `/practice/sessions/${all.sessionId}/complete`, { answers: answersTo(all.exercises) });
    expect(again.json()).toMatchObject({ correct: 5, total: 6 });
    expect((await call(bo, 'PUT', `/practice/sessions/${all.sessionId}/answers`, { answers: [{ exerciseId: crypto.randomUUID(), answer: {}, ago: 0 }] })).statusCode).toBe(409);
  });
});
