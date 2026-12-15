/**
 * Rest days and planned breaks against real Postgres: choosing and changing the rest day, planning, refusing and ending
 * breaks, two requests at once planning one, the streak waiting through held days without a freeze, and the routes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { BREAK_YEAR_DAYS } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';
import { WalletService } from '../wallet/service.js';
import { StreakHoldsService } from './holds.js';
import { StreakService } from './service.js';
import { localDate, shiftDate } from './streak-logic.js';

const DATABASE_URL = process.env.DATABASE_URL;

// 15 June 2026 is a Monday.
const at = (day: string): Date => new Date(`${day}T12:00:00Z`);
const MON = 1;
const WED = 3;
const FRI = 5;
const SUN = 0;

describe.skipIf(!DATABASE_URL)('rest days and breaks (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let holds: StreakHoldsService;
  let streaks: StreakService;
  const suffix = Date.now().toString(36);
  let n = 0;

  const learner = (): Promise<TestLearner> => makeLearner(pool, `hold${n++}${suffix}`, { timezone: 'UTC' });
  const rows = async (userId: string) =>
    (
      await pool.query<{ kind: string; weekday: number | null; starts: string; ends: string | null }>(
        `SELECT kind, weekday, starts_on::text AS starts, ends_on::text AS ends FROM streak_holds WHERE user_id = $1 ORDER BY starts_on, id`,
        [userId],
      )
    ).rows;
  /** A run of `days` ending on `lastActiveOn`, as the row held it before anything looked. */
  const seed = (userId: string, days: number, lastActiveOn: string) =>
    pool.query(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak, last_active_on, freezes, days_learned, last_learned_on)
       VALUES ($1, $2, $2, $3, 0, $2, $3)`,
      [userId, days, lastActiveOn],
    );
  const streakRow = async (userId: string) =>
    (
      await pool.query<{ current: number; freezes: number; ended: number }>(
        `SELECT current_streak AS current, freezes, ended_streak AS ended FROM user_streaks WHERE user_id = $1`,
        [userId],
      )
    ).rows[0]!;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    holds = new StreakHoldsService(pool);
    streaks = new StreakService(pool, new WalletService(pool));
  });

  afterAll(async () => {
    await removeLearners(pool, `hold%${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('begins a rest day tomorrow, and a changed one a week after the last, keeping past days’ rule', async () => {
    const { id } = await learner();
    const first = await holds.setRestDay(id, WED, at('2026-06-15'));
    expect(first).toMatchObject({ rest: { weekday: WED, from: '2026-06-16' }, nextRest: '2026-06-17' });

    // Wednesday the 17th was rested, so Friday the 19th would make two in a week
    const changed = await holds.setRestDay(id, FRI, at('2026-06-18'));
    expect(changed).toMatchObject({ rest: { weekday: FRI, from: '2026-06-24' }, nextRest: '2026-06-26' });
    expect(await holds.setRestDay(id, FRI, at('2026-06-18'))).toEqual(changed);
    expect(await rows(id)).toEqual([
      { kind: 'rest', weekday: WED, starts: '2026-06-16', ends: '2026-06-18' },
      { kind: 'rest', weekday: FRI, starts: '2026-06-24', ends: null },
    ]);

    // taken away before it began, it leaves no trace
    expect(await holds.setRestDay(id, null, at('2026-06-19'))).toMatchObject({ rest: null, nextRest: null });
    expect(await rows(id)).toEqual([{ kind: 'rest', weekday: WED, starts: '2026-06-16', ends: '2026-06-18' }]);
  });

  it('plans a break, refuses what the rules refuse, and ends it', async () => {
    const { id } = await learner();
    const refusal = (from: string, until: string) =>
      holds.planBreak(id, from, until, at('2026-06-15')).then(
        () => null,
        (err: { code?: string; details?: { reason?: string } }) => [err.code, err.details?.reason],
      );
    expect(await refusal('2026-06-15', '2026-06-16')).toEqual(['BREAK_REFUSED', 'too_soon']);
    expect(await refusal('2026-06-20', '2026-07-25')).toEqual(['BREAK_REFUSED', 'too_long']);
    expect(await refusal('2026-06-20', '2026-06-19')).toEqual(['BREAK_REFUSED', 'order']);

    const planned = await holds.planBreak(id, '2026-06-20', '2026-06-29', at('2026-06-15'));
    expect(planned).toMatchObject({ break: { from: '2026-06-20', until: '2026-06-29' }, breakDaysLeft: BREAK_YEAR_DAYS - 10 });
    expect(await refusal('2026-07-10', '2026-07-12')).toEqual(['BREAK_REFUSED', 'overlap']);

    // still to come, it is dropped and its days are free again
    expect(await holds.endBreak(id, at('2026-06-15'))).toMatchObject({ break: null, breakDaysLeft: BREAK_YEAR_DAYS });
    expect(await rows(id)).toEqual([]);

    // under way, it ends today, and the next may begin tomorrow
    await holds.planBreak(id, '2026-06-16', '2026-06-25', at('2026-06-15'));
    expect(await holds.endBreak(id, at('2026-06-18'))).toMatchObject({ break: { from: '2026-06-16', until: '2026-06-18' }, breakDaysLeft: BREAK_YEAR_DAYS - 3 });
    expect(await holds.planBreak(id, '2026-06-19', '2026-06-20', at('2026-06-18'))).toMatchObject({ break: { from: '2026-06-19', until: '2026-06-20' } });
  });

  it('plans one break when two requests come at once', async () => {
    const { id } = await learner();
    const results = await Promise.allSettled([
      holds.planBreak(id, '2026-06-20', '2026-06-22', at('2026-06-15')),
      holds.planBreak(id, '2026-06-21', '2026-06-23', at('2026-06-15')),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await rows(id)).filter((r) => r.kind === 'break')).toHaveLength(1);
  });

  it('keeps a streak through a rest day and a break without spending a freeze, and counts learning on a held day', async () => {
    const rested = await learner();
    const away = await learner();
    const learnedOnRest = await learner();
    const plain = await learner();
    for (const { id } of [rested, learnedOnRest, plain]) await seed(id, 5, '2026-06-13');
    await seed(away.id, 5, '2026-06-10');
    await pool.query(`INSERT INTO streak_holds (user_id, kind, weekday, starts_on) VALUES ($1, 'rest', $2, '2026-06-01'), ($3, 'rest', $2, '2026-06-01')`, [
      rested.id,
      SUN,
      learnedOnRest.id,
    ]);
    await pool.query(`INSERT INTO streak_holds (user_id, kind, starts_on, ends_on) VALUES ($1, 'break', '2026-06-11', '2026-06-14')`, [away.id]);

    // Sunday the 14th was a rest day: Monday's lesson carries the run on
    await streaks.recordActivity(rested.id, 'UTC', at('2026-06-15'));
    expect(await streakRow(rested.id)).toMatchObject({ current: 6, freezes: 0, ended: 0 });
    // four days of a break
    await streaks.recordActivity(away.id, 'UTC', at('2026-06-15'));
    expect(await streakRow(away.id)).toMatchObject({ current: 6, freezes: 0, ended: 0 });
    // learning on the rest day itself still counts
    await streaks.recordActivity(learnedOnRest.id, 'UTC', at('2026-06-14'));
    expect(await streakRow(learnedOnRest.id)).toMatchObject({ current: 6 });
    // without one, the missed Sunday ends the run
    await streaks.recordActivity(plain.id, 'UTC', at('2026-06-15'));
    expect(await streakRow(plain.id)).toMatchObject({ current: 1, ended: 5 });
  });

  describe('over HTTP', () => {
    let token = '';
    const call = (method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object) =>
      app.inject({ method, url, payload, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.144.0.2' });
    const today = () => localDate(new Date(), 'UTC');

    beforeAll(async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: `hold_http_${suffix}@it.kurda.app`,
          username: `hold_http_${suffix}`.slice(0, 30),
          password: 'a-strong-password1',
          acceptTerms: true,
          birthYear: 1990,
          birthMonth: 6,
        },
        remoteAddress: '10.144.0.1',
      });
      await activate(app, pool, res);
      token = res.json().tokens.accessToken;
      await pool.query(`UPDATE users SET timezone = 'UTC' WHERE id = $1`, [res.json().user.id]);
    });

    it('needs a session', async () => {
      const res = await app.inject({ method: 'PUT', url: '/me/streak/rest-day', payload: { weekday: MON }, remoteAddress: '10.144.0.3' });
      expect(res.statusCode).toBe(401);
    });

    it('refuses a weekday or a day that does not exist', async () => {
      expect((await call('PUT', '/me/streak/rest-day', { weekday: 7 })).statusCode).toBe(400);
      expect((await call('POST', '/me/streak/break', { from: '2026-02-30', until: '2026-03-02' })).statusCode).toBe(400);
      expect((await call('POST', '/me/streak/break', { from: 'soon', until: '2026-03-02' })).statusCode).toBe(400);
    });

    it('sets the rest day and plans a break, as GET /me/today then says', async () => {
      const tomorrow = shiftDate(today(), 1);
      const weekday = new Date(`${tomorrow}T00:00:00Z`).getUTCDay();
      const rest = await call('PUT', '/me/streak/rest-day', { weekday });
      expect(rest.statusCode).toBe(200);
      expect(rest.json().holds).toMatchObject({ rest: { weekday, from: tomorrow }, nextRest: tomorrow });

      const from = shiftDate(today(), 10);
      const until = shiftDate(today(), 12);
      const planned = await call('POST', '/me/streak/break', { from, until });
      expect(planned.statusCode).toBe(200);
      expect(planned.json().holds.break).toEqual({ from, until });

      const refused = await call('POST', '/me/streak/break', { from: shiftDate(today(), 20), until: shiftDate(today(), 21) });
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ code: 'BREAK_REFUSED', details: { reason: 'overlap' } });

      const view = (await call('GET', '/me/today')).json();
      expect(view.holds).toMatchObject({ rest: { weekday }, break: { from, until }, breakDaysLeft: BREAK_YEAR_DAYS - 3 });

      const ended = await call('DELETE', '/me/streak/break');
      expect(ended.statusCode).toBe(200);
      expect(ended.json().holds.break).toBeNull();
    });

    it('marks a rest day not learned on in the daily view', async () => {
      const weekday = new Date(`${today()}T00:00:00Z`).getUTCDay();
      const userId = (await pool.query<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [`hold_http_${suffix}@it.kurda.app`])).rows[0]!.id;
      await pool.query(`INSERT INTO streak_holds (user_id, kind, weekday, starts_on, ends_on) VALUES ($1, 'rest', $2, $3::date - 14, $3::date)`, [
        userId,
        weekday,
        today(),
      ]);
      const days: { date: string; rest?: boolean; frozen: boolean }[] = (await call('GET', '/me/today')).json().days;
      expect(days.find((d) => d.date === today())).toMatchObject({ rest: true, frozen: false });
      expect(days.find((d) => d.date === shiftDate(today(), -7))).toMatchObject({ rest: true });
      expect(days.find((d) => d.date === shiftDate(today(), -1))).toMatchObject({ rest: false });
    });
  });
});
