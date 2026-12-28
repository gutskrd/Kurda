/**
 * The day's round of each game against real Postgres and Redis: one finished round a day without Hevalo+, alone or as the
 * host, a round cut short started again, going back to a round and joining somebody's game never counted, a failed start
 * handed back, and members never counted.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { DAILY_PLAY_USED, FREE_STARTS_PER_DAY, dictionaryKey, letterKey } from '@kurda/shared';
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

describe.skipIf(!DATABASE_URL || !REDIS_URL)('the day’s round of each game (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', DAILY_FREE_PLAY: 'true' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const entryIds: string[] = [];
  let raceText = '';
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
  /** a practice round played to the end */
  const playPractice = async (who: User) => {
    const made = await practice(who);
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    const id = made.body.id as string;
    const { target } = (await pool.query<{ target: string }>(`SELECT target FROM wordle_games WHERE id = $1`, [id])).rows[0]!;
    expect((await call(who, 'POST', `/wordle/games/${id}/guesses`, { word: target })).body.status).toBe('won');
  };
  const makeMember = (who: User) => pool.query(`UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1`, [who.id]);
  const friends = async (tag: string): Promise<[User, User]> => {
    const host = await register(`${tag}h`);
    const friend = await register(`${tag}f`);
    await befriend(pool, host.id, friend.id);
    return [host, friend];
  };
  const openBattle = (host: User) => call(host, 'POST', '/play/lobbies', { game: 'wordle-battle', settings: { difficulty: 'easy' } });
  /** a Peyvok Battle's lobby with both in it */
  const battle = async (host: User, friend: User): Promise<string> => {
    const made = await openBattle(host);
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const id = made.body.lobbyId as string;
    const { code } = (await call(host, 'GET', `/wordle/battles/${id}`)).body as { code: string };
    expect((await call(friend, 'POST', '/play/join', { code })).status).toBe(200);
    return id;
  };
  const start = (host: User, id: string) => call(host, 'POST', `/wordle/battles/${id}/start`);
  /** plays a started battle to the end: everyone guesses the word */
  const finish = async (id: string, players: User[]) => {
    const target = (await pool.query<{ target: string }>(`SELECT target FROM wordle_battles WHERE id = $1`, [id])).rows[0]!.target;
    for (const p of players) expect((await call(p, 'POST', `/wordle/battles/${id}/guesses`, { word: target })).status).toBe(200);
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
    // enough words for Last Letter to be offered, in letters no real word has together
    const filler = await pool.query<{ id: string }>(
      `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games, letter_count)
       SELECT w, w, w, 'kurmanji', true, length(w)
         FROM (SELECT 'zzp' || translate(lpad(i::text, 4, '0'), '0123456789', 'bcdfghjklm') AS w FROM generate_series(1, 1600) i) g
       RETURNING id`,
    );
    entryIds.push(...filler.rows.map((row) => row.id));
    await app.cache.del('mp-availability', 'last-letter:kmr');
    const text = await pool.query<{ id: string }>(`INSERT INTO race_texts (title, body, active) VALUES ('T', 'Ev nivîsek dirêj e ji bo pêşbaziyê.', false) RETURNING id`);
    raceText = text.rows[0]!.id;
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
    await pool.query(`DELETE FROM race_texts WHERE id = $1`, [raceText]);
    if (entryIds.length) await pool.query(`DELETE FROM dict_entries WHERE id = ANY($1)`, [entryIds]);
    await pool.end();
    await app.close();
  });

  it('gives someone who is not a member one round a day, then says when the next one comes', async () => {
    const someone = await register('one');
    expect(await plays(someone)).toMatchObject({ unlimited: false, used: [] });
    await playPractice(someone);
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

  it('lets a round left unfinished be started again, a few times a day', async () => {
    const someone = await register('cut');
    for (let i = 0; i < FREE_STARTS_PER_DAY; i++) {
      expect((await plays(someone)).used).toEqual([]);
      expect((await practice(someone)).status).toBe(200);
    }
    expect((await plays(someone)).used).toEqual(['peyvok']);
    expect((await practice(someone)).body.code).toBe(DAILY_PLAY_USED);
  });

  it('finds the finished round of every game a person plays alone', async () => {
    const someone = await register('alone');
    const daily = dailyPlayFor(app);
    const session = (game: string): string =>
      `INSERT INTO game_sessions (user_id, game, dialect, difficulty, items, total_count, expires_at, finished_at)
       VALUES ($1, '${game}', 'kmr', 'beginner', '[]', 5, now() + interval '1 hour', now())`;
    const finishedNow = {
      race: `INSERT INTO race_games (user_id, text_id, finished_at) VALUES ($1, '${raceText}', now())`,
      rhyme: `INSERT INTO rhyme_games (user_id, prompt, window_ms, status, ended_at) VALUES ($1, 'nan', 60000, 'ended', now())`,
      'cloud-flight': session('cloud-flight'),
      'memory-thief': session('memory-thief'),
      detective: session('detective'),
    } as const;
    for (const [game, sql] of Object.entries(finishedNow)) {
      await daily.take(someone.id, game as keyof typeof finishedNow);
      expect((await plays(someone)).used, game).not.toContain(game);
      await pool.query(sql, [someone.id]);
      expect((await plays(someone)).used, game).toContain(game);
    }
  });

  it('never counts going back to today’s puzzle', async () => {
    const someone = await register('back');
    const first = await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' });
    expect(first.status).toBe(200);
    const back = await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' });
    expect(back.status).toBe(200);
    expect(back.body.id).toBe(first.body.id);
    const { target } = (await pool.query<{ target: string }>(`SELECT target FROM wordle_games WHERE id = $1`, [first.body.id])).rows[0]!;
    expect((await call(someone, 'POST', `/wordle/games/${first.body.id as string}/guesses`, { word: target })).status).toBe(200);
    expect((await call(someone, 'POST', '/wordle/daily', { difficulty: 'easy' })).status).toBe(200);
    expect((await practice(someone)).status).toBe(429);
  });

  it('lets a member play as often as they like', async () => {
    const member = await register('mem');
    await makeMember(member);
    for (let i = 0; i <= FREE_STARTS_PER_DAY; i++) await playPractice(member);
    expect(await plays(member)).toMatchObject({ unlimited: true, used: [] });
  });

  it('gives one round a day again from the moment a membership ends', async () => {
    const member = await register('ended');
    await makeMember(member);
    for (let i = 0; i <= FREE_STARTS_PER_DAY; i++) await playPractice(member);
    await pool.query(`UPDATE users SET premium_until = now() - interval '1 second' WHERE id = $1`, [member.id]);
    expect(await plays(member)).toMatchObject({ unlimited: false, used: [] });
    await playPractice(member);
    expect(await plays(member)).toMatchObject({ unlimited: false, used: ['peyvok'] });
    expect((await practice(member)).body.code).toBe(DAILY_PLAY_USED);
  });

  it('hands the start back when it fails, however often, and counts a game dealt to one phone at once', async () => {
    const someone = await register('fail');
    const daily = dailyPlayFor(app);
    for (let i = 0; i <= FREE_STARTS_PER_DAY; i++) {
      await expect(daily.around(someone.id, 'race', async () => Promise.reject(new Error('broken start')))).rejects.toThrow('broken start');
      await expect(daily.aroundTable(someone.id, 'impostor', async () => Promise.reject(new Error('broken deal')))).rejects.toThrow('broken deal');
    }
    expect((await plays(someone)).used).toEqual([]);
    await daily.aroundTable(someone.id, 'impostor', async () => 'dealt');
    expect((await plays(someone)).used).toEqual(['impostor']);
  });

  it('counts a coloured picture once the phone says it is painted, and says so when there was one today', async () => {
    const someone = await register('paint');
    expect((await call(someone, 'POST', '/games/colouring/finished', {})).status).toBe(200);
    expect((await plays(someone)).used).toEqual(['colouring']);
    const second = await call(someone, 'POST', '/games/colouring/finished', {});
    expect(second.status).toBe(429);
    expect(second.body.code).toBe(DAILY_PLAY_USED);
    expect((await app.inject({ method: 'POST', url: '/games/colouring/finished', payload: {} })).statusCode).toBe(401);
  });

  it('counts a game with friends for its host once it is played, and never for the one who joins', async () => {
    const [host, friend] = await friends('join');
    // a lobby nobody plays in costs nothing, however many are opened
    expect((await openBattle(host)).status).toBe(201);
    const id = await battle(host, friend);
    expect((await plays(host)).used).toEqual([]);
    expect((await start(host, id)).status).toBe(200);
    expect((await plays(host)).used).toEqual([]);
    await finish(id, [host, friend]);
    expect((await plays(host)).used).toEqual(['peyvok']);
    expect((await plays(friend)).used).toEqual([]);

    const again = await openBattle(host);
    expect(again.status).toBe(429);
    expect(again.body).toMatchObject({ code: DAILY_PLAY_USED, details: { game: 'peyvok' } });
    // the one who joined still has their own round, and joining stays free once that is played too
    await playPractice(friend);
    const [other] = await friends('join2');
    await befriend(pool, other.id, friend.id);
    expect((await start(other, await battle(other, friend))).status).toBe(200);
  });

  it('refuses to start a lobby whose host played the round since, and leaves the lobby as it was', async () => {
    const [host, friend] = await friends('since');
    const id = await battle(host, friend);
    await playPractice(host);
    const refused = await start(host, id);
    expect(refused.status).toBe(429);
    expect(refused.body.code).toBe(DAILY_PLAY_USED);
    expect((await call(friend, 'GET', `/wordle/battles/${id}`)).body.status).toBe('lobby');
    await makeMember(host);
    expect((await start(host, id)).status).toBe(200);
  });

  it('lets a member host as often as they like, with guests who are not members', async () => {
    const [host, friend] = await friends('mhost');
    await makeMember(host);
    for (let i = 0; i < 2; i++) {
      const id = await battle(host, friend);
      expect((await start(host, id)).status).toBe(200);
      await finish(id, [host, friend]);
    }
    expect((await plays(friend)).used).toEqual([]);
  });

  it('makes whoever asks for a rematch its host, so their friend plays on for free', async () => {
    const [host, friend] = await friends('again');
    const id = await battle(host, friend);
    await start(host, id);
    await finish(id, [host, friend]);
    const url = `/play/wordle-battle/${id}/rematch`;
    expect((await call(host, 'POST', url)).body.code).toBe(DAILY_PLAY_USED);
    expect((await call(friend, 'POST', url)).body).toMatchObject({ offeredByMe: true, nextLobbyId: null });
    const yes = await call(host, 'POST', url);
    expect(yes.status).toBe(200);
    expect(yes.body.nextLobbyId).toBeTruthy();
    expect((await plays(friend)).used).toEqual(['peyvok']);

    // both have played theirs now, so neither can ask for a third
    await finish(yes.body.nextLobbyId, [host, friend]);
    const third = `/play/wordle-battle/${yes.body.nextLobbyId as string}/rematch`;
    for (const who of [host, friend]) expect((await call(who, 'POST', third)).body.code).toBe(DAILY_PLAY_USED);
    // one of them a member is enough, whoever asks
    await makeMember(friend);
    expect((await call(host, 'POST', third)).body.offeredByMe).toBe(true);
    expect((await call(friend, 'POST', third)).body.nextLobbyId).toBeTruthy();
  });

  it('gives no rematch when the one who asked has played the round elsewhere since', async () => {
    const [host, friend] = await friends('gone');
    const id = await battle(host, friend);
    await start(host, id);
    await finish(id, [host, friend]);
    const url = `/play/wordle-battle/${id}/rematch`;
    expect((await call(friend, 'POST', url)).status).toBe(200);
    await playPractice(friend);
    const yes = await call(host, 'POST', url);
    expect(yes.status).toBe(200);
    expect(yes.body.nextLobbyId).toBeNull();
  });

  it('asks the host again before the next round of a bigger game', async () => {
    const [host, friend] = await friends('round');
    const third = await register('roundt');
    await befriend(pool, host.id, third.id);
    const id = await battle(host, friend);
    const { code } = (await call(host, 'GET', `/wordle/battles/${id}`)).body as { code: string };
    expect((await call(third, 'POST', '/play/join', { code })).status).toBe(200);
    await start(host, id);
    await finish(id, [host, friend, third]);
    const url = `/play/wordle-battle/${id}/rematch`;
    expect((await call(host, 'POST', url)).body.code).toBe(DAILY_PLAY_USED);
    await makeMember(host);
    expect((await call(host, 'POST', url)).body.nextLobbyId).toBeTruthy();
  });

  it('counts a table game against the lobby’s own game, alone and with friends together', async () => {
    const [host, friend] = await friends('table');
    const made = await call(host, 'POST', '/play/lobbies', { game: 'last-letter', settings: { dialect: 'kmr' } });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    const id = made.body.lobbyId as string;
    const { code } = (await call(host, 'GET', `/mp/last-letter/${id}`)).body as { code: string };
    expect((await call(friend, 'POST', '/play/join', { code })).status).toBe(200);
    // another game's address does not make it another game's round
    expect((await call(host, 'POST', `/mp/quiz/${id}/start`)).status).toBe(200);
    expect((await plays(host)).used).toEqual([]);
    await pool.query(`UPDATE game_lobby_players SET moves = 3 WHERE lobby_id = $1 AND user_id = $2`, [id, host.id]);
    await pool.query(`UPDATE game_lobbies SET status = 'finished' WHERE id = $1`, [id]);
    // a game only its host played is not one with friends
    expect((await plays(host)).used).toEqual([]);
    await pool.query(`UPDATE game_lobby_players SET moves = 2 WHERE lobby_id = $1 AND user_id = $2`, [id, friend.id]);
    expect((await plays(host)).used).toEqual(['last-letter']);
    expect((await call(host, 'POST', '/mp/last-letter/solo', { dialect: 'kmr' })).body.code).toBe(DAILY_PLAY_USED);
    expect((await plays(friend)).used).toEqual([]);
  });

  it('hands the round back when a game has nothing to play with', async () => {
    const someone = await register('empty');
    const res = await call(someone, 'POST', '/games/solo/sessions', { game: 'cloud-flight', dialect: 'ckb', difficulty: 'hard', locale: 'en' });
    expect(res.status, JSON.stringify(res.body)).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect((await app.redis!.get(`play:cloud-flight:${new Date().toISOString().slice(0, 10)}:${someone.id}`)) ?? '0').toBe('0');
  });
});
