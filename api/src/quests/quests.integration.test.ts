/**
 * Daily quests through the real routes against real Postgres: the day's three made on first look, moved by learning
 * lessons and practice, chests opened once for Zêr, and the streak days a session's results carry.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { CHEST_GEWHER_FIXED, FIRST_CHEST_GEWHER, type ChestTier, type QuestKind, type QuestStep } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { PracticeService } from '../practice/service.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { addXp, removeLearners } from '../test/progress.js';
import { WalletService } from '../wallet/service.js';
import { localDate, shiftDate } from '../streaks/streak-logic.js';
import { CHEST_ZER_FIXED, chestAmount, chestGems, chestHolds, chestTier, pickQuests, questId } from './daily.js';
import { DailyQuestService, QUEST_LEDGER_REASON, moveQuests } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Learner {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('daily quests (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  // a network of its own per run: sign-up caps accounts per network
  const net = 30 + Math.floor(Math.random() * 200);
  let registered = 0;
  let courseId = '';
  let unitId = '';
  /** Three similar lessons, so playing each once never meets the repeat rule: two listening items, then two to translate. */
  const lessons: Array<{ id: string; exercises: string[] }> = [];

  async function learner(tag: string, timezone = 'UTC'): Promise<Learner> {
    registered += 1;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `dq_${tag}_${suffix}@it.kurda.app`,
        username: `dq_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(30),
      },
      remoteAddress: `10.${net}.${registered}.1`,
    });
    expect(res.statusCode, res.body).toBe(201);
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    await pool.query(`UPDATE users SET timezone = $2 WHERE id = $1`, [id, timezone]);
    return { id, token: res.json().tokens.accessToken as string };
  }

  const call = (who: Learner, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${who.token}` }, remoteAddress: `10.${net}.200.1` });

  const today = (timezone = 'UTC') => localDate(new Date(), timezone);

  /** Start `lesson`, answer its first `answered` items (right, or with `wrong`), and finish it. */
  async function playLesson(who: Learner, lesson: { id: string; exercises: string[] }, answered = lesson.exercises.length, wrong = new Set<number>()) {
    const start = await call(who, 'GET', `/lessons/${lesson.id}/session`);
    expect(start.statusCode, start.body).toBe(200);
    const sessionId = start.json().sessionId as string;
    for (const [i, exerciseId] of lesson.exercises.slice(0, answered).entries()) {
      const res = await call(who, 'POST', `/sessions/${sessionId}/answers`, { exerciseId, answer: { text: wrong.has(i) ? 'nan' : 'sêv' } });
      expect(res.statusCode, res.body).toBe(200);
    }
    const done = await call(who, 'POST', `/sessions/${sessionId}/complete`);
    expect(done.statusCode, done.body).toBe(200);
    return { sessionId, body: done.json() };
  }

  /** A finished practice session over `ids` (a jump-ahead test with `jump`), every item answered right. */
  async function playPractice(who: Learner, ids: string[], jump = false) {
    const practice = new PracticeService(pool);
    const session = await practice.begin(who.id, ids, jump ? { courseId, unitId, position: 1 } : undefined);
    for (const exerciseId of ids) {
      const res = await call(who, 'POST', `/practice/sessions/${session!.sessionId}/answers`, { exerciseId, answer: { text: 'sêv' } });
      expect(res.statusCode, res.body).toBe(200);
    }
    const done = await call(who, 'POST', `/practice/sessions/${session!.sessionId}/complete`);
    expect(done.statusCode, done.body).toBe(200);
    return done.json();
  }

  /** Give a learner these quests for `day` (today by default), as if the day had begun with them. */
  async function seed(who: Learner, quests: Array<[QuestKind, number]>, day = today()) {
    await pool.query(`DELETE FROM user_quests WHERE user_id = $1 AND day = $2`, [who.id, day]);
    for (const [kind, target] of quests) {
      await pool.query(`INSERT INTO user_quests (user_id, day, kind, target, chest) VALUES ($1, $2, $3, $4, $5)`, [
        who.id,
        day,
        kind,
        target,
        chestTier(kind, target),
      ]);
    }
  }

  /** A quest made finished on `day` (and opened, with `claimed`). */
  async function finished(who: Learner, day: string, kind: QuestKind, target: number, claimed = false) {
    await pool.query(
      `INSERT INTO user_quests (user_id, day, kind, target, chest, progress, done_at, claimed_at, amount)
       VALUES ($1, $2, $3, $4, $5, $4, now(), CASE WHEN $6 THEN now() END, CASE WHEN $6 THEN 5 END)`,
      [who.id, day, kind, target, chestTier(kind, target), claimed],
    );
  }

  const rows = async (who: Learner) =>
    (
      await pool.query<{ kind: QuestKind; progress: number; done: boolean; done_at: Date | null }>(
        `SELECT kind, progress, done_at IS NOT NULL AS done, done_at FROM user_quests WHERE user_id = $1 AND day = $2 ORDER BY kind`,
        [who.id, today()],
      )
    ).rows;

  const stepOf = (steps: QuestStep[] | undefined, kind: QuestKind) => steps?.find((s) => s.kind === kind);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    const repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `dq-${suffix}`, titleKu: 'K', titleEn: 'Quests' });
    unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    for (let position = 1; position <= 3; position++) {
      const id = await repo.createLesson(skillId, position, `D${position}`, `Lesson ${position}`);
      const exercises: string[] = [];
      for (let i = 1; i <= 2; i++) exercises.push(await repo.addExercise(id, i, 'listening', { prompt: 'Type what you hear', accepted: ['sêv'] }));
      for (let i = 3; i <= 4; i++) exercises.push(await repo.addExercise(id, i, 'translate', { prompt: `apple ${i}`, accepted: ['sêv'] }));
      await repo.publishLesson(id);
      lessons.push({ id, exercises });
    }
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await pool.query(
      `UPDATE lessons SET status = 'archived' WHERE skill_id IN (
         SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`,
      [courseId],
    );
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await app.close();
  });

  describe('the day', () => {
    it('is made on the first look, the same three every time, the streak first', async () => {
      const ana = await learner('day');
      const first = await call(ana, 'GET', '/me/quests');
      expect(first.statusCode, first.body).toBe(200);
      const day = today();
      const picked = pickQuests(ana.id, day);
      expect(first.json()).toEqual({
        date: day,
        quests: picked.map((q) => ({
          id: questId(day, q.kind),
          kind: q.kind,
          target: q.target,
          progress: 0,
          chest: q.chest,
          claimable: false,
          claimed: false,
          holds: chestHolds(q.chest, { member: false, fixed: false }),
        })),
        monthDone: 0,
        monthFrom: day,
        waiting: [],
      });
      expect(first.json().quests[0].kind).toBe('streak');
      expect((await call(ana, 'GET', '/me/quests')).json()).toEqual(first.json());
      expect(await rows(ana)).toHaveLength(3);
    });

    it('keeps the XP quest level with XP earned outside lessons, and opens it once that XP reaches the target', async () => {
      const eli = await learner('xpcatch');
      await seed(eli, [
        ['streak', 1],
        ['xp', 40],
      ]);
      const earn = (amount: number) => addXp(pool, eli.id, amount, new Date(), { source: 'story_game' });
      const xpOf = async () => (await call(eli, 'GET', '/me/quests')).json().quests.find((q: { kind: string }) => q.kind === 'xp');

      await earn(38);
      expect(await xpOf()).toMatchObject({ progress: 38, claimable: false });
      await earn(10);
      expect(await xpOf()).toMatchObject({ progress: 40, claimable: true });
      expect((await rows(eli)).find((r) => r.kind === 'xp')).toMatchObject({ progress: 40, done: true });
      const opened = await call(eli, 'POST', `/me/quests/${encodeURIComponent(questId(today(), 'xp'))}/claim`);
      expect(opened.statusCode, opened.body).toBe(200);
    });

    it('is the day of the learner own timezone, and counts the quests finished in their calendar month', async () => {
      const kai = await learner('month', 'Asia/Tokyo');
      const quests = new DailyQuestService(pool, wallet);
      await finished(kai, '2026-10-15', 'streak', 1);
      await finished(kai, '2026-10-31', 'streak', 1);
      await finished(kai, '2026-10-31', 'perfect', 1, true);
      await pool.query(`INSERT INTO user_quests (user_id, day, kind, target, chest) VALUES ($1, '2026-10-31', 'lessons', 2, 'common')`, [kai.id]);
      await finished(kai, '2026-09-30', 'streak', 1);

      // 23:00 on the 31st in Tokyo: October, its three quests finished (opened or not), not September's
      const late = await quests.today(kai.id, new Date('2026-10-31T14:00:00Z'));
      expect(late.date).toBe('2026-10-31');
      expect(late.monthDone).toBe(3);
      expect(late.monthFrom).toBe('2026-10-15');
      expect(late.quests.map((q) => [q.kind, q.progress, q.claimable, q.claimed])).toEqual([
        ['streak', 1, true, false],
        ['lessons', 0, false, false],
        ['perfect', 1, false, true],
      ]);

      // An hour and a half later it is November there but still October in UTC: a new day and month.
      const next = await quests.today(kai.id, new Date('2026-10-31T16:30:00Z'));
      expect(next.date).toBe('2026-11-01');
      expect(next.monthDone).toBe(0);
      expect(next.monthFrom).toBe('2026-11-01');
      expect(next.quests.map((q) => q.kind)).toEqual(pickQuests(kai.id, '2026-11-01').map((q) => q.kind));
      // and the chest finished on the 31st and not opened waits from the day before
      expect(next.waiting.map((q) => q.id)).toEqual(['2026-10-31:streak']);
      await pool.query(`UPDATE user_quests SET progress = 1, done_at = now() WHERE user_id = $1 AND day = '2026-11-01' AND kind = 'streak'`, [kai.id]);
      expect((await quests.today(kai.id, new Date('2026-11-01T03:00:00Z'))).monthDone).toBe(1);
    });
  });

  describe('a finished lesson', () => {
    let ben: Learner;
    beforeAll(async () => {
      ben = await learner('lesson');
    });

    it('moves every kind it can, by what it did, and says how far', async () => {
      await seed(ben, [
        ['streak', 1],
        ['lessons', 2],
        ['accuracy', 2],
        ['xp', 30],
        ['listening', 5],
        ['perfect', 1],
      ]);
      const { body } = await playLesson(ben, lessons[0]!);
      expect(body.xpAwarded).toBe(20);
      const day = today();
      const steps = body.quests as QuestStep[];
      expect(steps.map((s) => s.kind)).toEqual(['streak', 'lessons', 'accuracy', 'xp', 'listening', 'perfect']);
      expect(stepOf(steps, 'streak')).toEqual({ id: `${day}:streak`, kind: 'streak', target: 1, chest: 'common', from: 0, to: 1, claimable: true });
      expect(stepOf(steps, 'lessons')).toMatchObject({ from: 0, to: 1, claimable: false });
      expect(stepOf(steps, 'accuracy')).toMatchObject({ from: 0, to: 1, chest: 'rare', claimable: false });
      expect(stepOf(steps, 'xp')).toMatchObject({ from: 0, to: 20, claimable: false });
      expect(stepOf(steps, 'listening')).toMatchObject({ from: 0, to: 2, claimable: false });
      expect(stepOf(steps, 'perfect')).toMatchObject({ from: 0, to: 1, chest: 'epic', claimable: true });
      const done = Object.fromEntries((await rows(ben)).map((r) => [r.kind, r.done]));
      expect(done).toEqual({ streak: true, lessons: false, accuracy: false, xp: false, listening: false, perfect: true });
    });

    it('moves on with the next, stops at each target and finishes each once', async () => {
      const before = Object.fromEntries((await rows(ben)).map((r) => [r.kind, r.done_at?.getTime()]));
      const { body } = await playLesson(ben, lessons[1]!);
      const steps = body.quests as QuestStep[];
      // the streak and the perfect lesson are done already: they do not move again
      expect(steps.map((s) => s.kind)).toEqual(['lessons', 'accuracy', 'xp', 'listening']);
      expect(stepOf(steps, 'lessons')).toMatchObject({ from: 1, to: 2, claimable: true });
      expect(stepOf(steps, 'accuracy')).toMatchObject({ from: 1, to: 2, claimable: true });
      // 40 XP today, held at the target of 30
      expect(stepOf(steps, 'xp')).toMatchObject({ from: 20, to: 30, claimable: true });
      expect(stepOf(steps, 'listening')).toMatchObject({ from: 2, to: 4, claimable: false });
      const after = Object.fromEntries((await rows(ben)).map((r) => [r.kind, r.done_at?.getTime()]));
      expect(after.streak).toBe(before.streak);
      expect(after.perfect).toBe(before.perfect);

      // the third fills the listening quest to its target and no further
      const third = await playLesson(ben, lessons[2]!);
      expect(third.body.quests).toEqual([expect.objectContaining({ kind: 'listening', from: 4, to: 5, claimable: true })]);
      expect((await rows(ben)).every((r) => r.done)).toBe(true);
    });

    it('a lesson with a miss is not perfect, and under 80% right does not count for accuracy', async () => {
      const cem = await learner('miss');
      await seed(cem, [
        ['streak', 1],
        ['accuracy', 2],
        ['perfect', 1],
      ]);
      // one of four missed: 75% right
      const { body } = await playLesson(cem, lessons[0]!, 4, new Set([3]));
      expect(body.accuracy).toBe(0.75);
      expect((body.quests as QuestStep[]).map((s) => s.kind)).toEqual(['streak']);
    });

    it('counts the XP quest as the day XP, games included, and never twice', async () => {
      const dev = await learner('xp');
      await seed(dev, [
        ['streak', 1],
        ['xp', 60],
        ['lessons', 3],
      ]);
      await addXp(pool, dev.id, 7, new Date(), { source: 'wordle' });
      const first = await playLesson(dev, lessons[0]!);
      expect(stepOf(first.body.quests, 'xp')).toMatchObject({ from: 0, to: 27 });
      // finishing the same session again pays nothing and moves nothing
      const again = await call(dev, 'POST', `/sessions/${first.sessionId}/complete`);
      expect(again.statusCode).toBe(200);
      expect(again.json().quests).toBeUndefined();
      const second = await playLesson(dev, lessons[1]!);
      expect(stepOf(second.body.quests, 'xp')).toMatchObject({ from: 27, to: 47 });
      expect(stepOf(second.body.quests, 'lessons')).toMatchObject({ from: 1, to: 2 });
    });

    it('moves nothing when nothing was learned', async () => {
      const eda = await learner('empty');
      await seed(eda, [
        ['streak', 1],
        ['lessons', 2],
        ['xp', 30],
      ]);
      const none = await playLesson(eda, lessons[0]!, 0);
      expect(none.body.quests).toBeUndefined();
      const one = await playLesson(eda, lessons[1]!, 1);
      expect(one.body.quests).toBeUndefined();
      expect((await rows(eda)).map((r) => r.progress)).toEqual([0, 0, 0]);
    });

    it('makes the day three when it moves them first, before anything has read them', async () => {
      const fay = await learner('first');
      const { body } = await playLesson(fay, lessons[0]!);
      const day = today();
      const picked = pickQuests(fay.id, day);
      expect((await rows(fay)).map((r) => r.kind).sort()).toEqual(picked.map((q) => q.kind).sort());
      expect(stepOf(body.quests, 'streak')).toMatchObject({ from: 0, to: 1, claimable: true });
      const read = (await call(fay, 'GET', '/me/quests')).json();
      expect(read.quests.map((q: { kind: string }) => q.kind)).toEqual(picked.map((q) => q.kind));
      expect(read.quests[0]).toMatchObject({ progress: 1, claimable: true });
    });
  });

  describe('a child’s profile', () => {
    it('is given no quests by its lessons, so no chest is shown that could never open', async () => {
      const kid = await learner('kid');
      await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
      const moved = await moveQuests(pool, kid.id, 'UTC', { lesson: true, accuracy: 1, perfect: true, listeningRight: 2, xpToday: 30 });
      expect(moved).toEqual([]);
      expect(await rows(kid)).toEqual([]);
    });
  });

  describe('a finished practice session', () => {
    it('moves accuracy, listening, XP and the streak, and never the lesson quests', async () => {
      const gul = await learner('practice');
      await seed(gul, [
        ['streak', 1],
        ['lessons', 2],
        ['accuracy', 2],
        ['xp', 40],
        ['listening', 5],
        ['perfect', 1],
      ]);
      const body = await playPractice(gul, lessons[0]!.exercises);
      expect(body.xpAwarded).toBe(10);
      expect((body.quests as QuestStep[]).map((s) => [s.kind, s.from, s.to])).toEqual([
        ['streak', 0, 1],
        ['accuracy', 0, 1],
        ['xp', 0, 10],
        ['listening', 0, 2],
      ]);
      const progress = Object.fromEntries((await rows(gul)).map((r) => [r.kind, r.progress]));
      expect(progress).toMatchObject({ lessons: 0, perfect: 0 });
    });

    it('a test to jump ahead pays nothing, quests included', async () => {
      const hal = await learner('jump');
      await seed(hal, [
        ['streak', 1],
        ['accuracy', 2],
        ['listening', 5],
      ]);
      const body = await playPractice(hal, lessons[0]!.exercises, true);
      expect(body.jump).toMatchObject({ passed: true });
      expect(body.quests).toBeUndefined();
      expect((await rows(hal)).map((r) => r.progress)).toEqual([0, 0, 0]);
    });
  });

  describe('the streak recent days', () => {
    it('come with a finished lesson or practice session, in the learner own days, not with /me', async () => {
      const ivo = await learner('recent', 'Asia/Tokyo');
      const day = today('Asia/Tokyo');
      const lesson = lessons[0]!;
      /** A lesson finished at noon on `on` (Tokyo), with `answered` of its four items answered that day. */
      const finishedLesson = async (on: string, answered: number) => {
        const at = `${on}T03:00:00Z`;
        const s = await pool.query<{ id: string }>(
          `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, started_at, expires_at, completed_at)
           VALUES ($1, $2, 4, $3, $3::timestamptz + interval '1 day', $3) RETURNING id`,
          [ivo.id, lesson.id, at],
        );
        for (const exerciseId of lesson.exercises.slice(0, answered)) {
          await pool.query(`INSERT INTO session_answers (session_id, exercise_id, verdict, accepted, answered_at) VALUES ($1, $2, 'correct', true, $3)`, [
            s.rows[0]!.id,
            exerciseId,
            at,
          ]);
        }
      };
      await finishedLesson(shiftDate(day, -3), 2);
      // finished with one of four answered: not learning, not a day learned
      await finishedLesson(shiftDate(day, -5), 1);
      // two weeks ago and one day: outside
      await finishedLesson(shiftDate(day, -14), 4);
      // a practice session that paid XP, finished just after midnight in Tokyo (the day before in UTC)
      await pool.query(
        `INSERT INTO practice_sessions (user_id, item_ids, total_count, correct_count, xp_awarded, created_at, completed_at)
         VALUES ($1, $2::uuid[], 4, 4, 10, $3, $3)`,
        [ivo.id, lesson.exercises, `${shiftDate(day, -1)}T15:30:00Z`],
      );
      await pool.query(`INSERT INTO user_streaks (user_id, current_streak, longest_streak, freezes, freeze_used_on) VALUES ($1, 0, 0, 0, $2)`, [
        ivo.id,
        shiftDate(day, -4),
      ]);

      const { body } = await playLesson(ivo, lesson);
      expect(body.streak.today).toBe(day);
      expect(body.streak.recent).toEqual([
        { date: shiftDate(day, -4), kind: 'frozen' },
        { date: shiftDate(day, -3), kind: 'learned' },
        { date: day, kind: 'learned' },
      ]);

      const practised = await playPractice(ivo, lesson.exercises);
      expect(practised.streak).toMatchObject({ today: day, recent: body.streak.recent });

      const me = (await call(ivo, 'GET', '/me')).json();
      expect(me.user.streak.recent).toBeUndefined();
      expect(me.user.streak.today).toBeUndefined();
    });
  });

  describe('a chest', () => {
    /** A learner who earns Zêr: only Hevalo+ members do. */
    const earner = async (tag: string): Promise<Learner> => {
      const who = await learner(tag);
      await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [who.id]);
      return who;
    };
    const memberHolds = (tier: ChestTier) => chestHolds(tier, { member: true, fixed: false });
    const ledger = async (who: Learner) =>
      (
        await pool.query<{ amount: number; reason: string; ref_id: string }>(
          `SELECT amount, reason, ref_id FROM wallet_ledger WHERE user_id = $1 AND currency = 'zer' ORDER BY created_at`,
          [who.id],
        )
      ).rows;

    it('pays its tier Zêr once, in the ledger, and is opened after that', async () => {
      const jan = await earner('claim');
      const day = today();
      await finished(jan, day, 'streak', 1);
      await pool.query(`INSERT INTO user_quests (user_id, day, kind, target, chest) VALUES ($1, $2, 'lessons', 3, 'rare'), ($1, $2, 'perfect', 1, 'epic')`, [
        jan.id,
        day,
      ]);
      const id = questId(day, 'streak');
      const amount = chestAmount('common', jan.id, id);
      const gems = chestGems('common', jan.id, id) + FIRST_CHEST_GEWHER;

      const opened = await call(jan, 'POST', `/me/quests/${encodeURIComponent(id)}/claim`);
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.json()).toEqual({
        questId: id,
        tier: 'common',
        currency: 'zer',
        amount,
        balance: amount,
        earnsZer: true,
        gewher: gems,
        gewherBalance: gems,
        firstGewher: FIRST_CHEST_GEWHER,
      });
      expect(amount).toBeGreaterThanOrEqual(6);
      expect(amount).toBeLessThanOrEqual(10);
      expect(await ledger(jan)).toEqual([{ amount, reason: QUEST_LEDGER_REASON, ref_id: id }]);
      expect(await wallet.verifyConsistency(jan.id, 'zer')).toBe(true);

      const again = await call(jan, 'POST', `/me/quests/${id}/claim`);
      expect(again.statusCode).toBe(409);
      expect(again.json().code).toBe('QUEST_CLAIMED');
      expect((await wallet.balances(jan.id)).zer).toBe(amount);

      const notDone = await call(jan, 'POST', `/me/quests/${questId(day, 'lessons')}/claim`);
      expect(notDone.statusCode).toBe(409);
      expect(notDone.json().code).toBe('QUEST_NOT_DONE');

      const read = (await call(jan, 'GET', '/me/quests')).json();
      expect(read.quests[0]).toMatchObject({ kind: 'streak', claimable: false, claimed: true });
      expect(await ledger(jan)).toHaveLength(1);
    });

    it('is no chest of somebody else, nor one that names no quest', async () => {
      const kim = await earner('owner');
      const lea = await learner('other');
      const day = today();
      await finished(kim, day, 'perfect', 1);
      const theirs = await call(lea, 'POST', `/me/quests/${questId(day, 'perfect')}/claim`);
      expect(theirs.statusCode).toBe(404);
      expect(theirs.json().code).toBe('QUEST_NOT_FOUND');
      for (const id of ['nope', `${day}:gems`, '2026-02-30:xp', `${shiftDate(day, 1)}:perfect`]) {
        const res = await call(kim, 'POST', `/me/quests/${encodeURIComponent(id)}/claim`);
        expect(res.statusCode, id).toBe(404);
      }
      expect(await ledger(lea)).toEqual([]);
      expect((await call(kim, 'POST', `/me/quests/${questId(day, 'perfect')}/claim`)).statusCode).toBe(200);
    });

    it('waits a week for a finished quest, and no longer', async () => {
      const max = await earner('week');
      const day = today();
      await finished(max, shiftDate(day, -6), 'perfect', 1);
      await finished(max, shiftDate(day, -7), 'perfect', 1);
      const kept = await call(max, 'POST', `/me/quests/${questId(shiftDate(day, -6), 'perfect')}/claim`);
      expect(kept.statusCode, kept.body).toBe(200);
      expect(kept.json()).toMatchObject({ tier: 'epic', amount: chestAmount('epic', max.id, questId(shiftDate(day, -6), 'perfect')) });
      expect(kept.json().amount).toBeGreaterThanOrEqual(20);
      expect(kept.json().amount).toBeLessThanOrEqual(35);
      const gone = await call(max, 'POST', `/me/quests/${questId(shiftDate(day, -7), 'perfect')}/claim`);
      expect(gone.statusCode).toBe(404);
    });

    it('of an earlier day waits beside today, done and unopened, until it is opened or its week is over', async () => {
      const ola = await earner('waiting');
      const day = today();
      const yesterday = shiftDate(day, -1);
      await finished(ola, yesterday, 'streak', 1);
      await finished(ola, yesterday, 'listening', 5);
      await finished(ola, shiftDate(day, -3), 'perfect', 1);
      // opened already, not done, and past the week: none of them waits
      await finished(ola, shiftDate(day, -2), 'streak', 1, true);
      await pool.query(`INSERT INTO user_quests (user_id, day, kind, target, chest) VALUES ($1, $2, 'lessons', 2, 'common')`, [ola.id, yesterday]);
      await finished(ola, shiftDate(day, -7), 'streak', 1);

      const read = await call(ola, 'GET', '/me/quests');
      expect(read.statusCode, read.body).toBe(200);
      expect(read.json().quests).toHaveLength(3);
      expect(read.json().waiting).toEqual([
        { id: questId(yesterday, 'streak'), kind: 'streak', target: 1, progress: 1, chest: 'common', claimable: true, claimed: false, holds: memberHolds('common') },
        { id: questId(yesterday, 'listening'), kind: 'listening', target: 5, progress: 5, chest: 'rare', claimable: true, claimed: false, holds: memberHolds('rare') },
        { id: questId(shiftDate(day, -3), 'perfect'), kind: 'perfect', target: 1, progress: 1, chest: 'epic', claimable: true, claimed: false, holds: memberHolds('epic') },
      ]);

      const opened = await call(ola, 'POST', `/me/quests/${questId(yesterday, 'listening')}/claim`);
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.json()).toMatchObject({ questId: questId(yesterday, 'listening'), tier: 'rare', amount: chestAmount('rare', ola.id, questId(yesterday, 'listening')) });
      const after = (await call(ola, 'GET', '/me/quests')).json();
      expect(after.waiting.map((q: { id: string }) => q.id)).toEqual([questId(yesterday, 'streak'), questId(shiftDate(day, -3), 'perfect')]);
    });

    it('opened twice at once pays once', async () => {
      const ned = await earner('race');
      const day = today();
      await finished(ned, day, 'listening', 6);
      const id = questId(day, 'listening');
      const [a, b] = await Promise.all([call(ned, 'POST', `/me/quests/${id}/claim`), call(ned, 'POST', `/me/quests/${id}/claim`)]);
      expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
      const amount = chestAmount('rare', ned.id, id);
      expect(await ledger(ned)).toEqual([{ amount, reason: QUEST_LEDGER_REASON, ref_id: id }]);
      expect((await wallet.balances(ned.id)).zer).toBe(amount);
      const row = await pool.query(`SELECT amount FROM user_quests WHERE user_id = $1 AND day = $2 AND kind = 'listening'`, [ned.id, day]);
      expect(row.rows[0]).toEqual({ amount });
    });

    it('holds a potion in the rare and epic chests for every learner, member or not, while the shelf has room', async () => {
      const ivy = await learner('potion');
      const day = today();
      await finished(ivy, day, 'streak', 1);
      await finished(ivy, day, 'listening', 5);
      await finished(ivy, day, 'perfect', 1);
      await finished(ivy, shiftDate(day, -1), 'perfect', 1);
      await finished(ivy, shiftDate(day, -2), 'perfect', 1);
      const common = await call(ivy, 'POST', `/me/quests/${questId(day, 'streak')}/claim`);
      expect(common.statusCode, common.body).toBe(200);
      expect(common.json().potion).toBeUndefined();
      const rare = await call(ivy, 'POST', `/me/quests/${questId(day, 'listening')}/claim`);
      expect(rare.json()).toMatchObject({ tier: 'rare', earnsZer: false, potion: true });
      const epic = await call(ivy, 'POST', `/me/quests/${questId(day, 'perfect')}/claim`);
      expect(epic.json()).toMatchObject({ tier: 'epic', potion: true });
      expect((await call(ivy, 'GET', '/me/potions')).json()).toEqual({ potions: 2 });
      const third = await call(ivy, 'POST', `/me/quests/${questId(shiftDate(day, -1), 'perfect')}/claim`);
      expect(third.json().potion).toBe(true);
      // a full shelf keeps nothing more
      const full = await call(ivy, 'POST', `/me/quests/${questId(shiftDate(day, -2), 'perfect')}/claim`);
      expect(full.statusCode, full.body).toBe(200);
      expect(full.json().potion).toBeUndefined();
      expect((await call(ivy, 'GET', '/me/potions')).json()).toEqual({ potions: 3 });
    });

    it('holds gems for everyone, and the first chest ever opened holds more, once', async () => {
      const gus = await learner('gems');
      const day = today();
      await finished(gus, day, 'streak', 1);
      await finished(gus, day, 'perfect', 1);
      const first = questId(day, 'streak');
      const second = questId(day, 'perfect');
      const a = (await call(gus, 'POST', `/me/quests/${first}/claim`)).json();
      const b = (await call(gus, 'POST', `/me/quests/${second}/claim`)).json();
      expect(a.gewher).toBe(chestGems('common', gus.id, first) + FIRST_CHEST_GEWHER);
      expect(b.gewher).toBe(chestGems('epic', gus.id, second));
      expect(b.firstGewher).toBeUndefined();
      expect(b.gewherBalance).toBe(a.gewher + b.gewher);
      expect(await wallet.verifyConsistency(gus.id, 'gewher')).toBe(true);
      const rows = await pool.query<{ amount: number; reason: string }>(
        `SELECT amount, reason FROM wallet_ledger WHERE user_id = $1 AND currency = 'gewher' ORDER BY created_at, reason`,
        [gus.id],
      );
      expect(rows.rows.map((r) => r.reason).sort()).toEqual(['gewher:chest', 'gewher:chest', 'gewher:first_chest']);
      const kept = await pool.query(`SELECT kind, gewher FROM user_quests WHERE user_id = $1 AND day = $2 AND claimed_at IS NOT NULL ORDER BY kind`, [gus.id, day]);
      expect(kept.rows).toEqual([
        { kind: 'perfect', gewher: b.gewher },
        { kind: 'streak', gewher: a.gewher },
      ]);
    });

    it('shows an adult member what each chest holds as ranges, Zêr included', async () => {
      const ida = await earner('holds');
      const day = today();
      await seed(ida, [
        ['streak', 1],
        ['lessons', 3],
        ['perfect', 1],
      ]);
      const read = (await call(ida, 'GET', '/me/quests')).json();
      expect(read.quests.map((q: { holds: unknown }) => q.holds)).toEqual([
        { gems: [15, 25], zer: [6, 10], potion: false },
        { gems: [30, 45], zer: [10, 20], potion: true },
        { gems: [60, 90], zer: [20, 35], potion: true },
      ]);
      expect(read.date).toBe(day);
    });

    it('holds one fixed amount for a teen member, shown before it opens and paid as shown', async () => {
      const tia = await earner('teen');
      await pool.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [tia.id, bornYearsAgo(15).birthYear, bornYearsAgo(15).birthMonth]);
      const day = today();
      await finished(tia, day, 'streak', 1);
      await pool.query(`INSERT INTO user_quests (user_id, day, kind, target, chest) VALUES ($1, $2, 'perfect', 1, 'epic')`, [tia.id, day]);
      const read = (await call(tia, 'GET', '/me/quests')).json();
      expect(read.quests.map((q: { holds: unknown }) => q.holds)).toEqual([
        { gems: [20, 20], zer: [8, 8], potion: false },
        { gems: [75, 75], zer: [28, 28], potion: true },
      ]);

      const id = questId(day, 'streak');
      const opened = (await call(tia, 'POST', `/me/quests/${encodeURIComponent(id)}/claim`)).json();
      expect(opened).toMatchObject({ amount: CHEST_ZER_FIXED.common, gewher: CHEST_GEWHER_FIXED.common + FIRST_CHEST_GEWHER, earnsZer: true });
    });

    it('holds fixed gems for an account whose age is not known, and no Zêr when not a member', async () => {
      const uma = await learner('unknown');
      await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [uma.id]);
      const day = today();
      await finished(uma, day, 'streak', 1);
      const read = (await call(uma, 'GET', '/me/quests')).json();
      expect(read.quests[0].holds).toEqual({ gems: [20, 20], zer: null, potion: false });
      const opened = (await call(uma, 'POST', `/me/quests/${encodeURIComponent(questId(day, 'streak'))}/claim`)).json();
      expect(opened).toMatchObject({ amount: 0, gewher: CHEST_GEWHER_FIXED.common + FIRST_CHEST_GEWHER, earnsZer: false });
    });

    it('opens empty for someone who is not a member, and says they do not earn Zêr', async () => {
      const kit = await learner('free');
      const day = today();
      await finished(kit, day, 'streak', 1);
      const id = questId(day, 'streak');
      const opened = await call(kit, 'POST', `/me/quests/${encodeURIComponent(id)}/claim`);
      expect(opened.statusCode, opened.body).toBe(200);
      const gems = chestGems('common', kit.id, id) + FIRST_CHEST_GEWHER;
      expect(opened.json()).toEqual({
        questId: id,
        tier: 'common',
        currency: 'zer',
        amount: 0,
        balance: 0,
        earnsZer: false,
        gewher: gems,
        gewherBalance: gems,
        firstGewher: FIRST_CHEST_GEWHER,
      });
      expect(await ledger(kit)).toEqual([]);
      const row = await pool.query(`SELECT amount, claimed_at IS NOT NULL AS opened FROM user_quests WHERE user_id = $1 AND day = $2 AND kind = 'streak'`, [kit.id, day]);
      expect(row.rows[0]).toEqual({ amount: 0, opened: true });
    });
  });
});
