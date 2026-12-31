/** Registration flow against real Postgres (CI integration job). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { verifyAccessToken } from './tokens.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('POST /auth/register (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const email = (n: string) => `${n}_${suffix}@it.kurda.app`;
  const uname = (n: string) => `${n}_${suffix}`.slice(0, 30);

  const register = (body: Record<string, unknown>, ip = '10.1.0.1') =>
    app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { acceptTerms: true, birthYear: 1990, birthMonth: 6, ...body },
      remoteAddress: ip,
    });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('creates an account and auto-logs-in with working tokens', async () => {
    const res = await register({
      email: email('rojda'),
      username: uname('rojda'),
      password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      displayName: 'Rojda',
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.user.username).toBe(uname('rojda'));
    expect(body.user.passwordHash).toBeUndefined();
    expect(body.tokens.refreshToken).toBeDefined();

    const claims = await verifyAccessToken(config, body.tokens.accessToken);
    expect(claims?.sub).toBe(body.user.id);

    // refresh token stored hashed, never raw
    const rows = await pool.query(`SELECT token_hash FROM refresh_tokens WHERE user_id = $1`, [
      body.user.id,
    ]);
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0].token_hash).not.toBe(body.tokens.refreshToken);

    // password stored as argon2id
    const u = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [body.user.id]);
    expect(u.rows[0].password_hash).toContain('$argon2id$');
  });

  it('keeps the time zone it is sent, and gives UTC for one the database does not know', async () => {
    const zoneOf = async (res: { json: () => { user: { id: string } } }) =>
      (await pool.query<{ timezone: string }>(`SELECT timezone FROM users WHERE id = $1`, [res.json().user.id])).rows[0]!.timezone;
    const kept = await register({ email: email('tzkept'), username: uname('tzkept'), password: 'a-strong-password1', timezone: 'Europe/Berlin' }, '10.1.0.7');
    expect(kept.statusCode).toBe(201);
    expect(await zoneOf(kept)).toBe('Europe/Berlin');
    // the app's date code would take it; the database would not
    const odd = await register({ email: email('tzodd'), username: uname('tzodd'), password: 'a-strong-password1', timezone: 'BET' }, '10.1.0.8');
    expect(odd.statusCode).toBe(201);
    expect(await zoneOf(odd)).toBe('UTC');
  });

  it('duplicate email returns a safe generic error (no enumeration)', async () => {
    const first = await register({ email: email('dup'), username: uname('dupa'), password: 'a-strong-password1' }, '10.1.0.2');
    // an address is kept for the account that confirmed it; one never confirmed does not hold it (pending-signups)
    await pool.query(`UPDATE users SET email_verified_at = now() WHERE id = $1`, [first.json().user.id]);
    const res = await register(
      { email: email('dup'), username: uname('dupb'), password: 'a-strong-password1' },
      '10.1.0.3',
    );
    expect(res.statusCode).toBe(409);
    const body = res.json();
    expect(body.code).toBe('REGISTRATION_FAILED');
    expect(body.message).not.toContain(email('dup'));
  });

  it('duplicate username returns USERNAME_TAKEN (usernames are public)', async () => {
    await register({ email: email('u1'), username: uname('şêrîn'), password: 'a-strong-password1' }, '10.1.0.4');
    const res = await register(
      { email: email('u2'), username: uname('şêrîn'), password: 'a-strong-password1' },
      '10.1.0.5',
    );
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('USERNAME_TAKEN');
  });

  it('validates the body (weak password) via the standard envelope', async () => {
    const res = await register(
      { email: email('weak'), username: uname('weak'), password: 'short' },
      '10.1.0.6',
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('VALIDATION_ERROR');
  });

  it('rate limits registration attempts per IP (5/min)', async () => {
    let last;
    for (let i = 0; i < 6; i++) {
      last = await register(
        { email: email(`rl${i}`), username: uname(`rl${i}`), password: 'a-strong-password1' },
        '10.9.9.9',
      );
    }
    expect(last?.statusCode).toBe(429);
    expect(last?.json().code).toBe('RATE_LIMITED');
  });

  describe('POST /auth/login', () => {
    const login = (body: Record<string, unknown>, ip: string) =>
      app.inject({ method: 'POST', url: '/auth/login', payload: body, remoteAddress: ip });

    beforeAll(async () => {
      await register(
        { email: email('login'), username: uname('login'), password: 'a-strong-password1' },
        '10.2.0.1',
      );
    });

    it('returns user + tokens on valid credentials', async () => {
      const res = await login({ email: email('login'), password: 'a-strong-password1' }, '10.2.0.2');
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.user.username).toBe(uname('login'));
      const claims = await verifyAccessToken(config, body.tokens.accessToken);
      expect(claims?.sub).toBe(body.user.id);
    });

    it('wrong password and unknown email return the identical error', async () => {
      const wrongPw = await login({ email: email('login'), password: 'wrong-password' }, '10.2.0.3');
      const noUser = await login(
        { email: email('ghost'), password: 'a-strong-password1' },
        '10.2.0.4',
      );
      expect(wrongPw.statusCode).toBe(401);
      expect(noUser.statusCode).toBe(401);
      expect(wrongPw.json().code).toBe('INVALID_CREDENTIALS');
      expect(noUser.json().code).toBe(wrongPw.json().code);
      expect(noUser.json().message).toBe(wrongPw.json().message);
    });

    it('rate limits login attempts per IP (5/min)', async () => {
      let last;
      for (let i = 0; i < 6; i++) {
        last = await login({ email: email('login'), password: 'wrong' }, '10.9.9.8');
      }
      expect(last?.statusCode).toBe(429);
    });
  });

  describe('POST /auth/refresh (rotation)', () => {
    const refresh = (refreshToken: string, ip: string) =>
      app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken }, remoteAddress: ip });

    async function freshTokens(name: string, ip: string) {
      const res = await register(
        { email: email(name), username: uname(name), password: 'a-strong-password1' },
        ip,
      );
      return res.json().tokens as { accessToken: string; refreshToken: string };
    }

    it('rotates: new pair works, and reusing the old token kills the family', async () => {
      const t0 = await freshTokens('rot', '10.3.0.1');

      const r1 = await refresh(t0.refreshToken, '10.3.0.2');
      expect(r1.statusCode).toBe(200);
      const t1 = r1.json();
      expect(t1.refreshToken).not.toBe(t0.refreshToken);
      expect(t1.refreshTokenId).toBeUndefined(); // internals not exposed
      expect(await verifyAccessToken(config, t1.accessToken)).not.toBeNull();

      // replaying the rotated token = theft signal
      const replay = await refresh(t0.refreshToken, '10.3.0.3');
      expect(replay.statusCode).toBe(401);
      expect(replay.json().code).toBe('REFRESH_REUSED');

      // the whole family is dead, including the newest token
      const afterRevoke = await refresh(t1.refreshToken, '10.3.0.4');
      expect(afterRevoke.statusCode).toBe(401);
    });

    const onDevice = (refreshToken: string, device: string, ip: string, more: Record<string, string> = {}) =>
      app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken }, headers: { 'x-device-id': device, ...more }, remoteAddress: ip });

    async function deviceTokens(name: string, device: string, ip: string) {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: { acceptTerms: true, birthYear: 1990, birthMonth: 6, email: email(name), username: uname(name), password: 'a-strong-password1' },
        headers: { 'x-device-id': device },
        remoteAddress: ip,
      });
      expect(res.statusCode).toBe(201);
      return res.json().tokens as { accessToken: string; refreshToken: string };
    }

    /** The token was rotated longer ago than two refreshes racing each other. */
    const passed = (refreshToken: string) =>
      pool.query(`UPDATE refresh_tokens SET revoked_at = now() - interval '11 seconds' WHERE token_hash = encode(digest($1, 'sha256'), 'hex')`, [refreshToken]);

    // One browser's tabs share a session and can refresh it together; the loser must not sign everyone out.
    describe('a refresh racing another from the same device', () => {
      it('is refused without ending the session', async () => {
        const device = `race-${suffix}-a`;
        const t0 = await deviceTokens('racea', device, '10.3.1.1');
        const won = await onDevice(t0.refreshToken, device, '10.3.1.1');
        expect(won.statusCode).toBe(200);

        const lost = await onDevice(t0.refreshToken, device, '10.3.1.1');
        expect(lost.statusCode).toBe(401);
        expect(lost.json().code).toBe('REFRESH_RACED');

        // the winner's tokens still work
        expect((await onDevice(won.json().refreshToken, device, '10.3.1.1')).statusCode).toBe(200);
      });

      it('lets exactly one of several at once through', async () => {
        const device = `race-${suffix}-b`;
        const t0 = await deviceTokens('raceb', device, '10.3.1.2');
        const all = await Promise.all(Array.from({ length: 5 }, () => onDevice(t0.refreshToken, device, '10.3.1.2')));
        const codes = all.map((r) => (r.statusCode === 200 ? 'ok' : r.json().code)).sort();
        expect(codes).toEqual(['REFRESH_RACED', 'REFRESH_RACED', 'REFRESH_RACED', 'REFRESH_RACED', 'ok']);
        const winner = all.find((r) => r.statusCode === 200)!;
        expect((await onDevice(winner.json().refreshToken, device, '10.3.1.2')).statusCode).toBe(200);
      });

      it('is still reuse from another device, however soon', async () => {
        const device = `race-${suffix}-c`;
        const t0 = await deviceTokens('racec', device, '10.3.1.3');
        const won = await onDevice(t0.refreshToken, device, '10.3.1.3');
        expect(won.statusCode).toBe(200);

        const thief = await onDevice(t0.refreshToken, `elsewhere-${suffix}`, '10.3.1.4');
        expect(thief.json().code).toBe('REFRESH_REUSED');
        expect((await onDevice(won.json().refreshToken, device, '10.3.1.3')).statusCode).toBe(401);
      });

      it('is reuse once the moment has passed', async () => {
        const device = `race-${suffix}-d`;
        const t0 = await deviceTokens('raced', device, '10.3.1.5');
        const won = await onDevice(t0.refreshToken, device, '10.3.1.5');
        expect(won.statusCode).toBe(200);
        const next = await onDevice(won.json().refreshToken, device, '10.3.1.5');
        expect(next.statusCode).toBe(200);
        await passed(t0.refreshToken);

        const late = await onDevice(t0.refreshToken, device, '10.3.1.5');
        expect(late.json().code).toBe('REFRESH_REUSED');
        expect((await onDevice(next.json().refreshToken, device, '10.3.1.5')).statusCode).toBe(401);
      });
    });

    // A weak connection loses answers too; the phone must not be signed out for one it never got.
    describe('an answer the phone never got', () => {
      it('is made again for the token it still holds, as often as it is lost', async () => {
        const device = `lost-${suffix}-a`;
        const t0 = await deviceTokens('losta', device, '10.3.3.1');
        for (let i = 0; i < 2; i += 1) {
          expect((await onDevice(t0.refreshToken, device, '10.3.3.1')).statusCode).toBe(200);
          await passed(t0.refreshToken);
        }
        const heard = await onDevice(t0.refreshToken, device, '10.3.3.1');
        expect(heard.statusCode).toBe(200);
        expect((await onDevice(heard.json().refreshToken, device, '10.3.3.1')).statusCode).toBe(200);
      });

      it('is made again at once for the phone app, which never renews twice at the same time', async () => {
        const device = `lost-${suffix}-f`;
        const t0 = await deviceTokens('lostf', device, '10.3.3.7');
        const phone = { 'x-app-version': 'android/1.1.0' };
        expect((await onDevice(t0.refreshToken, device, '10.3.3.7', phone)).statusCode).toBe(200);
        const heard = await onDevice(t0.refreshToken, device, '10.3.3.7', phone);
        expect(heard.statusCode).toBe(200);
        expect((await onDevice(heard.json().refreshToken, device, '10.3.3.7', phone)).statusCode).toBe(200);
      });

      it('is worth nothing afterwards: whoever presents it ends the session', async () => {
        const device = `lost-${suffix}-b`;
        const t0 = await deviceTokens('lostb', device, '10.3.3.2');
        const lost = await onDevice(t0.refreshToken, device, '10.3.3.2');
        await passed(t0.refreshToken);
        const heard = await onDevice(t0.refreshToken, device, '10.3.3.2');
        expect(heard.statusCode).toBe(200);

        expect((await onDevice(lost.json().refreshToken, device, '10.3.3.2')).json().code).toBe('REFRESH_REUSED');
        expect((await onDevice(heard.json().refreshToken, device, '10.3.3.2')).statusCode).toBe(401);
      });

      it('is not made again for another device, one unnamed, or the admin console', async () => {
        const asks: [string, (token: string) => Promise<{ json(): { code?: string } }>][] = [
          ['c', (token) => onDevice(token, `elsewhere-${suffix}`, '10.3.3.4')],
          ['d', (token) => refresh(token, '10.3.3.5')],
        ];
        for (const [name, again] of asks) {
          const device = `lost-${suffix}-${name}`;
          const t0 = await deviceTokens(`lost${name}`, device, '10.3.3.3');
          expect((await onDevice(t0.refreshToken, device, '10.3.3.3')).statusCode).toBe(200);
          await passed(t0.refreshToken);
          expect((await again(t0.refreshToken)).json().code).toBe('REFRESH_REUSED');
        }

        const device = `lost-${suffix}-e`;
        const t0 = await deviceTokens('loste', device, '10.3.3.6');
        await pool.query(`UPDATE refresh_tokens SET console = true WHERE token_hash = encode(digest($1, 'sha256'), 'hex')`, [t0.refreshToken]);
        expect((await onDevice(t0.refreshToken, device, '10.3.3.6')).statusCode).toBe(200);
        await passed(t0.refreshToken);
        expect((await onDevice(t0.refreshToken, device, '10.3.3.6')).json().code).toBe('REFRESH_REUSED');
      });
    });

    // A copied session key is worth nothing off the device it was made on.
    describe('a session bound to its device', () => {
      const movedFor = async (refreshToken: string) =>
        (
          await pool.query(
            `SELECT count(*)::int AS n FROM security_events WHERE kind = 'session.moved'
               AND user_id = (SELECT user_id FROM refresh_tokens WHERE token_hash = encode(digest($1, 'sha256'), 'hex'))`,
            [refreshToken],
          )
        ).rows[0].n as number;

      it('ends the session when its key turns up on another device', async () => {
        const device = `bound-${suffix}-a`;
        const t0 = await deviceTokens('bounda', device, '10.3.2.1');
        const thief = await onDevice(t0.refreshToken, `copied-${suffix}`, '10.3.2.2');
        expect(thief.statusCode).toBe(401);
        expect(thief.json().code).toBe('INVALID_REFRESH');
        expect(await movedFor(t0.refreshToken)).toBe(1);
        // the owner's own device is signed out too, since nobody can tell which copy is the real one
        expect((await onDevice(t0.refreshToken, device, '10.3.2.1')).statusCode).toBe(401);
      });

      it('refuses a refresh that names no device, and keeps the session', async () => {
        const device = `bound-${suffix}-b`;
        const t0 = await deviceTokens('boundb', device, '10.3.2.3');
        const bare = await refresh(t0.refreshToken, '10.3.2.4');
        expect(bare.statusCode).toBe(401);
        expect(bare.json().code).toBe('INVALID_REFRESH');
        expect(await movedFor(t0.refreshToken)).toBe(0);
        expect((await onDevice(t0.refreshToken, device, '10.3.2.3')).statusCode).toBe(200);
      });

      it('gives a session opened without a device the first one that refreshes it', async () => {
        const t0 = await freshTokens('boundc', '10.3.2.5');
        const first = await onDevice(t0.refreshToken, `bound-${suffix}-c`, '10.3.2.5');
        expect(first.statusCode).toBe(200);
        const elsewhere = await onDevice(first.json().refreshToken, `copied-${suffix}-c`, '10.3.2.6');
        expect(elsewhere.json().code).toBe('INVALID_REFRESH');
      });
    });

    it('rejects unknown and expired tokens', async () => {
      const unknown = await refresh('a'.repeat(43), '10.3.0.5');
      expect(unknown.statusCode).toBe(401);
      expect(unknown.json().code).toBe('INVALID_REFRESH');

      const t = await freshTokens('exp', '10.3.0.6');
      await pool.query(
        `UPDATE refresh_tokens SET expires_at = now() - interval '1 hour'
         WHERE token_hash = encode(digest($1, 'sha256'), 'hex')`,
        [t.refreshToken],
      );
      const expired = await refresh(t.refreshToken, '10.3.0.7');
      expect(expired.statusCode).toBe(401);
      expect(expired.json().code).toBe('REFRESH_EXPIRED');
    });
  });
});
