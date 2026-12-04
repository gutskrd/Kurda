/**
 * Asking people on an old phone app to update, against real Postgres: a superadmin sets the oldest allowed and newest
 * versions per store; an app older than the oldest gets 426 everywhere but session upkeep and the status, one older
 * than the newest only hears of it, and requests without the header (the website) are never stopped. Only requests
 * that name a version are touched, so the shared rows cannot disturb other test files.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('asking old phone apps to update (integration)', { timeout: 30_000 }, () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', CORS_ORIGINS: 'https://hevalo.app' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let n = 0;
  const ip = (): string => `10.207.${Math.floor(++n / 250)}.${(n % 250) + 1}`;
  let owner = { id: '', token: '' };
  let member = { id: '', token: '' };

  async function person(tag: string): Promise<{ id: string; token: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `upd_${tag}_${suffix}@it.kurda.app`, username: `upd_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip(),
    });
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  }

  const call = (who: { token: string } | null, method: 'GET' | 'POST' | 'PUT', url: string, opts: { version?: string; payload?: object } = {}) =>
    app.inject({
      method,
      url,
      headers: { ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(opts.version ? { 'x-app-version': opts.version } : {}) },
      payload: opts.payload,
      remoteAddress: ip(),
    });

  const set = (ios: object, android: object = { minimum: null, latest: null }) => call(owner, 'PUT', '/admin/app-versions', { payload: { ios, android } });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await person('owner');
    member = await person('member');
    await pool.query(`UPDATE users SET roles = '{admin,superadmin}' WHERE id = $1`, [owner.id]);
    await pass2fa(app, owner.token, ip());
  });

  afterAll(async () => {
    await pool.query(`UPDATE app_versions SET minimum = NULL, latest = NULL, updated_by = NULL`);
    await pool.query(`DELETE FROM users WHERE email LIKE $1`, [`upd_%_${suffix}@it.kurda.app`]);
    await pool.end();
    await app.close();
  });

  it('is for superadmins only, and refuses versions that are not versions', async () => {
    // The console answers anyone without a role as if it were not there.
    expect([403, 404]).toContain((await call(member, 'GET', '/admin/app-versions')).statusCode);
    expect([403, 404]).toContain((await call(member, 'PUT', '/admin/app-versions', { payload: { ios: { minimum: '9.0', latest: null }, android: { minimum: null, latest: null } } })).statusCode);
    expect((await set({ minimum: '1.x', latest: null })).statusCode).toBe(400);
    const backwards = await set({ minimum: '2.0', latest: '1.9' });
    expect(backwards.statusCode).toBe(400);
    expect(backwards.json().code).toBe('INVALID_VERSION');
  });

  it('stops an app older than the oldest allowed, everywhere but the status and session upkeep', async () => {
    const res = await set({ minimum: '1.2.0', latest: '1.5.0' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().settings.ios).toEqual({ minimum: '1.2.0', latest: '1.5.0' });

    const old = await call(member, 'GET', '/me', { version: 'ios/1.1.9' });
    expect(old.statusCode).toBe(426);
    expect(old.headers['cache-control']).toBe('no-store');
    expect(old.json()).toMatchObject({ code: 'UPDATE_REQUIRED', update: { required: true, latest: '1.5.0' } });
    expect((await call(null, 'POST', '/auth/login', { version: 'ios/1.0', payload: {} })).statusCode).toBe(426);

    // Updating never signs anyone out, and the update screen can ask whether it is still needed.
    expect((await call(null, 'POST', '/auth/refresh', { version: 'ios/1.0', payload: { refreshToken: 'nope' } })).statusCode).not.toBe(426);
    const status = await call(null, 'GET', '/status', { version: 'ios/1.1.9' });
    expect(status.statusCode).toBe(200);
    expect(status.json().update).toEqual({ required: true, latest: '1.5.0' });

    // The website, another store and an up-to-date app go on as before.
    expect((await call(member, 'GET', '/me')).statusCode).toBe(200);
    expect((await call(member, 'GET', '/me', { version: 'android/1.0.0' })).statusCode).toBe(200);
    expect((await call(member, 'GET', '/me', { version: 'ios/1.5.0' })).statusCode).toBe(200);
    expect((await call(member, 'GET', '/me', { version: 'nonsense' })).statusCode).toBe(200);
  });

  it('only tells an app older than the newest that there is an update', async () => {
    await set({ minimum: '1.2.0', latest: '1.5.0' });
    expect((await call(member, 'GET', '/me', { version: 'ios/1.3' })).statusCode).toBe(200);
    expect((await call(null, 'GET', '/status', { version: 'ios/1.3' })).json().update).toEqual({ required: false, latest: '1.5.0' });
    expect((await call(null, 'GET', '/status', { version: 'ios/1.5.0' })).json().update).toBeNull();
    expect((await call(null, 'GET', '/status')).json()).not.toHaveProperty('update');
  });

  it('puts raising the oldest allowed version in the security log, and only that', async () => {
    const logged = () =>
      pool
        .query<{ details: object }>(`SELECT details FROM security_events WHERE kind = 'console.app_update_required' AND user_id = $1 ORDER BY occurred_at`, [owner.id])
        .then((r) => r.rows.map((row) => row.details));
    await set({ minimum: '1.2.0', latest: '1.5.0' });
    await vi.waitFor(async () => expect((await logged()).length).toBeGreaterThan(0));
    const before = (await logged()).length;
    await set({ minimum: '1.4.0', latest: '1.5.0' });
    await vi.waitFor(async () => expect(await logged()).toHaveLength(before + 1));
    expect((await logged()).at(-1)).toMatchObject({ ios: { from: '1.2.0', to: '1.4.0' } });
    // Lowering it again shuts nobody out.
    await set({ minimum: null, latest: '1.5.0' });
    await new Promise((r) => setTimeout(r, 200));
    expect(await logged()).toHaveLength(before + 1);
  });
});
