/** Console sessions bound to a key, against real Postgres and Redis: what a copied token, refresh token or proof can still do. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';
import { TestSessionKey } from '../test/session-key-kit.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Tokens {
  accessToken: string;
  refreshToken: string;
  familyId: string;
  keyThumbprint: string | null;
}

describe.skipIf(!DATABASE_URL || !REDIS_URL)('console sessions bound to a key (integration)', () => {
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const password = 'a-strong-password1';
  let n = 0;

  async function staff(name: string): Promise<{ id: string; email: string }> {
    n += 1;
    const email = `${name}_${suffix}@it.kurda.app`;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email, username: `${name}_${suffix}`.slice(0, 30), password, acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: `10.97.0.${n}`,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    await pool.query(`UPDATE users SET roles = '{admin,superadmin}' WHERE id = $1`, [id]);
    return { id, email };
  }

  async function signIn(email: string, proof?: string): Promise<Tokens> {
    n += 1;
    const res = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      headers: { 'x-device-id': `console-${suffix}-${email}` },
      payload: { email, password, ...(proof === undefined ? {} : { proof }) },
      remoteAddress: `10.97.1.${n}`,
    });
    expect(res.statusCode, res.body).toBe(200);
    return res.json().tokens as Tokens;
  }

  const session = (accessToken: string, dpop?: string) =>
    app.inject({ method: 'GET', url: '/admin/session', headers: { authorization: `Bearer ${accessToken}`, ...(dpop ? { dpop } : {}) } });

  const refresh = (email: string, refreshToken: string, dpop?: string) =>
    app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: { 'x-device-id': `console-${suffix}-${email}`, ...(dpop ? { dpop } : {}) },
      payload: { refreshToken },
      remoteAddress: '10.97.2.1',
    });

  const events = async (userId: string, kind: string): Promise<number> =>
    (await pool.query(`SELECT count(*)::int AS n FROM security_events WHERE kind = $2 AND user_id = $1`, [userId, kind])).rows[0].n as number;

  /** A new staff member signed in with a new key. */
  async function bound(name: string) {
    const who = await staff(name);
    const key = await TestSessionKey.make();
    const tokens = await signIn(who.email, await key.prove('POST', '/admin/auth/login'));
    expect(tokens.keyThumbprint).toBe(key.thumbprint);
    return { who, key, tokens };
  }

  beforeAll(async () => {
    app = buildApp(loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool?.end();
    await app?.close();
  });

  it('answers the browser that holds the key, and refuses the copied token everywhere else', async () => {
    const { who, key, tokens } = await bound('kbCopy');
    const mine = await session(tokens.accessToken, await key.prove('GET', '/admin/session', { accessToken: tokens.accessToken }));
    expect(mine.statusCode, mine.body).toBe(200);

    const copied = await session(tokens.accessToken);
    expect(copied.statusCode).toBe(401);
    expect(copied.json()).toMatchObject({ code: 'SESSION_PROOF_REQUIRED', details: { now: expect.any(Number) } });

    const thief = await TestSessionKey.make();
    const guessed = await session(tokens.accessToken, await thief.prove('GET', '/admin/session', { accessToken: tokens.accessToken }));
    expect(guessed.json().code).toBe('SESSION_PROOF_REQUIRED');

    // the copy is not good for the account's own routes either
    const me = await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${tokens.accessToken}` } });
    expect(me.statusCode).toBe(401);
    // one alert an hour for the account, not one per try
    await expect.poll(() => events(who.id, 'session.without_key')).toBe(1);
  });

  it('takes a proof once, and says nothing in the security log about a wrong clock or a repeat', async () => {
    const { who, key, tokens } = await bound('kbOnce');
    const proof = await key.prove('GET', '/admin/session', { accessToken: tokens.accessToken });
    expect((await session(tokens.accessToken, proof)).statusCode).toBe(200);
    expect((await session(tokens.accessToken, proof)).json().code).toBe('SESSION_PROOF_REQUIRED');

    const late = await session(tokens.accessToken, await key.prove('GET', '/admin/session', { accessToken: tokens.accessToken, skew: -3600 }));
    expect(late.json().code).toBe('SESSION_PROOF_REQUIRED');
    expect(Math.abs(late.json().details.now - Date.now() / 1000)).toBeLessThan(5);
    expect(await events(who.id, 'session.without_key')).toBe(0);
  });

  it('stays bound through a refresh', async () => {
    const { who, key, tokens } = await bound('kbRefresh');
    const res = await refresh(who.email, tokens.refreshToken, await key.prove('POST', '/auth/refresh'));
    expect(res.statusCode, res.body).toBe(200);
    const next = res.json() as Tokens;
    expect((await session(next.accessToken)).statusCode).toBe(401);
    expect((await session(next.accessToken, await key.prove('GET', '/admin/session', { accessToken: next.accessToken }))).statusCode).toBe(200);
  });

  it('refuses a refresh without the key and keeps the session', async () => {
    const { who, key, tokens } = await bound('kbBare');
    const bare = await refresh(who.email, tokens.refreshToken);
    expect(bare.statusCode).toBe(401);
    expect(bare.json().code).toBe('INVALID_REFRESH');

    const late = await refresh(who.email, tokens.refreshToken, await key.prove('POST', '/auth/refresh', { skew: 900 }));
    expect(late.statusCode).toBe(401);
    expect(late.json().code).toBe('SESSION_PROOF_REQUIRED');

    expect((await refresh(who.email, tokens.refreshToken, await key.prove('POST', '/auth/refresh'))).statusCode).toBe(200);
  });

  it('ends the session when its refresh token turns up under another key', async () => {
    const { who, key, tokens } = await bound('kbMoved');
    const thief = await TestSessionKey.make();
    const moved = await refresh(who.email, tokens.refreshToken, await thief.prove('POST', '/auth/refresh'));
    expect(moved.statusCode).toBe(401);
    expect(await events(who.id, 'session.moved')).toBe(1);
    expect((await session(tokens.accessToken, await key.prove('GET', '/admin/session', { accessToken: tokens.accessToken }))).statusCode).toBe(401);
  });

  it('signs in without a key where the browser has none or its proof does not hold, and works as before', async () => {
    const who = await staff('kbNone');
    const key = await TestSessionKey.make();
    for (const proof of [undefined, 'not a proof', await key.prove('POST', '/somewhere/else')]) {
      const tokens = await signIn(who.email, proof);
      expect(tokens.keyThumbprint).toBeNull();
      expect((await session(tokens.accessToken)).statusCode).toBe(200);
      expect((await refresh(who.email, tokens.refreshToken)).statusCode).toBe(200);
    }
  });

  it('binds a session signed in from a device whose clock is wrong', async () => {
    const who = await staff('kbClock');
    const key = await TestSessionKey.make();
    const tokens = await signIn(who.email, await key.prove('POST', '/admin/auth/login', { skew: 86_400 }));
    expect(tokens.keyThumbprint).toBe(key.thumbprint);
  });

  it('says which of a person’s sessions are locked to their browser', async () => {
    const { key, tokens } = await bound('kbList');
    const list = async (accessToken: string, dpop?: string) =>
      (await app.inject({ method: 'GET', url: '/me/sessions', headers: { authorization: `Bearer ${accessToken}`, ...(dpop ? { dpop } : {}) } })).json() as {
        sessions: { current: boolean; keyBound: boolean }[];
      };
    const mine = await list(tokens.accessToken, await key.prove('GET', '/me/sessions', { accessToken: tokens.accessToken }));
    expect(mine.sessions.find((s) => s.current)).toMatchObject({ keyBound: true });
    expect(mine.sessions.find((s) => !s.current)).toMatchObject({ keyBound: false });
  });

  it('leaves an unbound session’s 2FA steps alone', async () => {
    const who = await staff('kbSteps');
    const tokens = await signIn(who.email);
    await expect(pass2fa(app, tokens.accessToken, '10.97.3.1')).resolves.toBeTruthy();
  });
});
