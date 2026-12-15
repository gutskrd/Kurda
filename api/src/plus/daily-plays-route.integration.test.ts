/**
 * Games for everyone against real Postgres and Redis: someone without Hevalo+ starts as many rounds as they like, and
 * the answers older phone apps still read before offering a game say every game is open.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { dictionaryKey, letterKey } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

const WORDS = ['malan', 'kurdi', 'rojan', 'zarok', 'aveji', 'bajar', 'welat', 'zanik'];

interface User {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL || !REDIS_URL)('games for everyone (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const entryIds: string[] = [];
  let ip = 0;

  const register = async (tag: string): Promise<User> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `gplay_${tag}_${suffix}@it.kurda.app`,
        username: `gp_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(30),
      },
      remoteAddress: `10.154.0.${++ip}`,
    });
    expect(res.statusCode).toBe(201);
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  };
  const call = async (who: User, method: 'GET' | 'POST', url: string, payload?: unknown) => {
    const res = await app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${who.token}` },
      ...(payload !== undefined ? { payload: payload as object } : {}),
      remoteAddress: '10.154.1.1',
    });
    return { status: res.statusCode, body: res.body ? res.json() : null };
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    for (const w of WORDS) {
      const r = await pool.query<{ id: string }>(
        `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games)
         VALUES ($1, $2, $3, 'kurmanji', true) RETURNING id`,
        [w, letterKey(w), dictionaryKey(w)],
      );
      entryIds.push(r.rows[0]!.id);
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    if (entryIds.length) await pool.query(`DELETE FROM dict_entries WHERE id = ANY($1)`, [entryIds]);
    await pool.end();
    await app.close();
  });

  it('lets someone without Hevalo+ play round after round', async () => {
    const someone = await register('rounds');
    for (let i = 0; i < 3; i++) expect((await call(someone, 'POST', '/wordle/practice', { difficulty: 'easy' })).status).toBe(200);
    const daily = await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' });
    expect(daily.status).toBe(200);
    // the word of the day is still one puzzle a day: asking again goes back to it
    const back = await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' });
    expect(back.body.id).toBe(daily.body.id);
  });

  it('tells older apps that every game is open, today and every day', async () => {
    const someone = await register('older');
    const plays = await call(someone, 'GET', '/me/daily-plays');
    expect(plays.status).toBe(200);
    expect(plays.body).toMatchObject({ unlimited: true, used: [] });
    expect(plays.body.resetsInSec).toBeGreaterThan(0);
    expect(plays.body.resetsInSec).toBeLessThanOrEqual(86_400);
    const today = await call(someone, 'GET', '/wordle/today');
    expect(today.body).toMatchObject({ daily: [], practice: null, plays: { unlimited: true, used: [] } });
  });
});
