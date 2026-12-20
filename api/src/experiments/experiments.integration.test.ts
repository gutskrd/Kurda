/** A/B experiments against real Postgres: assignment, exposure, kill switch. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { AnalyticsService } from '../analytics/service.js';
import { ExperimentService } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('experiments (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let experiments: ExperimentService;
  const suffix = Date.now().toString(36);
  const testKey = `it_exp_${suffix}`;
  let userId = '';

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    experiments = new ExperimentService(pool, new AnalyticsService(pool));
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `exp_${suffix}@it.kurda.app`, username: `exp_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: '10.107.0.1',
    });
    userId = res.json().user.id;
  });

  afterAll(async () => {
    // the learning days written below are ledger rows, which a deletion may remove only under the ledger flag
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`); // cascades analytics_events
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.query(`DELETE FROM experiments WHERE key = $1`, [testKey]);
    await pool.end();
    await app.close();
  });

  it('ships the pilot experiment and assigns deterministically', async () => {
    const pilot = await experiments.byKey('daily_goal_default');
    expect(pilot?.enabled).toBe(true);
    expect(pilot?.variants.map((v) => v.key).sort()).toEqual(['control', 'variant_b']);

    const first = await experiments.variant(userId, 'daily_goal_default');
    expect(['control', 'variant_b']).toContain(first);
    // same user → same variant every time (across devices/reinstalls)
    for (let i = 0; i < 3; i++) expect(await experiments.variant(userId, 'daily_goal_default')).toBe(first);
  });

  const exposures = async (): Promise<number> => {
    const res = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::int AS n FROM analytics_events
       WHERE user_id = $1 AND type = 'experiment_exposure' AND payload->>'experiment' = 'daily_goal_default'`,
      [userId],
    );
    return Number(res.rows[0]!.n);
  };

  it('logs no exposure for an account that has not agreed to analytics, and still assigns', async () => {
    // analytics_consent is off until the person turns it on
    const first = await experiments.variant(userId, 'daily_goal_default');
    expect(['control', 'variant_b']).toContain(first);
    expect(Object.keys(await experiments.assignmentsFor(userId))).toContain('daily_goal_default');
    expect(await exposures()).toBe(0);
  });

  it('logs an idempotent exposure event', async () => {
    await pool.query(`UPDATE users SET analytics_consent = true WHERE id = $1`, [userId]);
    await experiments.variant(userId, 'daily_goal_default');
    await experiments.variant(userId, 'daily_goal_default'); // repeat
    await experiments.assignmentsFor(userId); // and the bulk fetch
    expect(await exposures()).toBe(1); // deduped despite repeated exposure
  });

  it('kill switch resolves everyone to control', async () => {
    expect(await experiments.setEnabled('daily_goal_default', false)).toBe(true);
    expect(await experiments.variant(userId, 'daily_goal_default')).toBe('control');
    await experiments.setEnabled('daily_goal_default', true); // restore
  });

  it('unknown experiments resolve to control', async () => {
    expect(await experiments.variant(userId, 'no_such_experiment')).toBe('control');
  });

  it('admin can create and bulk-fetch assignments', async () => {
    await experiments.upsert({ key: testKey, variants: [{ key: 'a', weight: 1 }, { key: 'b', weight: 1 }] });
    const all = await experiments.assignmentsFor(userId);
    expect(Object.keys(all)).toContain(testKey);
    expect(['a', 'b']).toContain(all[testKey]);
  });

  it('reads week one per variant from the first exposure, once that week is over', async () => {
    const assigned = (await experiments.assignmentsFor(userId))[testKey]!;
    const other = assigned === 'a' ? 'b' : 'a';
    // nothing has settled while the exposure is fresh
    let read = await experiments.results(testKey);
    expect(read!.find((v) => v.variant === assigned)).toMatchObject({ exposed: 1, settled: 0, reached: 0, rate: null });
    expect(read!.find((v) => v.variant === other)).toMatchObject({ exposed: 0, settled: 0 });

    // first seen ten days ago, then lessons on three of the seven days from that day and one after them
    await pool.query(`UPDATE analytics_events SET received_at = now() - interval '10 days' WHERE user_id = $1 AND payload->>'experiment' = $2`, [userId, testKey]);
    for (const [i, daysAgo] of [10, 8, 6, 1].entries()) {
      await pool.query(`INSERT INTO xp_ledger (user_id, source, amount, ref_id, created_at) VALUES ($1, 'lesson_complete', 10, $2, now() - make_interval(days => $3))`, [
        userId,
        `it-exp-${suffix}-${i}`,
        daysAgo,
      ]);
    }
    read = await experiments.results(testKey);
    expect(read!.find((v) => v.variant === assigned)).toMatchObject({ exposed: 1, settled: 1, reached: 1, rate: 1 });
    expect(await experiments.results('no_such_experiment')).toBeNull();
  });
});
