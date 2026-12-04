/** POST /me/heartbeat against real Postgres: what it writes, and what it leaves alone when nothing has changed. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('presence heartbeat (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let token: string;
  let userId: string;
  const suffix = Date.now().toString(36);

  const beat = () =>
    app.inject({ method: 'POST', url: '/me/heartbeat', headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.10.7.1' });
  const seen = async (): Promise<Date | null> =>
    (await pool.query<{ last_seen_at: Date | null }>(`SELECT last_seen_at FROM users WHERE id = $1`, [userId])).rows[0]!.last_seen_at;
  const today = async (): Promise<number> =>
    (await pool.query(`SELECT 1 FROM user_activity_days WHERE day = current_date AND user_id = $1`, [userId])).rowCount ?? 0;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `beat_${suffix}@it.kurda.app`,
        username: `beat_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: '10.10.7.2',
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

  it('marks you seen and active today on the first beat', async () => {
    await pool.query(`UPDATE users SET last_seen_at = NULL WHERE id = $1`, [userId]);
    await pool.query(`DELETE FROM user_activity_days WHERE user_id = $1`, [userId]);
    const res = await beat();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    expect(await seen()).not.toBeNull();
    expect(await today()).toBe(1);
  });

  it('leaves a recent last-seen time as it is, so a beat inside three minutes writes nothing', async () => {
    await pool.query(`UPDATE users SET last_seen_at = now() - interval '2 minutes' WHERE id = $1`, [userId]);
    const before = await seen();
    expect((await beat()).json()).toEqual({ ok: true });
    expect(await seen()).toEqual(before);
    expect(await today()).toBe(1);
  });

  it('moves the last-seen time on once it is older than three minutes, so you stay online', async () => {
    await pool.query(`UPDATE users SET last_seen_at = now() - interval '4 minutes' WHERE id = $1`, [userId]);
    const before = (await seen())!;
    await beat();
    const after = (await seen())!;
    expect(after.getTime()).toBeGreaterThan(before.getTime() + 3 * 60_000);
  });

  it('adds the day’s row on a new day even when the last-seen time is too recent to move', async () => {
    await pool.query(`UPDATE users SET last_seen_at = now() - interval '1 minute' WHERE id = $1`, [userId]);
    await pool.query(`DELETE FROM user_activity_days WHERE user_id = $1`, [userId]);
    const before = await seen();
    await beat();
    expect(await today()).toBe(1);
    expect(await seen()).toEqual(before);
  });
});
