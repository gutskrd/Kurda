/** The human check a challenge verdict asks for, through the real routes against Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('human check before a lesson (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  // the same server with a check configured, so a pass needs a token the check's company accepts
  const checking = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', TURNSTILE_SECRET: 'test-secret' });
  let app: FastifyInstance;
  let strict: FastifyInstance;
  let pool: pg.Pool;
  let token: string;
  let userId: string;
  let courseId: string;
  let lessonId: string;
  const suffix = Date.now().toString(36);

  const authed = (server: FastifyInstance, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    server.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.61.0.1' });
  const challenge = (on: boolean) =>
    pool.query(
      `INSERT INTO bot_scores (user_id, score, tier, challenge) VALUES ($1, 0.5, 'challenge', $2)
       ON CONFLICT (user_id) DO UPDATE SET challenge = $2, status = 'active'`,
      [userId, on],
    );
  const owed = async () => (await pool.query<{ challenge: boolean }>(`SELECT challenge FROM bot_scores WHERE user_id = $1`, [userId])).rows[0]?.challenge;

  beforeAll(async () => {
    app = buildApp(config);
    strict = buildApp(checking);
    await Promise.all([app.ready(), strict.ready()]);
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `check-${suffix}`, titleKu: 'K', titleEn: 'Check' });
    const unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    lessonId = await repo.createLesson(skillId, 1, 'D', 'Lesson');
    await repo.addExercise(lessonId, 1, 'multiple_choice', { prompt: '"Sêv"?', options: ['Apple', 'Bread'], correctIndex: 0 });
    await repo.publishLesson(lessonId);

    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `check_${suffix}@it.kurda.app`, username: `check_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: '10.61.0.2',
    });
    await activate(app, pool, reg);
    token = reg.json().tokens.accessToken;
    userId = reg.json().user.id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await pool.query(
      `UPDATE lessons SET status = 'archived' WHERE skill_id IN (SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`,
      [courseId],
    );
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await Promise.all([app.close(), strict.close()]);
  });

  it('holds back a new lesson and a new review until the check is passed, then lets both start', async () => {
    await challenge(true);
    const lesson = await authed(app, 'GET', `/lessons/${lessonId}/session`);
    expect(lesson.statusCode).toBe(403);
    expect(lesson.json().code).toBe('HUMAN_CHECK_REQUIRED');
    const review = await authed(app, 'POST', '/practice/session', {});
    expect(review.statusCode).toBe(403);
    expect(review.json().code).toBe('HUMAN_CHECK_REQUIRED');
    expect((await authed(app, 'GET', '/antibot/challenge')).json()).toEqual({ required: true });

    // without a configured check, as in development, sending is passing
    const pass = await authed(app, 'POST', '/antibot/challenge', {});
    expect(pass.statusCode).toBe(200);
    expect(pass.json()).toEqual({ required: false });
    expect(await owed()).toBe(false);
    expect((await authed(app, 'GET', `/lessons/${lessonId}/session`)).statusCode).toBe(200);
    expect((await authed(app, 'POST', '/practice/session', {})).statusCode).toBe(200);
  });

  it('keeps the hold when no token comes with the pass, where a check is configured', async () => {
    await challenge(true);
    const refused = await authed(strict, 'POST', '/antibot/challenge', {});
    expect(refused.statusCode).toBe(403);
    expect(refused.json().code).toBe('CHALLENGE_FAILED');
    expect(await owed()).toBe(true);
    expect((await authed(strict, 'GET', `/lessons/${lessonId}/session`)).json().code).toBe('HUMAN_CHECK_REQUIRED');
  });

  it('answers a pass from an account that owes nothing without asking the check’s company', async () => {
    await challenge(false);
    const pass = await authed(strict, 'POST', '/antibot/challenge', {});
    expect(pass.statusCode).toBe(200);
    expect(pass.json()).toEqual({ required: false });
  });
});
