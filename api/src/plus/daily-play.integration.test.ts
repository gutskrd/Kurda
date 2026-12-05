/**
 * The daily free play against real Postgres and Redis: one start of each game a day without Hevalo+, going back to a
 * round and joining a friend never counted, a failed start handed back, and members never counted at all.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { DAILY_PLAY_USED, dictionaryKey, letterKey } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { befriend } from '../test/social.js';
import { dailyPlayFor } from './daily-play.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

const WORDS = ['malan', 'kurdi', 'rojan', 'zarok', 'aveji', 'bajar', 'welat', 'zanik'];

interface User {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL || !REDIS_URL)('the daily free play (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', DAILY_FREE_PLAY: 'true' });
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
        email: `dplay_${tag}_${suffix}@it.kurda.app`,
        username: `dp_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(30),
      },
      remoteAddress: `10.153.${Math.floor(ip / 200)}.${(ip++ % 200) + 1}`,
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
      remoteAddress: `10.153.251.${(Number.parseInt(who.id.slice(0, 2), 16) % 250) + 1}`,
    });
    return { status: res.statusCode, body: res.body ? res.json() : null, retryAfter: res.headers['retry-after'] };
  };
  const plays = async (who: User) => (await call(who, 'GET', '/me/daily-plays')).body as { unlimited: boolean; used: string[]; resetsInSec: number };
  const practice = (who: User) => call(who, 'POST', '/wordle/practice', { difficulty: 'easy' });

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

  it('gives someone who is not a member one round a day, then says when the next one comes', async () => {
    const someone = await register('one');
    expect(await plays(someone)).toMatchObject({ unlimited: false, used: [] });
    expect((await practice(someone)).status).toBe(200);
    const again = await practice(someone);
    expect(again.status).toBe(429);
    expect(again.body.code).toBe(DAILY_PLAY_USED);
    expect(again.body.details.game).toBe('peyvok');
    expect(again.body.details.retryAfterSec).toBeGreaterThan(0);
    expect(again.body.details.retryAfterSec).toBeLessThanOrEqual(86_400);
    expect(Number(again.retryAfter)).toBe(again.body.details.retryAfterSec);
    expect((await plays(someone)).used).toEqual(['peyvok']);
    // each game has its own play
    expect((await call(someone, 'POST', '/rhyme/training', { dialect: 'kurmanci' })).status).not.toBe(429);
  });

  it('never counts going back to today’s puzzle', async () => {
    const someone = await register('back');
    const first = await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' });
    expect(first.status).toBe(200);
    const back = await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' });
    expect(back.status).toBe(200);
    expect(back.body.gameId ?? back.body.id).toBe(first.body.gameId ?? first.body.id);
    expect((await practice(someone)).status).toBe(429);
  });

  it('lets a member play as often as they like', async () => {
    const member = await register('mem');
    await pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [member.id]);
    for (let i = 0; i < 3; i++) expect((await practice(member)).status).toBe(200);
    expect(await plays(member)).toMatchObject({ unlimited: true, used: [] });
  });

  it('hands the play back when the start fails', async () => {
    const someone = await register('fail');
    const daily = dailyPlayFor(app);
    await expect(daily.around(someone.id, 'race', async () => Promise.reject(new Error('broken start')))).rejects.toThrow('broken start');
    expect((await plays(someone)).used).toEqual([]);
    await daily.around(someone.id, 'race', async () => null, () => false);
    expect((await plays(someone)).used).toEqual([]);
    await daily.around(someone.id, 'race', async () => 'made');
    expect((await plays(someone)).used).toEqual(['race']);
  });

  it('counts hosting a game with friends, but never joining one', async () => {
    const host = await register('host');
    const friend = await register('friend');
    await befriend(pool, host.id, friend.id);
    const made = await call(host, 'POST', '/play/lobbies', { game: 'wordle-battle', settings: { difficulty: 'easy', maxPlayers: 2 } });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    expect((await plays(host)).used).toEqual(['peyvok']);
    const { code } = (await call(host, 'GET', `/wordle/battles/${made.body.lobbyId as string}`)).body as { code: string };
    expect((await call(friend, 'POST', '/play/join', { code })).status).toBe(200);
    expect((await plays(friend)).used).toEqual([]);
    expect((await practice(friend)).status).toBe(200);
    const second = await call(host, 'POST', '/play/lobbies', { game: 'wordle-battle', settings: { difficulty: 'easy', maxPlayers: 2 } });
    expect(second.status).toBe(429);
    expect(second.body.code).toBe(DAILY_PLAY_USED);
  });
});
