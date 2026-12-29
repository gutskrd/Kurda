/**
 * The season's XP board against real Postgres, and Redis when present: this season's totals highest first, ties sharing
 * a place, paged to the board's depth, the weekly board's listing rules, last season's totals left out, the team ranked
 * like anyone, and the caller's own total and place always live. Totals are written near the column's ceiling, so these
 * people lead the shared board and the asserted places are places on the whole board.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { Redis } from 'ioredis';
import { leagueSeasonOf } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { XpService } from '../xp/service.js';
import { makeLearner, removeLearners, type LearnerOptions, type TestLearner } from '../test/progress.js';
import { befriend } from '../test/social.js';
import { BOARD_DEPTH, builtKeyFor, GLOBAL_BOARD_REBUILD_SECONDS, LeaderboardService, type Board } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

/** Every total here is above this, and nobody else’s is; the highest stays under the integer column’s ceiling. */
const BASE = 2_100_000_000;
const SEASON = leagueSeasonOf(new Date());
/** A country no other suite uses, so its board is this suite’s alone. */
const COUNTRY = 'NR';
const PHOTO_URL = (key: string) => `https://media.test/${key}`;

describe.skipIf(!DATABASE_URL)('the season’s XP board (integration)', () => {
  let pool: pg.Pool;
  let redis: Redis | undefined;
  let app: FastifyInstance;
  const suffix = Date.now().toString(36);
  let n = 0;
  const people: Record<string, TestLearner> = {};
  const learner = (opts: LearnerOptions = {}) => makeLearner(pool, `lbs${suffix}${++n}`, { country: COUNTRY, ...opts });
  const boards = () => new LeaderboardService(pool, redis, { publicUrl: PHOTO_URL });
  /** A season's total set outright, past what any ledger here holds. */
  const total = (who: TestLearner, xp: number, season = SEASON) =>
    pool.query(`UPDATE users SET season_xp = $2, xp_season = $3 WHERE id = $1`, [who.id, xp, season]);
  const ours = (board: Board) => board.top.filter((e) => Object.values(people).some((p) => p.id === e.userId));
  const listed = (board: Board, who: TestLearner) => board.top.some((e) => e.userId === who.id);

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    if (REDIS_URL) redis = new Redis(REDIS_URL);
    app = buildApp(loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();

    // the listed ones: one ahead, two tied, one behind, and the reader
    people.top = await learner({ visibility: 'members' });
    people.tieA = await learner();
    people.tieB = await learner();
    people.next = await learner();
    people.me = await learner();
    // ahead of all of them, and on no public board
    people.flagged = await learner();
    people.minor = await learner({ age: 15 });
    people.hidden = await learner({ visibility: 'nobody' });
    people.friendsOnly = await learner({ visibility: 'friends' });
    people.optedOut = await learner({ leaguesEnabled: false });
    people.guest = await learner();
    people.empty = await learner();
    // on the team, and ranked like anyone, just behind the reader
    people.staff = await learner();
    // first last season, with nothing yet in this one
    people.last = await learner();
    people.banned = await learner();

    await total(people.top!, BASE + 300);
    await total(people.tieA!, BASE + 200);
    await total(people.tieB!, BASE + 200);
    await total(people.next!, BASE + 100);
    await total(people.me!, BASE + 50);
    await total(people.flagged!, BASE + 990);
    await total(people.minor!, BASE + 900);
    await total(people.hidden!, BASE + 800);
    await total(people.friendsOnly!, BASE + 700);
    await total(people.optedOut!, BASE + 600);
    await total(people.guest!, BASE + 500);
    await total(people.staff!, BASE + 20);
    await total(people.empty!, 0);
    await total(people.last!, BASE + 950, '2020-Q1');
    await total(people.banned!, BASE + 930);

    await pool.query(`UPDATE users SET profile_photo_key = 'avatars/top.jpg' WHERE id = $1`, [people.top!.id]);
    await pool.query(`UPDATE users SET guest = true WHERE id = $1`, [people.guest!.id]);
    await pool.query(`UPDATE users SET roles = '{moderator}' WHERE id = $1`, [people.staff!.id]);
    await pool.query(
      `INSERT INTO cheat_reviews (user_id, room_id, flags, evidence, confidence, shadow_flagged)
       VALUES ($1, 'test', '[]'::jsonb, '{}'::jsonb, 1.0, true)`,
      [people.flagged!.id],
    );
    await pool.query(`UPDATE users SET banned_at = now(), banned_until = NULL WHERE id = $1`, [people.banned!.id]);
    for (const p of ['tieA', 'minor', 'hidden', 'friendsOnly', 'optedOut', 'staff', 'flagged', 'last']) {
      await befriend(pool, people.me!.id, people[p]!.id);
    }

    // a run a minute ago may have left its country board behind; this one starts from the people above
    await redis?.del(`lb:season_xp:${SEASON}:country:${COUNTRY}`);
    await boards().rebuild('season_xp');
  });

  afterAll(async () => {
    await removeLearners(pool, `lbs${suffix}%`);
    redis?.disconnect();
    await pool.end();
    await app.close();
  });

  it('ranks what people earned this season, highest first, with a tie sharing one place', async () => {
    const board = await boards().board('season_xp', people.me!.id);
    expect(board.type).toBe('season_xp');
    expect(board.depth).toBe(BOARD_DEPTH);
    const top = ours(board);
    expect(top.map((e) => e.userId).slice(0, 1)).toEqual([people.top!.id]);
    expect(top.map((e) => [e.username, e.rank, e.score])).toEqual([
      [people.top!.username, 1, BASE + 300],
      [top[1]!.username, 2, BASE + 200],
      [top[2]!.username, 2, BASE + 200],
      [people.next!.username, 4, BASE + 100],
      [people.me!.username, 5, BASE + 50],
      [people.staff!.username, 6, BASE + 20],
    ]);
    expect(new Set([top[1]!.userId, top[2]!.userId])).toEqual(new Set([people.tieA!.id, people.tieB!.id]));
    // the reader’s own place agrees with the number beside their name
    expect(board.me).toEqual({ rank: 5, score: BASE + 50 });
  });

  it('names people as they chose, to a reader without an account only where their profile is open to everyone', async () => {
    await pool.query(`UPDATE users SET display_name = 'Zelal', profile_visibility = CASE WHEN id = $1 THEN 'everyone' ELSE 'members' END WHERE id = ANY($2)`, [
      people.top!.id,
      [people.top!.id, people.next!.id],
    ]);
    const names = async (reader: string | null) => new Map(ours(await boards().board('season_xp', reader, { limit: 100 })).map((e) => [e.userId, e.displayName]));
    const signedIn = await names(people.me!.id);
    expect([signedIn.get(people.top!.id), signedIn.get(people.next!.id), signedIn.get(people.me!.id)]).toEqual(['Zelal', 'Zelal', null]);
    const out = await names(null);
    expect([out.get(people.top!.id), out.get(people.next!.id)]).toEqual(['Zelal', null]);
    await pool.query(`UPDATE users SET display_name = NULL, profile_visibility = 'members' WHERE id = ANY($1)`, [[people.top!.id, people.next!.id]]);
  });

  it('pages the board, and a page that opens in the middle of a tie gives it the tie’s place', async () => {
    const first = await boards().board('season_xp', people.me!.id, { limit: 2, offset: 0 });
    const second = await boards().board('season_xp', people.me!.id, { limit: 2, offset: 2 });
    expect(first.top.map((e) => e.rank)).toEqual([1, 2]);
    expect(second.top.map((e) => e.rank)).toEqual([2, 4]);
    expect(second.top[1]!.userId).toBe(people.next!.id);
    // the two pages together are the board once, nobody twice
    const both = [...first.top, ...second.top].map((e) => e.userId);
    expect(new Set(both).size).toBe(4);
    expect(both).toContain(people.tieA!.id);
    expect(both).toContain(people.tieB!.id);
    expect(first.total).toBe(second.total);
    expect(first.total).toBeGreaterThanOrEqual(5);
  });

  it('lists nobody the public boards may not name, on the global board or the country one', async () => {
    for (const scope of ['global', 'country'] as const) {
      const board = await boards().board('season_xp', people.me!.id, { scope, limit: 100 });
      expect(listed(board, people.top!)).toBe(true);
      for (const who of ['flagged', 'minor', 'hidden', 'friendsOnly', 'optedOut', 'guest', 'empty', 'last', 'banned']) {
        expect(listed(board, people[who]!), `${who} on the ${scope} board`).toBe(false);
      }
    }
    const country = await boards().board('season_xp', people.me!.id, { scope: 'country', limit: 100 });
    expect(country.country).toBe(COUNTRY);
    expect(ours(country).map((e) => e.rank)).toEqual([1, 2, 2, 4, 5, 6]);
  });

  it('shows friends to each other, but not one who opted out, hid, or was flagged', async () => {
    const board = await boards().board('season_xp', people.me!.id, { scope: 'friends', limit: 100 });
    expect(listed(board, people.me!)).toBe(true);
    expect(listed(board, people.tieA!)).toBe(true);
    expect(listed(board, people.friendsOnly!)).toBe(true);
    expect(listed(board, people.minor!)).toBe(true);
    expect(listed(board, people.staff!)).toBe(true);
    expect(listed(board, people.optedOut!)).toBe(false);
    expect(listed(board, people.hidden!)).toBe(false);
    expect(listed(board, people.flagged!)).toBe(false);
    expect(listed(board, people.last!)).toBe(false);
    expect(listed(board, people.top!)).toBe(false);
    // minor, friends-only, tieA, then the reader, with the team member behind
    expect(board.me).toEqual({ rank: 4, score: BASE + 50 });
  });

  it('still tells whoever is left off their own total and place, and says nothing to someone with none this season', async () => {
    const flagged = await boards().board('season_xp', people.flagged!.id);
    expect(flagged.me).toEqual({ rank: 1, score: BASE + 990 });
    const last = await boards().board('season_xp', people.last!.id);
    expect(last.me).toBeNull();
    const minor = await boards().board('season_xp', people.minor!.id);
    expect(minor.me).toEqual({ rank: 1, score: BASE + 900 });
    const optedOut = await boards().board('season_xp', people.optedOut!.id);
    expect(optedOut.me?.score).toBe(BASE + 600);
    const empty = await boards().board('season_xp', people.empty!.id);
    expect(empty.me).toBeNull();
    const signedOut = await boards().board('season_xp', null);
    expect(signedOut.me).toBeNull();
  });

  it('ranks the team like anyone, on the global, country and friends boards', async () => {
    for (const service of [new LeaderboardService(pool), boards()]) {
      for (const scope of ['global', 'country'] as const) {
        const theirs = await service.board('season_xp', people.me!.id, { scope, limit: 100 });
        expect(ours(theirs).at(-1)).toMatchObject({ userId: people.staff!.id, rank: 6, score: BASE + 20 });
        expect((await service.board('season_xp', people.staff!.id, { scope, limit: 100 })).me).toEqual({ rank: 6, score: BASE + 20 });
      }
      // their only friend here is the reader, who earned more
      const friends = await service.board('season_xp', people.staff!.id, { scope: 'friends', limit: 100 });
      expect(friends.top.map((e) => [e.userId, e.rank])).toEqual([
        [people.me!.id, 1],
        [people.staff!.id, 2],
      ]);
    }
  });

  it('pages a view with the reader added in the middle, every row once and in order', async () => {
    // someone the shared board leaves out, read from their own view
    const reader = people.minor!;
    await total(reader, BASE + 150);
    try {
      for (const service of [new LeaderboardService(pool), boards()]) {
        const whole = await service.board('season_xp', reader.id, { limit: 6 });
        const expected = [people.top!.id, 'tie', 'tie', reader.id, people.next!.id, people.me!.id];
        expect(whole.top.map((e) => (e.userId === people.tieA!.id || e.userId === people.tieB!.id ? 'tie' : e.userId))).toEqual(expected);
        expect(whole.top.map((e) => e.rank)).toEqual([1, 2, 2, 4, 5, 6]);
        expect(whole.me).toEqual({ rank: 4, score: BASE + 150 });
        for (const size of [1, 2, 3, 4]) {
          const pages: Board['top'] = [];
          for (let offset = 0; offset < 6; offset += size) pages.push(...(await service.board('season_xp', reader.id, { limit: size, offset })).top);
          expect(pages.slice(0, 6).map((e) => [e.userId, e.rank])).toEqual(whole.top.map((e) => [e.userId, e.rank]));
        }
      }
    } finally {
      await total(reader, BASE + 900);
    }
  });

  it('reads the caller’s own total live while the board itself is the one built', async () => {
    await total(people.me!, BASE + 110);
    try {
      const board = await boards().board('season_xp', people.me!.id);
      // Ahead of `next` now, whatever the list says.
      expect(board.me).toEqual({ rank: 4, score: BASE + 110 });
      // The sorted set keeps the total it was built with for a few minutes; Postgres has the new one.
      expect(board.top.find((e) => e.userId === people.me!.id)?.score).toBe(REDIS_URL ? BASE + 50 : BASE + 110);
    } finally {
      await total(people.me!, BASE + 50);
    }
  });

  it('counts every award of the season as the league does, and starts afresh when the season has changed', async () => {
    const who = await learner();
    const xp = new XpService(pool);
    const kept = async () => (await pool.query(`SELECT xp, season_xp, xp_season FROM users WHERE id = $1`, [who.id])).rows[0];
    await xp.award({ userId: who.id, source: 'lesson_complete', amount: 250, refId: `lbs-${suffix}-1` });
    await xp.award({ userId: who.id, source: 'lesson_complete', amount: 150, refId: `lbs-${suffix}-2` });
    // A day past 300 counts at half; the same event again counts nothing.
    await xp.award({ userId: who.id, source: 'lesson_complete', amount: 150, refId: `lbs-${suffix}-2` });
    expect(await kept()).toEqual({ xp: 400, season_xp: 350, xp_season: SEASON });
    expect((await boards().board('season_xp', who.id)).me?.score).toBe(350);
    // A total left from another season is not added to.
    await total(who, 9_000, '2020-Q1');
    expect((await boards().board('season_xp', who.id)).me).toBeNull();
    await xp.award({ userId: who.id, source: 'lesson_complete', amount: 20, refId: `lbs-${suffix}-3` });
    expect(await kept()).toEqual({ xp: 420, season_xp: 360, xp_season: SEASON });
  });

  it('gives each row a face, and a photo to a signed-out reader only from a profile shown to everyone', async () => {
    const signedIn = await boards().board('season_xp', people.me!.id);
    const top = signedIn.top.find((e) => e.userId === people.top!.id)!;
    expect(top.avatarUrl).toBe(PHOTO_URL('avatars/top.jpg'));
    expect(signedIn.top.every((e) => typeof e.avatarUrl === 'string' && e.avatarUrl.length > 0)).toBe(true);
    // a members-only profile: a stranger who is not signed in sees the drawing, not the face
    const signedOut = await boards().board('season_xp', null);
    const topOut = signedOut.top.find((e) => e.userId === people.top!.id)!;
    expect(topOut.avatarUrl).not.toBe(PHOTO_URL('avatars/top.jpg'));
    expect(topOut.avatarUrl).toBeTruthy();
  });

  it('stops at its depth, and tells someone below the cut their total with no place beside it', async () => {
    const shallow = (r?: Redis) => new LeaderboardService(pool, r, { depth: 2 });
    const check = async (service: LeaderboardService) => {
      const board = await service.board('season_xp', people.next!.id, { limit: 100 });
      expect(board.depth).toBe(2);
      expect(board.total).toBe(2);
      expect(board.top.map((e) => e.rank)).toEqual([1, 2]);
      expect(board.top[0]!.userId).toBe(people.top!.id);
      // `next` is below the cut: a total, and no made-up third place
      expect(board.me).toEqual({ rank: null, score: BASE + 100 });
      // the tie at the cut is a place on the board, whichever of the two the cut kept
      const cutTie = board.top[1]!.userId === people.tieA!.id ? people.tieB! : people.tieA!;
      expect((await service.board('season_xp', cutTie.id)).me).toEqual({ rank: 2, score: BASE + 200 });
    };
    // straight from Postgres
    await check(shallow());
    // And from the sorted set, restored afterwards.
    if (redis) {
      try {
        await shallow(redis).rebuild('season_xp');
        await check(shallow(redis));
      } finally {
        await boards().rebuild('season_xp');
      }
      // A board that was not cut gives everyone their place again.
      expect((await boards().board('season_xp', people.next!.id)).me).toEqual({ rank: 4, score: BASE + 100 });
    }
  });

  it.skipIf(!REDIS_URL)('builds the global board when it is read, at most once in a few minutes, with the season in its key', async () => {
    let builds = 0;
    const counting = {
      query: (...args: Parameters<pg.Pool['query']>) => {
        if (/u\.season_xp AS score FROM users u/.test(String(args[0]))) builds++;
        return (pool.query as (...a: unknown[]) => unknown)(...args);
      },
    } as unknown as pg.Pool;
    const lazy = new LeaderboardService(counting, redis);
    const built = builtKeyFor('season_xp', new Date());
    expect(built).toBe(`lb:total:season_xp:${SEASON}:built`);

    await redis!.del(built);
    const first = await lazy.board('season_xp', people.me!.id);
    expect(builds).toBe(1);
    expect(first.top[0]!.userId).toBe(people.top!.id);
    const ttl = await redis!.ttl(built);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(GLOBAL_BOARD_REBUILD_SECONDS);
    // the board itself outlives the marker, and expires on its own when nobody reads it
    expect(await redis!.ttl(`lb:total:season_xp:${SEASON}`)).toBeGreaterThan(GLOBAL_BOARD_REBUILD_SECONDS);

    await lazy.board('season_xp', people.tieA!.id);
    await lazy.board('season_xp', null);
    expect(builds).toBe(1);

    await redis!.del(built);
    await lazy.board('season_xp', people.me!.id);
    expect(builds).toBe(2);
  });

  it('reads the top of a season in order off its index, with no sort', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // A test database is small enough that a full sort would win, so this only asks whether the index can serve the
      // read in order.
      await client.query('SET LOCAL enable_seqscan = off');
      await client.query('SET LOCAL enable_bitmapscan = off');
      await client.query('SET LOCAL enable_sort = off');
      const plan = await client.query<{ 'QUERY PLAN': string }>(
        `EXPLAIN SELECT u.id, u.season_xp FROM users u
          WHERE u.xp_season = '${SEASON}' AND u.season_xp > 0 ORDER BY u.season_xp DESC, u.id DESC LIMIT 1000`,
      );
      const text = plan.rows.map((r) => r['QUERY PLAN']).join('\n');
      expect(text).toContain('users_season_xp_board_idx');
      expect(text).not.toMatch(/\bSort\b/);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('serves the board over HTTP to anyone, and has no board for what anyone holds', async () => {
    const res = await app.inject({ method: 'GET', url: '/leaderboards/season_xp?limit=5', remoteAddress: '10.64.1.1' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ type: 'season_xp', scope: 'global', me: null, depth: BOARD_DEPTH });
    expect(res.json().top.length).toBeLessThanOrEqual(5);
    for (const retired of ['zer', 'gewher']) {
      const gone = await app.inject({ method: 'GET', url: `/leaderboards/${retired}`, remoteAddress: '10.64.1.1' });
      expect(gone.statusCode).toBe(400);
      expect(gone.json().code).toBe('BAD_BOARD');
    }
  });
});
