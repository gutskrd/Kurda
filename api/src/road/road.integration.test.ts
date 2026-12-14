/** The learner's own road against real Postgres: sealing it with its goal, changing it, /me, the export and closing. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { GdprService } from '../gdpr/service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('learner road (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const userIds: string[] = [];

  async function makeUser(n: string): Promise<{ id: string; token: string }> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `road_${suffix}_${n}@it.kurda.app`,
        username: `road_${suffix}_${n}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: `10.41.0.${n}`,
    });
    await activate(app, pool, reg);
    const id = reg.json().user.id as string;
    userIds.push(id);
    return { id, token: reg.json().tokens.accessToken };
  }

  const authed = (token: string, method: 'GET' | 'PUT', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.41.0.99' });

  const plan = { name: 'Rojda', title: null, for: 'family', level: 'some', goal: 30 };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1)`, [userIds]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('has no road until one is sealed', async () => {
    const u = await makeUser('1');
    const me = await authed(u.token, 'GET', '/me');
    expect(me.statusCode).toBe(200);
    expect(me.json().user.road).toBeNull();
  });

  it('seals the road with its goal, and /me carries it back', async () => {
    const u = await makeUser('2');
    const res = await authed(u.token, 'PUT', '/me/road', { ...plan, name: '  Rojda  ' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().road).toMatchObject({ name: 'Rojda', title: null, for: 'family', level: 'some' });
    expect(res.json().goal).toMatchObject({ goal: 30 });
    const me = (await authed(u.token, 'GET', '/me')).json().user;
    expect(me.road).toMatchObject({ name: 'Rojda', title: null, for: 'family', level: 'some' });
    expect(Date.parse(me.road.sealedAt)).not.toBeNaN();
    expect((await authed(u.token, 'GET', '/me/daily-goal')).json()).toMatchObject({ goal: 30 });
  });

  it('changes the road later but keeps the day it was first sealed', async () => {
    const u = await makeUser('3');
    await authed(u.token, 'PUT', '/me/road', plan);
    await pool.query(`UPDATE users SET road_sealed_at = now() - interval '3 days' WHERE id = $1`, [u.id]);
    const before = (await authed(u.token, 'GET', '/me')).json().user.road.sealedAt;
    const res = await authed(u.token, 'PUT', '/me/road', { ...plan, title: 'Ji bo dayika min', goal: 10 });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().road).toMatchObject({ title: 'Ji bo dayika min', sealedAt: before });
    // a lower goal holds today at once
    expect(res.json().goal).toMatchObject({ goal: 10, effectiveGoal: 10 });
  });

  it('keeps which Kurdish was asked for, and an app that does not ask leaves it as it is', async () => {
    const u = await makeUser('6');
    const sealed = await authed(u.token, 'PUT', '/me/road', { ...plan, dialect: 'ckb' });
    expect(sealed.statusCode, sealed.body).toBe(200);
    expect(sealed.json().road).toMatchObject({ dialect: 'ckb' });
    const older = await authed(u.token, 'PUT', '/me/road', { ...plan, goal: 20 });
    expect(older.json().road).toMatchObject({ dialect: 'ckb' });
    const changed = await authed(u.token, 'PUT', '/me/road', { ...plan, dialect: 'unsure' });
    expect(changed.json().road).toMatchObject({ dialect: 'unsure' });
    expect((await authed(u.token, 'GET', '/me')).json().user.road).toMatchObject({ dialect: 'unsure' });
    // a road sealed before the question was asked has none
    const v = await makeUser('7');
    expect((await authed(v.token, 'PUT', '/me/road', plan)).json().road).toMatchObject({ dialect: null });
  });

  it('keeps when in the day the learner plans to learn, and an app that does not ask leaves it as it is', async () => {
    const u = await makeUser('8');
    const sealed = await authed(u.token, 'PUT', '/me/road', { ...plan, when: 'dinner' });
    expect(sealed.statusCode, sealed.body).toBe(200);
    expect(sealed.json().road).toMatchObject({ when: 'dinner' });
    expect((await authed(u.token, 'PUT', '/me/road', { ...plan, goal: 20 })).json().road).toMatchObject({ when: 'dinner' });
    expect((await authed(u.token, 'PUT', '/me/road', { ...plan, when: 'breakfast' })).json().road).toMatchObject({ when: 'breakfast' });
    expect((await authed(u.token, 'GET', '/me')).json().user.road).toMatchObject({ when: 'breakfast' });
    expect((await authed(u.token, 'PUT', '/me/road', { ...plan, when: 'midnight' })).statusCode).toBe(400);
    const v = await makeUser('9');
    expect((await authed(v.token, 'PUT', '/me/road', plan)).json().road).toMatchObject({ when: null });
  });

  it('refuses a road with a bad part, and changes nothing', async () => {
    const u = await makeUser('4');
    for (const bad of [
      { ...plan, name: '' },
      { ...plan, name: 'x'.repeat(31) },
      { ...plan, name: 'see https://x.io' },
      { ...plan, name: '1234' },
      { ...plan, title: '<b>mine</b>' },
      { ...plan, for: 'boss' },
      { ...plan, level: 'expert' },
      { ...plan, dialect: 'zazaki' },
      { ...plan, goal: 25 },
    ]) {
      const res = await authed(u.token, 'PUT', '/me/road', bad);
      expect(res.statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await authed(u.token, 'GET', '/me')).json().user.road).toBeNull();
    expect((await authed(u.token, 'GET', '/me/daily-goal')).json()).toMatchObject({ goal: 20 });
  });

  it('asks for a session', async () => {
    const res = await app.inject({ method: 'PUT', url: '/me/road', payload: plan, remoteAddress: '10.41.0.98' });
    expect(res.statusCode).toBe(401);
  });

  it('lets a guest seal one, since the phone builds the road before the account', async () => {
    const made = await app.inject({ method: 'POST', url: '/auth/guest', payload: {}, headers: { 'x-device-id': `road-device-${suffix}` }, remoteAddress: '10.41.0.50' });
    expect(made.statusCode, made.body).toBe(201);
    userIds.push(made.json().user.id);
    const res = await authed(made.json().tokens.accessToken, 'PUT', '/me/road', plan);
    expect(res.statusCode, res.body).toBe(200);
  });

  it('is in the data export and gone once the account is closed', async () => {
    const u = await makeUser('5');
    await authed(u.token, 'PUT', '/me/road', { ...plan, title: 'Rêya min', dialect: 'kmr', when: 'bed' });
    const gdpr = new GdprService(pool);
    const data = await gdpr.buildExport(u.id);
    expect(data.user).toMatchObject({ road_name: 'Rojda', road_title: 'Rêya min', road_dialect: 'kmr', road_for: 'family', road_level: 'some', road_when: 'bed' });
    await pool.query(`UPDATE users SET deletion_requested_at = now() - interval '31 days' WHERE id = $1`, [u.id]);
    await gdpr.anonymizeExpired();
    const row = await pool.query(`SELECT road_name, road_title, road_dialect, road_for, road_level, road_when, road_sealed_at FROM users WHERE id = $1`, [u.id]);
    expect(row.rows[0]).toEqual({ road_name: null, road_title: null, road_dialect: null, road_for: null, road_level: null, road_when: null, road_sealed_at: null });
  });
});
