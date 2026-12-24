/**
 * Lesson results and rewards that follow learning, not replays, against real Postgres: first completion (of any
 * version), revealed mistakes, perfect-lesson Zêr at most once per learner and lesson, first-perfect, honest spacing
 * on replays, and speaking kept out of review.
 *
 * The perfect-lesson earning rule is switched off, so a perfect lesson pays none (the last test checks this). The rule can
 * still be switched back on, so this suite enables it for itself to keep covering the once-per-learner payment.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from './repository.js';
import { activate } from '../test/activate.js';
import { switchOnEarnRule } from '../test/earn-rules.js';
import { EarnService } from '../earn/service.js';
import { WalletService } from '../wallet/service.js';
import { lessonCompletionXp } from '../xp/service.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

interface DeliveredExercise {
  id: string;
  options?: string[];
}

describe.skipIf(!DATABASE_URL)('lesson engine (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let repo: ContentRepository;
  let courseId: string;
  let lessonId: string;
  const ex = { mc: '', tr: '', sp: '' };
  const players: Player[] = [];
  const suffix = Date.now().toString(36);
  /** Switches the perfect-lesson rule off again, as it is outside this suite. */
  let perfectRuleOff: () => Promise<void>;

  const authed = (player: Player, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      payload: payload as never,
      headers: { authorization: `Bearer ${player.token}` },
      remoteAddress: '10.31.0.1',
    });

  /** `from` is the address it registers from: sign-ups are limited to five a minute from one. */
  async function register(name: string, from = '10.31.0.2'): Promise<Player> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${suffix}@it.kurda.app`,
        username: `${name}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
      birthYear: 1990,
      birthMonth: 6,
      },
      remoteAddress: from,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    // the perfect-lesson rule pays Zêr, which only members earn
    await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [player.id]);
    players.push(player);
    return player;
  }

  /**
   * Play the lesson once. `right` true answers everything right; false gets the multiple choice wrong, slips a
   * diacritic in the translation and rates the recording "try again".
   */
  async function play(player: Player, right: boolean) {
    const start = await authed(player, 'GET', `/lessons/${lessonId}/session`);
    const sid = start.json().sessionId as string;
    const options = (start.json().exercises as DeliveredExercise[]).find((e) => e.id === ex.mc)!.options!;
    const answers = [
      { exerciseId: ex.mc, answer: { choice: options.indexOf(right ? 'Apple' : 'Water') } },
      { exerciseId: ex.tr, answer: { text: right ? 'sêv' : 'sev' } },
      { exerciseId: ex.sp, answer: { audioKey: `speaking/${sid}.m4a`, selfRating: right ? 'good' : 'retry' } },
    ];
    const graded = [];
    for (const a of answers) graded.push((await authed(player, 'POST', `/sessions/${sid}/answers`, a)).json());
    const results = await authed(player, 'POST', `/sessions/${sid}/complete`);
    return { sid, graded, results: results.json() };
  }

  const zerEarned = async (userId: string, rule: string) =>
    Number(
      (
        await pool.query<{ n: string }>(
          `SELECT COALESCE(SUM(amount), 0)::text n FROM wallet_ledger
           WHERE user_id = $1 AND currency = 'zer' AND reason = $2`,
          [userId, `earn:${rule}`],
        )
      ).rows[0]!.n,
    );

  const reviewState = async (userId: string, itemId: string) =>
    (
      await pool.query<{ repetitions: number; interval_days: number; due_at: Date }>(
        `SELECT repetitions, interval_days, due_at FROM review_items WHERE user_id = $1 AND item_id = $2`,
        [userId, itemId],
      )
    ).rows[0];

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    repo = new ContentRepository(pool);
    perfectRuleOff = await switchOnEarnRule(pool, 'perfect_lesson');

    courseId = await repo.createCourse({ slug: `eng-${suffix}`, titleKu: 'K', titleEn: 'Engine' });
    const unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    lessonId = await repo.createLesson(skillId, 1, 'D', 'Lesson');
    ex.mc = await repo.addExercise(lessonId, 1, 'multiple_choice', {
      prompt: '"Sêv" in English?',
      options: ['Apple', 'Bread', 'Water'],
      correctIndex: 0,
    });
    ex.tr = await repo.addExercise(lessonId, 2, 'translate', { prompt: 'apple', accepted: ['sêv'] });
    ex.sp = await repo.addExercise(lessonId, 3, 'speaking', { prompt: 'Say: I am fine', reference: 'Ez baş im' });
    await repo.publishLesson(lessonId);
  });

  afterAll(async () => {
    await perfectRuleOff();
    // XP and Zêr were awarded → deleting the users cascades into append-only
    // ledgers, which only permit DELETE under the admin flag
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1)`, [players.map((p) => p.id)]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.query(
      `UPDATE lessons SET status = 'archived' WHERE skill_id IN (
         SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`,
      [courseId],
    );
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await app.close();
  });

  let learner: Player;
  let firstTr: Awaited<ReturnType<typeof reviewState>>;

  // deliberately changed (contract 4 §B): first-perfect became a count on the
  // Bêkêmasî badge, read from /me/badges
  it('a perfect first completion is a first completion, pays Zêr and counts as a perfect lesson', async () => {
    learner = await register('eng1');
    const { graded, results } = await play(learner, true);
    expect(graded.map((g) => g.verdict)).toEqual(['correct', 'correct', 'correct']);
    expect(results).toMatchObject({ correct: 3, total: 3, accuracy: 1, firstCompletion: true, mistakes: [] });
    // the only lesson of its chapter ends it; the whole road is the road course's alone
    expect(results).toMatchObject({ place: { unit: 0, title: 'D' }, chapter: { number: 1, title: 'Y', road: false } });

    expect(await zerEarned(learner.id, 'perfect_lesson')).toBe(15);
    const page = await authed(learner, 'GET', '/me/badges');
    const perfect = page.json().badges.find((b: { key: string }) => b.key === 'bekemasi');
    expect(perfect.progress).toBe(1);
  });

  it('a self-rated recording never enters the review schedule; the written answers do', async () => {
    expect(await reviewState(learner.id, ex.sp)).toBeUndefined();
    firstTr = await reviewState(learner.id, ex.tr);
    expect(firstTr).toMatchObject({ repetitions: 1, interval_days: 1 });
    expect(await reviewState(learner.id, ex.mc)).toMatchObject({ repetitions: 1, interval_days: 1 });
  });

  it('a speaking item left in the schedule from before is never served for review', async () => {
    const other = await register('eng0');
    await pool.query(
      `INSERT INTO review_items (user_id, item_id, repetitions, interval_days, easiness, due_at)
       VALUES ($1, $2, 1, 1, 2.5, now() - interval '2 days'), ($1, $3, 1, 1, 2.5, now() - interval '2 days')`,
      [other.id, ex.sp, ex.tr],
    );
    const queue = (await authed(other, 'GET', '/review/queue')).json();
    expect(queue.items.map((i: { itemId: string }) => i.itemId)).toEqual([ex.tr]);
    expect(queue.dueCount).toBe(1);
    const practice = (await authed(other, 'POST', '/practice/session')).json();
    expect(practice.exercises.map((e: { id: string }) => e.id)).toEqual([ex.tr]);
  });

  it('a replay is not a first completion, and its results show the right answers', async () => {
    const { graded, results } = await play(learner, false);
    expect(graded.map((g) => [g.verdict, g.accepted])).toEqual([
      ['wrong', false],
      ['typo', true],
      ['wrong', false],
    ]);
    expect(results.firstCompletion).toBe(false);
    expect(results.mistakes).toEqual([
      { exerciseId: ex.mc, verdict: 'wrong', prompt: '"Sêv" in English?', correction: 'Apple' },
      { exerciseId: ex.sp, verdict: 'wrong', prompt: 'Say: I am fine', correction: 'Ez baş im' },
    ]);
  });

  it('a same-day replay does not stretch an interval, but a wrong answer is a lapse', async () => {
    // the translation was right again an hour later: still the first review's schedule
    const tr = await reviewState(learner.id, ex.tr);
    expect(tr).toEqual(firstTr);
    // the multiple choice was missed: a lapse, whatever the timing
    expect(await reviewState(learner.id, ex.mc)).toMatchObject({ repetitions: 0, interval_days: 1 });
    expect(await reviewState(learner.id, ex.sp)).toBeUndefined();
  });

  it('a perfect replay pays no Zêr: an easy lesson cannot be farmed', async () => {
    const { results } = await play(learner, true);
    expect(results).toMatchObject({ accuracy: 1, firstCompletion: false });
    expect(await zerEarned(learner.id, 'perfect_lesson')).toBe(15);
  });

  it('re-asking for a first completion’s results still says it was the first', async () => {
    const first = await pool.query<{ id: string }>(
      `SELECT id FROM lesson_sessions WHERE user_id = $1 AND lesson_id = $2 ORDER BY completed_at ASC LIMIT 1`,
      [learner.id, lessonId],
    );
    const again = await authed(learner, 'POST', `/sessions/${first.rows[0]!.id}/complete`);
    expect(again.json()).toMatchObject({ firstCompletion: true, xpAwarded: 0 });
    expect(await zerEarned(learner.id, 'perfect_lesson')).toBe(15);
  });

  let legacy: Player;

  /**
   * Zêr once paid per session under the session id must not be paid again under the current per-learner key when the
   * results are asked for again.
   */
  it('re-completing a session paid under the old per-session key pays nothing more', async () => {
    legacy = await register('eng3');
    const start = await authed(legacy, 'GET', `/lessons/${lessonId}/session`);
    const sid = start.json().sessionId as string;
    const options = (start.json().exercises as DeliveredExercise[]).find((e) => e.id === ex.mc)!.options!;
    for (const a of [
      { exerciseId: ex.mc, answer: { choice: options.indexOf('Apple') } },
      { exerciseId: ex.tr, answer: { text: 'sêv' } },
      { exerciseId: ex.sp, answer: { audioKey: `speaking/${sid}.m4a`, selfRating: 'good' } },
    ]) {
      await authed(legacy, 'POST', `/sessions/${sid}/answers`, a);
    }
    // completed and paid the way the route used to do it
    await pool.query(`UPDATE lesson_sessions SET completed_at = now() WHERE id = $1`, [sid]);
    await new EarnService(pool, new WalletService(pool)).grant(legacy.id, 'perfect_lesson', sid);
    expect(await zerEarned(legacy.id, 'perfect_lesson')).toBe(15);

    const again = await authed(legacy, 'POST', `/sessions/${sid}/complete`);
    expect(again.json()).toMatchObject({ accuracy: 1, firstCompletion: true, xpAwarded: 0 });
    expect(await zerEarned(legacy.id, 'perfect_lesson')).toBe(15);
  });

  /** A corrected lesson's new version (new id, same slot) is the lesson the learner already finished. */
  it('a new version of a finished lesson is not a first completion and pays no Zêr again', async () => {
    const unitId = await repo.createUnit(courseId, 2, 'Y2', 'Unit two');
    const skillId = await repo.createSkill(unitId, 1, 'A', 'Water');
    const version = async (accepted: string[]) => {
      const id = await repo.createLessonVersion(skillId, 1, 'Av', 'Water');
      await repo.addExercise(id, 1, 'translate', { prompt: 'water', accepted });
      await repo.publishLesson(id);
      return id;
    };
    const finish = async (lesson: string) => {
      const start = await authed(legacy, 'GET', `/lessons/${lesson}/session`);
      const sid = start.json().sessionId as string;
      for (const e of start.json().exercises as DeliveredExercise[]) {
        await authed(legacy, 'POST', `/sessions/${sid}/answers`, { exerciseId: e.id, answer: { text: 'av' } });
      }
      return { sid, results: (await authed(legacy, 'POST', `/sessions/${sid}/complete`)).json() };
    };
    const before = await zerEarned(legacy.id, 'perfect_lesson');

    const v1 = await version(['av']);
    const first = await finish(v1);
    expect(first.results).toMatchObject({ accuracy: 1, firstCompletion: true, xpAwarded: lessonCompletionXp(1, false) });
    expect(await zerEarned(legacy.id, 'perfect_lesson')).toBe(before + 15);

    const v2 = await version(['av', 'ava']);
    expect(v2).not.toBe(v1);
    const second = await finish(v2);
    expect(second.results).toMatchObject({ accuracy: 1, firstCompletion: false, xpAwarded: lessonCompletionXp(1, true) });
    expect(await zerEarned(legacy.id, 'perfect_lesson')).toBe(before + 15);
    // asked again, the answer is the same
    expect((await authed(legacy, 'POST', `/sessions/${second.sid}/complete`)).json().firstCompletion).toBe(false);
  });

  /**
   * Repeating a finished lesson pays a quarter twice a day, then nothing (contract 4 §L4), and the ledger says what
   * counts for the league.
   */
  it('a lesson finished a third time in a day pays nothing', async () => {
    const repeater = await register('eng_rep');
    const paid: number[] = [];
    for (let i = 0; i < 4; i++) paid.push(((await play(repeater, true)).results as { xpAwarded: number }).xpAwarded);
    expect(paid).toEqual([lessonCompletionXp(1, false), lessonCompletionXp(1, true), lessonCompletionXp(1, true), 0]);
    const ledger = await pool.query<{ amount: number; counted: number }>(
      `SELECT amount, counted FROM xp_ledger WHERE user_id = $1 AND source = 'lesson_complete' ORDER BY created_at`,
      [repeater.id],
    );
    expect(ledger.rows.map((r) => [r.amount, r.counted])).toEqual([
      [20, 20],
      [5, 5],
      [5, 5],
    ]);
  });

  /**
   * The ledger's idempotency key is global, so a key without the learner would pay only the first person ever. Each learner
   * is paid and counted on their own (contract 4 §B: lessons report to the badges, which pay no Zêr).
   */
  it('every learner who finishes a perfect lesson is paid, and counted, on their own', async () => {
    const second = await register('eng2');
    const { results } = await play(second, true);
    expect(results).toMatchObject({ accuracy: 1, firstCompletion: true });
    expect(await zerEarned(second.id, 'perfect_lesson')).toBe(15);
    expect(await zerEarned(second.id, 'achievement_milestone')).toBe(0);
    for (const who of [learner.id, second.id]) {
      const perfect = await pool.query<{ progress: number }>(
        `SELECT progress FROM user_badges WHERE user_id = $1 AND badge_key = 'bekemasi'`,
        [who],
      );
      expect(perfect.rows[0]!.progress).toBeGreaterThanOrEqual(1);
    }
  });

  /**
   * With the rule off, a perfect first completion pays no Zêr; the XP, the first completion and the perfect-lesson
   * badge count are unchanged.
   */
  it('a perfect first completion pays no Zêr while the rule is switched off, as the migration left it', async () => {
    await perfectRuleOff();
    try {
      const plain = await register('eng_off', '10.31.0.3');
      const { results } = await play(plain, true);
      expect(results).toMatchObject({ accuracy: 1, firstCompletion: true, xpAwarded: lessonCompletionXp(1, false) });
      expect(await zerEarned(plain.id, 'perfect_lesson')).toBe(0);
      expect((await new WalletService(pool).balances(plain.id)).zer).toBe(0);
      const page = await authed(plain, 'GET', '/me/badges');
      expect(page.json().badges.find((b: { key: string }) => b.key === 'bekemasi').progress).toBe(1);
    } finally {
      perfectRuleOff = await switchOnEarnRule(pool, 'perfect_lesson');
    }
  });
});
