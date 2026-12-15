/**
 * The difficulty model against real Postgres: a graded first answer in a lesson moves the learner's ability and the
 * exercise's difficulty once, a repeat or a second try moves neither, an exercise enough learners found hard is marked
 * before this learner answers it, the data export holds the learner's ability, and authors see how each exercise went.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { HARD_MIN_ANSWERS, featuresOf, seedDifficulty } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentAdminService } from '../content/admin-service.js';
import { ContentRepository } from '../content/repository.js';
import { exportProgress } from '../gdpr/progress-export.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

interface View {
  sessionId: string;
  exercises: Array<{ id: string; hard?: boolean }>;
}

describe.skipIf(!DATABASE_URL)('the difficulty model (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let repo: ContentRepository;
  let course = '';
  let lesson = '';
  const ex = { typed: '', hard: '', unsure: '', easy: '' };
  const players: Player[] = [];
  const suffix = Date.now().toString(36);
  const typedPayload = { ask: 'to-kurdish', prompt: 'I’m eating bread.', accepted: ['Ez nan dixwim.'] };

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

  const rated = async (exerciseId: string) =>
    (await pool.query(`SELECT difficulty, answers, right_first FROM exercise_difficulty WHERE exercise_id = $1`, [exerciseId])).rows[0] as
      | { difficulty: number; answers: number; right_first: number }
      | undefined;
  const ability = async (player: Player) =>
    (await pool.query(`SELECT ability, answers FROM learner_ability WHERE user_id = $1 AND course_id = $2`, [player.id, course])).rows[0] as
      | { ability: number; answers: number }
      | undefined;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    repo = new ContentRepository(pool);
    course = await repo.createCourse({ slug: `difficulty-${suffix}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'Difficulty' });
    const skill = await repo.createSkill(await repo.createUnit(course, 1, 'Y', 'Unit'), 1, 'B', 'Basics');
    lesson = await repo.createLesson(skill, 1, 'A', 'Bread');
    ex.typed = await repo.addExercise(lesson, 1, 'translate', typedPayload);
    ex.hard = await repo.addExercise(lesson, 2, 'translate', { prompt: 'water', accepted: ['av'] });
    ex.unsure = await repo.addExercise(lesson, 3, 'translate', { prompt: 'milk', accepted: ['şîr'] });
    ex.easy = await repo.addExercise(lesson, 4, 'translate', { prompt: 'sun', accepted: ['roj'] });
    await repo.publishLesson(lesson);
    // what earlier learners showed: one item most found hard, one hard on too few answers to say, one easy
    await pool.query(
      `INSERT INTO exercise_difficulty (exercise_id, difficulty, answers) VALUES ($1, 3, $4), ($2, 3, $5), ($3, -2, $4)`,
      [ex.hard, ex.unsure, ex.easy, HARD_MIN_ANSWERS + 10, HARD_MIN_ANSWERS - 1],
    );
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
    await pool.query(`UPDATE lessons SET status = 'archived' WHERE id = $1`, [lesson]);
    await pool.query(`DELETE FROM courses WHERE id = $1`, [course]);
    await pool.end();
    await app.close();
  });

  it('marks only what enough learners found hard, and only before it is answered', async () => {
    const player = await register('dfhard');
    const view = (await authed(player, 'GET', `/lessons/${lesson}/session`)).json() as View;
    const hard = view.exercises.filter((e) => e.hard).map((e) => e.id);
    expect(hard).toEqual([ex.hard]);
    await authed(player, 'POST', `/sessions/${view.sessionId}/answers`, { exerciseId: ex.hard, answer: { text: 'av' } });
    const resumed = (await authed(player, 'GET', `/lessons/${lesson}/session`)).json() as View;
    expect(resumed.exercises.find((e) => e.id === ex.hard)?.hard).toBeUndefined();
  });

  it('moves the learner and the exercise once per first answer, from the exercise’s seeded guess', async () => {
    const player = await register('dfrate');
    const view = (await authed(player, 'GET', `/lessons/${lesson}/session`)).json() as View;
    const answer = (exerciseId: string, text: string, kind = 'answers') => authed(player, 'POST', `/sessions/${view.sessionId}/${kind}`, { exerciseId, answer: { text } });
    const before = await rated(ex.typed);
    const seed = seedDifficulty(featuresOf('translate', typedPayload, 1));

    expect((await answer(ex.typed, 'Ez nan dixwim.')).json()).toMatchObject({ accepted: true });
    const after = (await rated(ex.typed))!;
    // a first right answer eases the exercise from wherever it stood
    expect(after.answers).toBe((before?.answers ?? 0) + 1);
    expect(after.right_first).toBe((before?.right_first ?? 0) + 1);
    expect(after.difficulty).toBeLessThan(before?.difficulty ?? seed);
    const learned = (await ability(player))!;
    expect(learned.answers).toBe(1);
    expect(learned.ability).toBeGreaterThan(0);

    // the same answer again is a repeat: nothing moves
    expect((await answer(ex.typed, 'Ez nan dixwim.')).json()).toMatchObject({ duplicate: true });
    expect(await rated(ex.typed)).toEqual(after);
    expect(await ability(player)).toEqual(learned);

    // a miss lowers the learner; its second try is practice and moves nothing
    expect((await answer(ex.easy, 'wrong')).json()).toMatchObject({ accepted: false });
    const missed = (await ability(player))!;
    expect(missed.ability).toBeLessThan(learned.ability);
    const easy = (await rated(ex.easy))!;
    expect(easy.difficulty).toBeGreaterThan(-2);
    expect((await answer(ex.easy, 'roj', 'retry')).json()).toMatchObject({ accepted: true });
    expect(await ability(player)).toEqual(missed);
    expect(await rated(ex.easy)).toEqual(easy);
  });

  it('puts the learner’s ability per course in their data export', async () => {
    const player = await register('dfexport');
    const view = (await authed(player, 'GET', `/lessons/${lesson}/session`)).json() as View;
    await authed(player, 'POST', `/sessions/${view.sessionId}/answers`, { exerciseId: ex.easy, answer: { text: 'roj' } });
    const progress = await exportProgress(pool, player.id);
    expect(progress.learnerAbility).toEqual([expect.objectContaining({ course: `difficulty-${suffix}`, answers: 1 })]);
  });
  it('shows authors how each exercise went, and a new draft shows the version learners answered', async () => {
    const admin = new ContentAdminService(pool);
    const record = await admin.record(lesson);
    expect(record.version).toBe(1);
    const at = (position: number) => record.exercises.find((e) => e.position === position);
    // of the course's two exercises with enough answers, the hard one is harder than the other, the easy one than none
    expect(at(2)).toMatchObject({ type: 'translate', harderThan: 0.5 });
    expect(at(2)!.answers).toBeGreaterThanOrEqual(HARD_MIN_ANSWERS);
    expect(at(3)).toMatchObject({ answers: HARD_MIN_ANSWERS - 1, harderThan: null });
    expect(at(4)).toMatchObject({ harderThan: 0 });
    const draft = await admin.editPublished(lesson);
    if (!draft.ok) throw new Error(draft.code);
    const fromDraft = await admin.record(draft.lessonId);
    expect(fromDraft).toEqual(record);
    await pool.query(`DELETE FROM lessons WHERE id = $1`, [draft.lessonId]);
  });
});
