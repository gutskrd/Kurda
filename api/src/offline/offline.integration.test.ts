/**
 * Offline lessons against real Postgres: a member downloads a unit with its answer checks and recordings, anyone else is
 * refused, and a lesson played offline is graded again on the server and counted once, against the version that was
 * downloaded, however often it is sent or whatever the phone claims.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { HEART_FREE_DAYS, gradeAnswer, localDay, type OfflineAttempt, type OfflineExercise, type OfflineUnit } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { bornYearsAgo } from '../test/age.js';
import { ContentRepository } from '../content/repository.js';
import { activate } from '../test/activate.js';
import { removeCourses } from '../test/courses.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('offline lessons (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let repo: ContentRepository;
  let courseId: string;
  let unitId: string;
  let skillId: string;
  let lessonId: string;
  const players: Player[] = [];
  const suffix = Date.now().toString(36);
  const recording = `https://media.example.test/offline-${suffix}.mp3`;

  const authed = (player: Player, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${player.token}` }, remoteAddress: '10.41.0.1' });

  /** A learner past their first week, as lessons with hearts need, unless `days` says how long ago they joined. */
  async function register(name: string, member: boolean, days = HEART_FREE_DAYS + 1): Promise<Player> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${suffix}@it.kurda.app`, username: `${name}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: `10.41.1.${players.length + 1}`,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    if (member) await pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [player.id]);
    await pool.query(`UPDATE users SET created_at = now() - make_interval(days => $2) WHERE id = $1`, [player.id, days]);
    players.push(player);
    return player;
  }

  const lessonXp = async (userId: string) =>
    Number((await pool.query<{ n: string }>(`SELECT COALESCE(SUM(amount), 0)::text n FROM xp_ledger WHERE user_id = $1`, [userId])).rows[0]!.n);

  /** Answers to every exercise of a downloaded lesson, right or wrong by the download's own checks. */
  function answersFor(exercises: OfflineExercise[], right: boolean, at: string): OfflineAttempt['answers'] {
    return exercises.map((ex) => {
      const check = ex.check;
      let answer: unknown;
      if (check.type === 'multiple_choice' || check.type === 'conversation') answer = { choice: right ? check.correct : (check.correct + 1) % (ex.options?.length ?? 2) };
      else if (check.type === 'speaking') answer = { selfRating: right ? 'good' : 'retry' };
      else if (check.type === 'match_pairs') answer = { matches: right ? check.pairs : [] };
      else if ('accepted' in check) answer = { text: right ? check.accepted[0] : 'nothing like it' };
      return { exerciseId: ex.id, answer, answeredAt: at };
    });
  }

  function attempt(unit: OfflineUnit, answers: OfflineAttempt['answers'], times: { started?: Date; finished?: Date } = {}): OfflineAttempt {
    const finished = times.finished ?? new Date();
    const started = times.started ?? new Date(finished.getTime() - 3 * 60_000);
    return {
      attemptId: crypto.randomUUID(),
      downloadId: unit.downloadId,
      lessonId: unit.lessons[0]!.lessonId,
      startedAt: started.toISOString(),
      finishedAt: finished.toISOString(),
      sentAt: new Date().toISOString(),
      answers,
    };
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `off-${suffix}`, titleKu: 'K', titleEn: 'Offline' });
    unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    lessonId = await repo.createLesson(skillId, 1, 'D', 'Lesson');
    await repo.addExercise(lessonId, 1, 'multiple_choice', { prompt: '"Sêv" in English?', options: ['Apple', 'Bread', 'Water'], correctIndex: 0 });
    await repo.addExercise(lessonId, 2, 'translate', { prompt: 'apple', accepted: ['sêv'] });
    await repo.addExercise(lessonId, 3, 'listening', { accepted: ['Navê min Hamo ye.'] });
    await repo.addExercise(lessonId, 4, 'speaking', { prompt: 'Say: I am fine', reference: 'Ez baş im' });
    await repo.publishLesson(lessonId);
    await pool.query(`INSERT INTO media_uploads (key, content_type, content_length, confirmed_at) VALUES ($1, 'audio/mpeg', 4321, now())`, [`offline-${suffix}`]);
    await pool.query(
      `INSERT INTO lesson_audio (key, text, media_key, url, content_type, duration_ms) VALUES ('navê min hamo ye', 'Navê min Hamo ye.', $1, $2, 'audio/mpeg', 1500)
       ON CONFLICT (key) DO UPDATE SET media_key = EXCLUDED.media_key, url = EXCLUDED.url`,
      [`offline-${suffix}`, recording],
    );
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1)`, [players.map((p) => p.id)]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.query(`DELETE FROM lesson_audio WHERE url = $1`, [recording]);
    await pool.query(`DELETE FROM media_uploads WHERE key = $1`, [`offline-${suffix}`]);
    await removeCourses(pool, [courseId]);
    await pool.end();
    await app.close();
  });

  let member: Player;
  let unit: OfflineUnit;

  it('gives a member the unit’s lessons as a session shows them, with what grading needs and the recordings to save', async () => {
    member = await register('offm', true);
    const res = await authed(member, 'GET', `/offline/units/${unitId}`);
    expect(res.statusCode).toBe(200);
    unit = res.json() as OfflineUnit;
    expect(unit).toMatchObject({ unitId, courseId, title: 'Unit', lessonLang: 'en', hearts: true });
    expect(unit.lessons.map((l) => l.lessonId)).toEqual([lessonId]);
    const [mc, tr, li, sp] = unit.lessons[0]!.exercises;
    // shown as a session shows them: never the stored answer fields
    expect(mc).not.toHaveProperty('correctIndex');
    expect(tr).not.toHaveProperty('accepted');
    expect(mc!.options).toHaveLength(3);
    expect(mc!.check).toEqual({ type: 'multiple_choice', correct: mc!.options!.indexOf('Apple'), correction: 'Apple' });
    expect(tr!.check).toEqual({ type: 'translate', accepted: ['sêv'] });
    expect(li).toMatchObject({ audioUrl: recording, check: { type: 'listening' } });
    expect(sp!.check).toEqual({ type: 'speaking', reference: 'Ez baş im' });
    expect(unit.audio).toEqual([{ url: recording, bytes: 4321 }]);
    expect(unit.bytes).toBeGreaterThan(4321);
    // the phone grades with the same function the server does
    expect(gradeAnswer(mc!.check, { choice: mc!.options!.indexOf('Apple') })).toMatchObject({ verdict: 'correct', accepted: true });
  });

  it('refuses anyone who is not a member, saying why', async () => {
    const free = await register('offf', false);
    const res = await authed(free, 'GET', `/offline/units/${unitId}`);
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('OFFLINE_MEMBERS_ONLY');
    expect(res.body).not.toContain('sêv');
  });

  let first: OfflineAttempt;
  let xpAfterFirst = 0;

  it('counts a lesson played offline as a lesson finished now, once', async () => {
    first = attempt(unit, answersFor(unit.lessons[0]!.exercises, true, new Date(Date.now() - 60_000).toISOString()));
    const res = await authed(member, 'POST', '/offline/attempts', first);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.duplicate).toBe(false);
    expect(body.results).toMatchObject({ correct: 4, total: 4, accuracy: 1, firstCompletion: true, mistakes: [] });
    expect(body.results.xpAwarded).toBeGreaterThan(0);
    expect(body.results.streak.current).toBe(1);
    xpAfterFirst = await lessonXp(member.id);
    expect(xpAfterFirst).toBe(body.results.xpAwarded);
    const map = (await authed(member, 'GET', `/courses/${courseId}/map`)).json();
    expect(map.units[0].skills[0].lessons[0]).toMatchObject({ lessonId, completed: true, times: 1 });
  });

  it('answers a second sending of the same attempt with the same results and no more XP', async () => {
    const again = await authed(member, 'POST', '/offline/attempts', first);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ duplicate: true, results: { correct: 4, total: 4, firstCompletion: true } });
    expect(await lessonXp(member.id)).toBe(xpAfterFirst);
    // two at once are still one
    const both = await Promise.all([authed(member, 'POST', '/offline/attempts', first), authed(member, 'POST', '/offline/attempts', first)]);
    expect(both.map((r) => r.json().duplicate)).toEqual([true, true]);
    expect(await lessonXp(member.id)).toBe(xpAfterFirst);
    const sessions = await pool.query(`SELECT 1 FROM lesson_sessions WHERE user_id = $1`, [member.id]);
    expect(sessions.rowCount).toBe(1);
  });

  it('grades every answer itself: a tampered choice or text is wrong whatever the phone said', async () => {
    const exercises = unit.lessons[0]!.exercises;
    const mc = exercises[0]!;
    // the authored place of the right option, which only a phone guessing at the shuffle would send
    const tampered = answersFor(exercises, true, new Date().toISOString()).map((a, i) =>
      i === 0 ? { ...a, answer: { choice: (mc.options!.indexOf('Apple') + 1) % 3 } } : i === 1 ? { ...a, answer: { text: 'banana' } } : a,
    );
    const res = await authed(member, 'POST', '/offline/attempts', attempt(unit, tampered));
    expect(res.statusCode).toBe(200);
    expect(res.json().results).toMatchObject({ correct: 2, total: 4, firstCompletion: false });
    expect(res.json().results.mistakes.map((m: { correction?: string }) => m.correction)).toEqual(['Apple', 'sêv']);
  });

  it('refuses a lesson played with hearts whose hearts ran out, as no potion works offline, and counts one that kept one', async () => {
    const exercises = unit.lessons[0]!.exercises;
    const now = new Date().toISOString();
    const right = answersFor(exercises, true, now);
    const wrong = answersFor(exercises, false, now);
    const out = await authed(member, 'POST', '/offline/attempts', { ...attempt(unit, wrong), hearts: true });
    expect(out.statusCode).toBe(422);
    expect(out.json().code).toBe('OFFLINE_OUT_OF_HEARTS');
    // two misses, and the spoken one rated "again" costs nothing, so a heart is left
    const kept = [wrong[0]!, wrong[1]!, right[2]!, wrong[3]!];
    const res = await authed(member, 'POST', '/offline/attempts', { ...attempt(unit, kept), hearts: true });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().results).toMatchObject({ correct: 1, hearts: { left: 1, max: 3 } });
    // the same misses from an app without hearts count as they always did
    const old = await authed(member, 'POST', '/offline/attempts', attempt(unit, wrong));
    expect(old.statusCode).toBe(200);
    expect(old.json().results.hearts).toBeUndefined();
  });

  it('downloads a learner’s first week without hearts, and counts a lesson whatever its misses', async () => {
    const fresh = await register('offw', true, 1);
    const res = await authed(fresh, 'GET', `/offline/units/${unitId}`);
    expect(res.statusCode).toBe(200);
    const theirs = res.json() as OfflineUnit;
    expect(theirs.hearts).toBe(false);
    // even an attempt that says it was played with them, from an app that played them anyway
    const wrong = answersFor(theirs.lessons[0]!.exercises, false, new Date().toISOString());
    const sent = await authed(fresh, 'POST', '/offline/attempts', { ...attempt(theirs, wrong), hearts: true });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json().results.hearts).toBeUndefined();
  });

  it('refuses an answer for an exercise outside the lesson, and a download that is someone else’s', async () => {
    const stray = [...answersFor(unit.lessons[0]!.exercises, true, new Date().toISOString()), { exerciseId: crypto.randomUUID(), answer: {}, answeredAt: new Date().toISOString() }];
    const res = await authed(member, 'POST', '/offline/attempts', attempt(unit, stray));
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('OFFLINE_ATTEMPT_INVALID');

    const other = await register('offo', true);
    const theirs = await authed(other, 'POST', '/offline/attempts', attempt(unit, answersFor(unit.lessons[0]!.exercises, true, new Date().toISOString())));
    expect(theirs.statusCode).toBe(404);
    expect(theirs.json().code).toBe('OFFLINE_DOWNLOAD_NOT_FOUND');
  });

  it('refuses an attempt finished too long ago, or dated before its download', async () => {
    // a download kept on the phone for three weeks, and a lesson played from it the day after
    const kept = (await authed(member, 'GET', `/offline/units/${unitId}`)).json() as OfflineUnit;
    await pool.query(`UPDATE offline_downloads SET created_at = now() - interval '21 days' WHERE id = $1`, [kept.downloadId]);
    const old = new Date(Date.now() - 20 * 86_400_000);
    const stale = attempt(kept, answersFor(kept.lessons[0]!.exercises, true, old.toISOString()), { finished: old });
    const res = await authed(member, 'POST', '/offline/attempts', stale);
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('OFFLINE_ATTEMPT_TOO_OLD');

    // within the limit, but before this download was made
    const early = new Date(Date.now() - 3 * 86_400_000);
    const before = attempt(unit, answersFor(unit.lessons[0]!.exercises, true, early.toISOString()), { finished: early });
    const refused = await authed(member, 'POST', '/offline/attempts', before);
    expect(refused.statusCode).toBe(422);
    expect(refused.json().code).toBe('OFFLINE_ATTEMPT_INVALID');
  });

  it('reads a phone’s times on the server’s clock, so a phone set a day wrong is still counted', async () => {
    const skew = 86_400_000;
    const sent = new Date(Date.now() + skew);
    const answers = answersFor(unit.lessons[0]!.exercises, true, new Date(sent.getTime() - 60_000).toISOString());
    const res = await authed(member, 'POST', '/offline/attempts', {
      ...attempt(unit, answers, { started: new Date(sent.getTime() - 120_000), finished: sent }),
      sentAt: sent.toISOString(),
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().duplicate).toBe(false);
  });

  it('adds a lesson played offline to a supervised learner’s day, and downloads nothing while Hevalo rests for them', async () => {
    const make = async (name: string, years: number): Promise<Player> => {
      const birth = bornYearsAgo(years);
      const r = await pool.query<{ id: string }>(
        `INSERT INTO users (email, username, birth_year, birth_month, email_verified_at, premium_until) VALUES ($1, $2, $3, $4, now(), now() + interval '30 days') RETURNING id`,
        [`${name}_${suffix}@it.kurda.app`, `${name}_${suffix}`, birth.birthYear, birth.birthMonth],
      );
      const player = { id: r.rows[0]!.id, token: await issueAccessToken(config, { sub: r.rows[0]!.id, ver: 0 }) };
      players.push(player);
      return player;
    };
    const teen = await make('offt', 15);
    const parent = await make('offp', 40);
    await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parent.id, teen.id]);
    await pool.query(`INSERT INTO parental_controls (teen_id, daily_limit_minutes) VALUES ($1, 60)`, [teen.id]);
    const theirs = (await authed(teen, 'GET', `/offline/units/${unitId}`)).json() as OfflineUnit;
    const finished = new Date();
    const sent = await authed(teen, 'POST', '/offline/attempts', attempt(theirs, answersFor(theirs.lessons[0]!.exercises, true, finished.toISOString()), { finished }));
    expect(sent.statusCode).toBe(200);
    const usage = await pool.query<{ minutes: number }>(`SELECT minutes FROM parental_usage WHERE teen_id = $1 AND day = $2`, [teen.id, localDay(new Date(), 'UTC')]);
    expect(usage.rows[0]?.minutes).toBe(3);

    // the day's minutes used up: no new download, though a lesson already played is still sent
    await pool.query(`UPDATE parental_controls SET daily_limit_minutes = 3 WHERE teen_id = $1`, [teen.id]);
    const resting = await authed(teen, 'GET', `/offline/units/${unitId}`);
    expect(resting.statusCode).toBe(403);
    expect(resting.json().code).toBe('PARENTAL_PAUSED');
    const later = await authed(teen, 'POST', '/offline/attempts', attempt(theirs, answersFor(theirs.lessons[0]!.exercises, true, new Date().toISOString())));
    expect(later.statusCode).toBe(200);
  });

  it('grades against the version downloaded, after the lesson has changed on the road', async () => {
    const v2 = await repo.createLessonVersion(skillId, 1, 'D', 'Lesson');
    await repo.addExercise(v2, 1, 'translate', { prompt: 'bread', accepted: ['nan'] });
    await repo.publishLesson(v2);
    const res = await authed(member, 'POST', '/offline/attempts', attempt(unit, answersFor(unit.lessons[0]!.exercises, true, new Date().toISOString())));
    expect(res.statusCode).toBe(200);
    expect(res.json().results).toMatchObject({ correct: 4, total: 4, accuracy: 1 });
    // a new download carries the new version
    const fresh = (await authed(member, 'GET', `/offline/units/${unitId}`)).json() as OfflineUnit;
    expect(fresh.lessons.map((l) => l.lessonId)).toEqual([v2]);
  });
});
