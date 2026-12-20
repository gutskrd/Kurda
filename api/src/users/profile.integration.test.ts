/** GET/PATCH /me against real Postgres (CI integration job). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { sanitizeBio } from './routes.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe('sanitizeBio (unit)', () => {
  it('strips tags and angle brackets, keeps Kurdish text', () => {
    expect(sanitizeBio('Silav! <script>alert(1)</script> Ez ji Amedê me <3')).toBe(
      'Silav! alert(1) Ez ji Amedê me 3',
    );
  });

  it('removes control characters and caps length', () => {
    expect(sanitizeBio('a' + String.fromCharCode(7) + 'bc')).toBe('abc');
    expect(sanitizeBio('x'.repeat(500)).length).toBe(300);
  });
});

describe.skipIf(!DATABASE_URL)('profile endpoints (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let token: string;
  let userId: string;
  const suffix = Date.now().toString(36);

  const me = (method: 'GET' | 'PATCH', payload?: Record<string, unknown>, authToken = token) =>
    app.inject({
      method,
      url: '/me',
      payload,
      headers: authToken ? { authorization: `Bearer ${authToken}` } : {},
      remoteAddress: '10.10.0.1',
    });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `me_${suffix}@it.kurda.app`,
        username: `me_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.10.0.2',
    });
    await activate(app, pool, res);
    token = res.json().tokens.accessToken;
    userId = res.json().user.id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await pool.end();
    await app.close();
  });

  it('GET /me returns the full own profile; 401 without auth', async () => {
    const res = await me('GET');
    expect(res.statusCode).toBe(200);
    const user = res.json().user;
    expect(user.id).toBe(userId);
    // The suite confirms its account as a person would; what matters is that the DTO carries the real state.
    expect(user.emailVerified).toBe(true);
    expect(user.roles).toEqual([]);
    expect((await me('GET', undefined, '')).statusCode).toBe(401);
  });

  it('PATCH updates displayName, bio (sanitized), locale and timezone', async () => {
    const res = await me('PATCH', {
      displayName: 'Rojda Amed',
      bio: 'Hînbûna kurdî <script>evil()</script>',
      locale: 'ku',
      timezone: 'Europe/Berlin',
    });
    expect(res.statusCode).toBe(200);
    const user = res.json().user;
    expect(user.displayName).toBe('Rojda Amed');
    expect(user.bio).not.toContain('<');
    expect(user.bio).toContain('Hînbûna kurdî');
    expect(user.locale).toBe('ku');
    expect(user.timezone).toBe('Europe/Berlin');
  });

  it('PATCH answers the whole account as GET /me does, so a saved country and the membership stay in the apps', async () => {
    const res = await me('PATCH', { country: 'nl' });
    expect(res.statusCode).toBe(200);
    const saved = res.json().user;
    const read = (await me('GET')).json().user;
    expect(saved.country).toBe('NL');
    expect(Object.keys(saved).sort()).toEqual(Object.keys(read).sort());
    expect(saved).toHaveProperty('premium');
    expect(saved).toHaveProperty('selectedAvatarKey');
  });

  it('ignores unknown/privileged fields on PATCH /me (no mass assignment)', async () => {
    const before = await pool.query<{ email_verified_at: Date | null }>(
      `SELECT email_verified_at FROM users WHERE id = $1`,
      [userId],
    );
    const res = await me('PATCH', {
      displayName: 'Legit Name',
      // attacker-supplied privileged fields — must never be written
      xp: 999_999,
      roles: ['superadmin'],
      isAdmin: true,
      emailVerified: true,
      zer: 999_999,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.displayName).toBe('Legit Name');
    // the privileged columns are untouched in the database
    const row = await pool.query<{ xp: number; roles: string[]; email_verified_at: Date | null }>(
      `SELECT xp, roles, email_verified_at FROM users WHERE id = $1`,
      [userId],
    );
    expect(row.rows[0]!.xp).toBe(0);
    expect(row.rows[0]!.roles).toEqual([]);
    // Unchanged rather than null: an attacker must not be able to move this column, which a null check stops proving
    // once the account is confirmed.
    expect(row.rows[0]!.email_verified_at).toEqual(before.rows[0]!.email_verified_at);
  });

  it('keeps Home’s day row shown until hidden, and shows it again when asked', async () => {
    expect((await me('GET')).json().user.homeToday).toBe(true);
    const hidden = await me('PATCH', { homeToday: false });
    expect(hidden.statusCode).toBe(200);
    expect(hidden.json().user.homeToday).toBe(false);
    expect((await me('GET')).json().user.homeToday).toBe(false);
    expect((await me('PATCH', { homeToday: true })).json().user.homeToday).toBe(true);
    expect((await me('PATCH', { homeToday: 'no' })).statusCode).toBe(400);
  });

  it('rejects invalid timezones and empty patches', async () => {
    expect((await me('PATCH', { timezone: 'Mars/OlympusMons' })).statusCode).toBe(400);
    expect((await me('PATCH', {})).statusCode).toBe(400);
  });

  /* Intl takes some zone names Postgres does not know, and one stored would fail every query of the account's day, so they are refused. */
  it('refuses a zone the app’s date code takes but the database does not know', async () => {
    const before = (await pool.query<{ timezone: string }>(`SELECT timezone FROM users WHERE id = $1`, [userId])).rows[0]!.timezone;
    for (const timezone of ['BET', 'AET', 'SystemV/EST5', 'US/Pacific-New']) {
      // the premise: the date code would take it
      expect(() => new Intl.DateTimeFormat('en', { timeZone: timezone }), timezone).not.toThrow();
      const res = await me('PATCH', { timezone });
      expect(res.statusCode, timezone).toBe(400);
      expect(res.json()).toMatchObject({ code: 'VALIDATION_ERROR', details: [{ path: 'timezone' }] });
    }
    const after = (await pool.query<{ timezone: string }>(`SELECT timezone FROM users WHERE id = $1`, [userId])).rows[0]!.timezone;
    expect(after).toBe(before);
  });

  it('timezone change hits the 1/week cooldown (anti streak time-travel)', async () => {
    // the profile test above already moved this user to Europe/Berlin
    const again = await me('PATCH', { timezone: 'Asia/Tokyo' });
    expect(again.statusCode).toBe(429);
    expect(again.json().code).toBe('TIMEZONE_CHANGE_COOLDOWN');
    // re-setting the SAME timezone is a no-op, not a violation
    expect((await me('PATCH', { timezone: 'Europe/Berlin' })).statusCode).toBe(200);
  });

  it('does not change a username: that is done with the password, at POST /me/username', async () => {
    const before = (await me('GET')).json().user.username as string;
    const res = await me('PATCH', { username: `nû_${suffix}`.slice(0, 30) });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('USERNAME_CHANGE_ELSEWHERE');
    // and nothing sent with it is written either: the request is refused whole
    const mixed = await me('PATCH', { username: `nû_${suffix}`.slice(0, 30), bio: 'changed along the way' });
    expect(mixed.statusCode).toBe(400);
    const after = (await me('GET')).json().user;
    expect(after.username).toBe(before);
    expect(after.bio).not.toBe('changed along the way');
  });
});
