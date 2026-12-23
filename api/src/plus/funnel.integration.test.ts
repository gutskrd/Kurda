/**
 * The members' funnel against real Postgres: a look at the plan page counted for those who could join, once a day per
 * entry point, a new plan credited to where its page was opened, and the admin table that reads both.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { Redis } from 'ioredis';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueAccessToken } from '../auth/tokens.js';
import { makeLearner, removeLearners, type TestLearner } from '../test/progress.js';
import { pass2fa } from '../test/admin-2fa.js';
import { activate } from '../test/activate.js';
import { countPlusStart, countPlusView, plusFunnel } from './funnel.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;
const DAY = 86_400_000;

describe.skipIf(!DATABASE_URL)('the members’ funnel (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let n = 0;
  let ipCount = 0;
  const learner = (age: number | null = 30): Promise<TestLearner> => makeLearner(pool, `fun${n++}${suffix}`, { age });
  const plan = (tag: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ transactionId: `fun_${tag}_${suffix}`, key: `sub_${tag}_${suffix}`, environment: 'production', expiresAt: new Date(Date.now() + 30 * DAY).toISOString(), ...extra });
  const today = (): string => new Date().toISOString().slice(0, 10);
  const metric = async (name: string, day = today()): Promise<number> =>
    (await pool.query<{ value: number }>(`SELECT value FROM analytics_daily_metrics WHERE day = $1 AND metric = $2`, [day, name])).rows[0]?.value ?? 0;

  const call = async (who: TestLearner, method: 'GET' | 'POST', url: string, payload?: Record<string, unknown>) =>
    app.inject({
      method,
      url,
      ...(payload ? { payload } : {}),
      headers: { authorization: `Bearer ${await issueAccessToken(config, { sub: who.id, ver: 0 })}` },
      remoteAddress: `10.174.${Math.floor(++ipCount / 250)}.${(ipCount % 250) + 1}`,
    });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await removeLearners(pool, `fun%${suffix}@it.kurda.app`);
    await pool.query(`DELETE FROM analytics_daily_metrics WHERE day < '2002-01-01' AND metric LIKE 'plus.%'`);
    await pool.end();
    await app.close();
  });

  describe('a look at the plan page', () => {
    it('counts for an adult who is not a member, by entry point and platform, once a day where Redis remembers', async () => {
      const adult = await learner();
      const before = await metric('plus.view.ios.shop');
      const first = await call(adult, 'POST', '/me/plus/views', { from: 'shop', platform: 'ios' });
      expect(first.statusCode).toBe(200);
      expect(first.json()).toEqual({ counted: true });
      expect(await metric('plus.view.ios.shop')).toBe(before + 1);
      const again = await call(adult, 'POST', '/me/plus/views', { from: 'shop', platform: 'ios' });
      expect(again.json()).toEqual({ counted: !REDIS_URL });
      expect((await call(adult, 'POST', '/me/plus/views', { from: 'looks', platform: 'ios' })).json()).toEqual({ counted: true });
    });

    it('credits a look with no entry point to the page itself', async () => {
      const adult = await learner();
      const before = await metric('plus.view.web.page');
      expect((await call(adult, 'POST', '/me/plus/views', { platform: 'web' })).json()).toEqual({ counted: true });
      expect(await metric('plus.view.web.page')).toBe(before + 1);
    });

    it('leaves out a member, and anyone who could not join: under 18 or of unknown age', async () => {
      const member = await learner();
      await pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [member.id]);
      const teen = await learner(15);
      const unknown = await learner(null);
      for (const who of [member, teen, unknown]) {
        expect((await call(who, 'POST', '/me/plus/views', { from: 'vault', platform: 'android' })).json()).toEqual({ counted: false });
      }
    });

    it('refuses an entry point or platform it does not know', async () => {
      const adult = await learner();
      expect((await call(adult, 'POST', '/me/plus/views', { from: 'banner', platform: 'ios' })).statusCode).toBe(400);
      expect((await call(adult, 'POST', '/me/plus/views', { from: 'shop', platform: 'desktop' })).statusCode).toBe(400);
    });
  });

  describe('a plan begun', () => {
    it('is credited once to where its page was opened, and a retry or restore adds nothing', async () => {
      const adult = await learner();
      const before = await metric('plus.start.looks');
      const body = { platform: 'google', productId: 'app.hevalo.plus.monthly', receipt: plan('looks'), from: 'looks' };
      expect((await call(adult, 'POST', '/iap/redeem', body)).statusCode).toBe(200);
      expect((await call(adult, 'POST', '/iap/redeem', body)).json()).toMatchObject({ kind: 'plus', duplicate: true });
      expect((await call(adult, 'POST', '/iap/redeem', { ...body, from: undefined })).statusCode).toBe(200);
      expect(await metric('plus.start.looks')).toBe(before + 1);
    });

    it('counts a free week as a start and as a trial', async () => {
      const adult = await learner();
      const [starts, trials] = [await metric('plus.start.letters'), await metric('plus.trial.letters')];
      const res = await call(adult, 'POST', '/iap/redeem', { platform: 'apple', productId: 'app.hevalo.plus.yearly', receipt: plan('trial', { trial: true }), from: 'letters' });
      expect(res.statusCode, res.body).toBe(200);
      expect([await metric('plus.start.letters'), await metric('plus.trial.letters')]).toEqual([starts + 1, trials + 1]);
    });

    it('credits a plan from an older app to the page, and leaves a Play change of plan uncounted', async () => {
      const adult = await learner();
      const before = await metric('plus.start.page');
      await call(adult, 'POST', '/iap/redeem', { platform: 'google', productId: 'app.hevalo.plus.monthly', receipt: plan('old') });
      expect(await metric('plus.start.page')).toBe(before + 1);
      const change = plan('changed', { replaces: `sub_old_${suffix}` });
      expect((await call(adult, 'POST', '/iap/redeem', { platform: 'google', productId: 'app.hevalo.plus.yearly', receipt: change })).statusCode).toBe(200);
      expect(await metric('plus.start.page')).toBe(before + 1);
    });
  });

  describe('the admin table', () => {
    it('sums each entry point over the days asked, the page last', async () => {
      const someone = await learner();
      const day = new Date('2001-03-04T12:00:00Z');
      await countPlusView(pool, null, someone.id, 'family', 'ios', day);
      await countPlusView(pool, null, someone.id, 'family', 'android', new Date(day.getTime() + DAY));
      await countPlusView(pool, null, someone.id, 'family', 'web', new Date(day.getTime() - 5 * DAY));
      await countPlusStart(pool, 'family', true, day);
      await countPlusStart(pool, 'page', false, day);
      const rows = await plusFunnel(pool, '2001-03-04', '2001-03-05');
      expect(rows.map((r) => r.from)).toEqual(['games', 'host', 'offline', 'family', 'shop', 'looks', 'letters', 'composer', 'vault', 'settings', 'week', 'page']);
      expect(rows.find((r) => r.from === 'family')).toEqual({ from: 'family', views: { ios: 1, android: 1, web: 0 }, starts: 1, trials: 1 });
      expect(rows.find((r) => r.from === 'page')).toEqual({ from: 'page', views: { ios: 0, android: 0, web: 0 }, starts: 1, trials: 0 });
    });

    it('is read by staff only', async () => {
      const ip = '10.174.250.1';
      const made = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: { email: `fun_admin_${suffix}@it.kurda.app`, username: `funadmin${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
        remoteAddress: ip,
      });
      await activate(app, pool, made);
      const token = made.json().tokens.accessToken as string;
      await pool.query(`UPDATE users SET roles = '{admin}' WHERE id = $1`, [made.json().user.id]);
      await pass2fa(app, token, ip);
      const res = await app.inject({ method: 'GET', url: '/admin/analytics/plus?from=2001-03-04&to=2001-03-05', headers: { authorization: `Bearer ${token}` }, remoteAddress: ip });
      expect(res.statusCode).toBe(200);
      expect(res.json().rows).toHaveLength(12);
      // staff pages are hidden from everyone else
      expect((await call(await learner(), 'GET', '/admin/analytics/plus')).statusCode).toBe(404);
    });

    it('counts a look once a day per entry point where Redis remembers', async () => {
      if (!REDIS_URL) return;
      const redis = new Redis(REDIS_URL);
      try {
        const someone = await learner();
        const day = new Date('2001-04-05T08:00:00Z');
        expect(await countPlusView(pool, redis, someone.id, 'host', 'ios', day)).toBe(true);
        expect(await countPlusView(pool, redis, someone.id, 'host', 'android', day)).toBe(false);
        expect(await countPlusView(pool, redis, someone.id, 'offline', 'ios', day)).toBe(true);
      } finally {
        redis.disconnect();
      }
    });
  });
});
