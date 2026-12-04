/**
 * The sign-in read's cache against Postgres: a run of requests reads the session once, and every way a session ends
 * or an account changes is heard before the next request, whether a route or a hand-written statement made it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { poolQuiet, queriesDuring } from '../test/query-count.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface Session {
  id: string;
  email: string;
  token: string;
  refresh: string;
}

describe.skipIf(!DATABASE_URL)('the sign-in read’s cache (integration)', { timeout: 60_000 }, () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  let n = 0;
  const ip = (): string => `10.189.${Math.floor(++n / 250)}.${(n % 250) + 1}`;
  const password = 'a-strong-password1';

  async function person(tag: string): Promise<Session> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `sc_${tag}_${s}@it.kurda.app`, username: `sc_${tag}_${s}`.slice(0, 30), password, acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip(),
    });
    await activate(app, pool, res);
    const { user, tokens } = res.json();
    return { id: user.id, email: `sc_${tag}_${s}@it.kurda.app`, token: tokens.accessToken, refresh: tokens.refreshToken };
  }

  async function signIn(who: Session): Promise<Session> {
    const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: who.email, password }, remoteAddress: ip() });
    expect(res.statusCode).toBe(200);
    return { ...who, token: res.json().tokens.accessToken, refresh: res.json().tokens.refreshToken };
  }

  // one address for everything signed in, so a counted call is not a new network's first sighting
  const call = (token: string, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload ? { payload } : {}), remoteAddress: '10.189.250.1' });
  const status = async (who: Session) => (await call(who.token, 'GET', '/me')).statusCode;
  const familyOf = (token: string): string => JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()).fam;
  const isSessionRead = (q: string) => /AS session_live FROM users WHERE id = \$1/.test(q);
  const heard = () => app.sessions!.settled();

  /** The statements one counted request sends, after an uncounted one settled the day's first writes and filled the cache. */
  async function counted(token: string, url: string): Promise<string[]> {
    await call(token, 'GET', url);
    await poolQuiet(app.db);
    const run = await queriesDuring(app.db, () => call(token, 'GET', url));
    expect(run.result.statusCode).toBe(200);
    return run.statements.filter((q) => !/FROM maintenance/.test(q));
  }

  beforeAll(async () => {
    app = buildApp(config, { sessionCache: true });
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    await heard();
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE $1`, [`%_${s}@it.kurda.app`]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('reads a session once for a run of requests', async () => {
    const ana = await person('ana');
    expect(app.sessions!.serving).toBe(true);
    const unread = await counted(ana.token, '/chat/unread');
    expect(unread.filter(isSessionRead), unread.join('\n')).toEqual([]);
    expect(unread, unread.join('\n')).toHaveLength(2);
    const beat = await counted(ana.token, '/me');
    expect(beat.filter(isSessionRead)).toEqual([]);
  });

  it('hears a sign-out', async () => {
    const ben = await person('ben');
    expect(await status(ben)).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/auth/logout', payload: { refreshToken: ben.refresh }, remoteAddress: ip() })).statusCode).toBe(200);
    await heard();
    expect(await status(ben)).toBe(401);
  });

  it('hears a password change: the other sessions end, and this one goes on with its new token', async () => {
    const here = await person('cem');
    const there = await signIn(here);
    expect([await status(here), await status(there)]).toEqual([200, 200]);
    const res = await call(here.token, 'POST', '/me/password', { currentPassword: password, newPassword: 'another-strong-password2' });
    expect(res.statusCode).toBe(200);
    await heard();
    expect(await status(there)).toBe(401);
    expect(await status(here)).toBe(401);
    expect(await status({ ...here, token: res.json().accessToken })).toBe(200);
  });

  it('hears one device signed out, then every device', async () => {
    const here = await person('dil');
    const there = await signIn(here);
    expect([await status(here), await status(there)]).toEqual([200, 200]);
    expect((await call(here.token, 'DELETE', `/me/sessions/${familyOf(there.token)}`)).statusCode).toBe(200);
    await heard();
    expect([await status(here), await status(there)]).toEqual([200, 401]);
    expect((await call(here.token, 'DELETE', '/me/sessions')).statusCode).toBe(200);
    await heard();
    expect(await status(here)).toBe(401);
  });

  it('hears a ban, a suspension and a deletion, whoever writes them', async () => {
    for (const change of [
      `UPDATE users SET banned_at = now() WHERE id = $1`,
      `UPDATE users SET banned_at = now(), banned_until = now() + interval '1 day' WHERE id = $1`,
      `UPDATE users SET deleted_at = now() WHERE id = $1`,
    ]) {
      const who = await person(`e${++n}`);
      expect(await status(who)).toBe(200);
      await pool.query(change, [who.id]);
      await heard();
      const res = await call(who.token, 'GET', '/me');
      expect(res.statusCode, change).toBe(403);
      expect(res.json().code).toBe('ACCOUNT_DISABLED');
    }
  });

  it('hears a session’s tokens removed, as a family change removes them', async () => {
    const who = await person('fer');
    expect(await status(who)).toBe(200);
    await pool.query(`DELETE FROM refresh_tokens WHERE family_id = $1`, [familyOf(who.token)]);
    await heard();
    expect(await status(who)).toBe(401);
  });

  it('reads again after any change to what the check reads, and only then', async () => {
    const who = await person('gul');
    const parent = await person('hev');
    const changes: Array<[string, unknown[]]> = [
      [`UPDATE users SET roles = ARRAY['user', 'moderator'] WHERE id = $1`, [who.id]],
      [`UPDATE users SET roles = ARRAY['user'] WHERE id = $1`, [who.id]],
      [`UPDATE users SET held_at = now(), hold_reason = 'possible_return' WHERE id = $1`, [who.id]],
      [`UPDATE users SET held_at = NULL, hold_reason = NULL WHERE id = $1`, [who.id]],
      [`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [who.id]],
      [`UPDATE users SET birth_year = 1990, birth_month = 6 WHERE id = $1`, [who.id]],
      [`UPDATE users SET email_verified_at = email_verified_at - interval '1 second' WHERE id = $1`, [who.id]],
      [`INSERT INTO parental_links (parent_id, teen_id) VALUES ($2, $1)`, [who.id, parent.id]],
      [`UPDATE parental_links SET ended_at = now(), ended_by = 'parent' WHERE teen_id = $1`, [who.id]],
      [`DELETE FROM parental_links WHERE teen_id = $1`, [who.id]],
    ];
    for (const [sql, params] of changes) {
      await counted(who.token, '/chat/unread');
      await pool.query(sql, params);
      await heard();
      const run = await queriesDuring(app.db, () => call(who.token, 'GET', '/chat/unread'));
      expect(run.statements.filter(isSessionRead), sql).toHaveLength(1);
    }
    // what the check does not read leaves it kept
    await counted(who.token, '/chat/unread');
    await pool.query(`UPDATE users SET bio = 'Silav', last_seen_at = now() WHERE id = $1`, [who.id]);
    await heard();
    const run = await queriesDuring(app.db, () => call(who.token, 'GET', '/chat/unread'));
    expect(run.statements.filter(isSessionRead)).toEqual([]);
  });
});
