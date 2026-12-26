/** Following and friendship against real Postgres. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { befriend } from '../test/social.js';
import { FOLLOW_LISTS, type FollowList } from '@kurda/shared';
import { followersSeen, followPage, newFollowers } from './follow-lists.js';
import { FriendService } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('following and friends (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let friends: FriendService;
  const suffix = Date.now().toString(36);
  const id: Record<string, string> = {};

  const signUp = (tag: string, ip: string) =>
    app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `fr_${tag}_${suffix}@it.kurda.app`,
        username: `fr_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
  const register = async (tag: string, ip: string): Promise<string> => (await signUp(tag, ip)).json().user.id as string;
  const has = (list: Array<{ userId: string }>, userId: string): boolean => list.some((x) => x.userId === userId);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    friends = new FriendService(pool);
    id.a = await register('a', '10.81.1.1');
    id.b = await register('b', '10.81.2.1');
    id.c = await register('c', '10.81.3.1');
    id.d = await register('d', '10.81.4.1');
    id.e = await register('e', '10.81.5.1');
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  const lists = async (user: string, viewer: string = user) =>
    Object.fromEntries(
      await Promise.all(
        FOLLOW_LISTS.map(async (list) => [list, (await followPage(pool, { list, owner: user, viewer })).people.map((p) => p.userId)] as const),
      ),
    ) as Record<FollowList, string[]>;

  it('following is one person’s to begin, and makes friends once it goes both ways', async () => {
    expect(await friends.follow(id.a!, id.b!)).toEqual({ status: 'following', told: true });
    expect([await friends.statusBetween(id.a!, id.b!), await friends.statusBetween(id.b!, id.a!)]).toEqual(['following', 'follower']);
    expect(await lists(id.a!)).toEqual({ followers: [], following: [id.b], friends: [] });
    expect(await lists(id.b!)).toEqual({ followers: [id.a], following: [], friends: [] });
    expect((await friends.list(id.a!)).friends).toEqual([]);

    expect(await friends.follow(id.b!, id.a!)).toEqual({ status: 'friends', told: true });
    expect(await friends.statusBetween(id.a!, id.b!)).toBe('friends');
    expect(await lists(id.a!)).toEqual({ followers: [id.b], following: [id.b], friends: [id.b] });
    expect(has((await friends.list(id.a!)).friends, id.b!)).toBe(true);
    expect(has((await friends.list(id.b!)).friends, id.a!)).toBe(true);
    // said again, it is no news
    expect(await friends.follow(id.a!, id.b!)).toEqual({ status: 'friends', told: false });
  });

  it('stopping leaves the other following, from when they began', async () => {
    const began = async (user: string) =>
      (await pool.query<{ at: Date }>(`SELECT created_at AS at FROM friendships WHERE status = 'pending' AND requested_by = $1`, [user])).rows[0]?.at.toISOString();
    for (const [stops, stays, since] of [
      [id.c!, id.d!, '2026-01-02T00:00:00.000Z'],
      [id.d!, id.c!, '2026-01-01T00:00:00.000Z'],
    ] as const) {
      await friends.follow(id.c!, id.d!);
      await friends.follow(id.d!, id.c!);
      await pool.query(`UPDATE friendships SET created_at = '2026-01-01T00:00Z', responded_at = '2026-01-02T00:00Z' WHERE status = 'accepted' AND requested_by = $1`, [id.c]);
      await friends.unfollow(stops, stays);
      expect([await friends.statusBetween(stops, stays), await friends.statusBetween(stays, stops)]).toEqual(['follower', 'following']);
      expect(await began(stays)).toBe(since);
      // and once both have stopped nothing is left, nor is stopping again an error
      await friends.unfollow(stays, stops);
      await friends.unfollow(stays, stops);
      expect(await friends.statusBetween(stops, stays)).toBe('none');
    }
  });

  it('stopping does not end what the other one began', async () => {
    await friends.follow(id.d!, id.e!);
    await friends.unfollow(id.e!, id.d!);
    expect(await friends.statusBetween(id.d!, id.e!)).toBe('following');
  });

  it('a removed follower follows no more, and is followed on if they were', async () => {
    await friends.removeFollower(id.e!, id.d!);
    expect(await friends.statusBetween(id.d!, id.e!)).toBe('none');
    await friends.follow(id.d!, id.e!);
    await friends.follow(id.e!, id.d!);
    await friends.removeFollower(id.e!, id.d!);
    expect([await friends.statusBetween(id.e!, id.d!), await friends.statusBetween(id.d!, id.e!)]).toEqual(['following', 'follower']);
    await friends.unfollow(id.e!, id.d!);
  });

  it('new followers are news until they are looked at; whom one followed back is none', async () => {
    const [me, first, back, mine] = await Promise.all(['nw_me', 'nw_1', 'nw_2', 'nw_3'].map((tag, i) => register(tag, `10.81.6.${i + 1}`)));
    await friends.follow(first!, me!);
    await friends.follow(back!, me!);
    expect(await newFollowers(pool, me!)).toMatchObject({ total: 2, people: [{ userId: back, status: 'follower' }, { userId: first }] });
    await friends.follow(me!, back!);
    expect((await newFollowers(pool, me!)).people.map((p) => p.userId)).toEqual([first]);
    await followersSeen(pool, me!);
    expect(await newFollowers(pool, me!)).toEqual({ people: [], total: 0 });
    // somebody they followed first is news once they follow back
    await friends.follow(me!, mine!);
    expect((await newFollowers(pool, me!)).total).toBe(0);
    await friends.follow(mine!, me!);
    expect(await newFollowers(pool, me!)).toMatchObject({ total: 1, people: [{ userId: mine, status: 'friends' }] });
  });

  it('reads a long list a page at a time, latest first, and finds a name in it', async () => {
    const star = await register('star', '10.81.7.1');
    const fans: string[] = [];
    for (let i = 0; i < 5; i++) {
      const fan = await register(`fan${i}`, `10.81.7.${i + 2}`);
      await friends.follow(fan, star);
      fans.unshift(fan);
    }
    // two at the same moment are still told apart
    await pool.query(`UPDATE friendships SET created_at = (SELECT max(created_at) FROM friendships WHERE requested_by = $1) WHERE requested_by = $2`, [fans[2], fans[3]]);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await followPage(pool, { list: 'followers', owner: star, viewer: id.a!, cursor, limit: 2 });
      expect(page.total).toBe(5);
      expect(page.people.every((p) => p.status === 'none')).toBe(true);
      seen.push(...page.people.map((p) => p.userId));
      cursor = page.next;
    } while (cursor);
    expect(seen).toHaveLength(5);
    expect(new Set(seen)).toEqual(new Set(fans));
    expect(seen[0]).toBe(fans[0]);
    expect(seen[4]).toBe(fans[4]);

    await pool.query(`UPDATE users SET display_name = 'Rojda Şêrîn' WHERE id = $1`, [fans[1]]);
    const found = async (query: string) => (await followPage(pool, { list: 'followers', owner: star, viewer: star, query })).people.map((p) => p.userId);
    expect(await found('şêr')).toEqual([fans[1]]);
    expect(await found('@fr_fan3')).toEqual([fans[1]]);
    expect(await found('%')).toEqual([]);
    // an account that is closed is in no list and no number
    await pool.query(`UPDATE users SET deleted_at = now() WHERE id = $1`, [fans[0]]);
    expect((await followPage(pool, { list: 'followers', owner: star, viewer: null })).total).toBe(4);
  });

  it('blocking ends following both ways, silently, and hides each from the other', async () => {
    await friends.follow(id.e!, id.a!);
    await friends.block(id.a!, id.e!);
    expect((await lists(id.a!)).followers).not.toContain(id.e);
    expect((await lists(id.e!)).following).toEqual([]);
    expect(await friends.areBlocked(id.a!, id.e!)).toBe(true);
    // E follows again: answered as anybody is, and nothing is stored
    expect(await friends.follow(id.e!, id.a!)).toEqual({ status: 'following', told: false });
    expect((await lists(id.a!)).followers).not.toContain(id.e);

    // A and B are friends from the first test
    await friends.block(id.a!, id.b!);
    expect(has((await friends.list(id.a!)).friends, id.b!)).toBe(false);
    expect(has((await friends.list(id.b!)).friends, id.a!)).toBe(false);
    expect(await friends.areBlocked(id.b!, id.a!)).toBe(true);
    await expect(friends.follow(id.a!, id.b!)).rejects.toThrow(/unblock/i);
    await friends.unblock(id.a!, id.b!);
    expect(await friends.areBlocked(id.a!, id.b!)).toBe(false);
  });

  it('names nobody in a list to somebody they are blocked with', async () => {
    const [star, fan, reader] = await Promise.all(['hid_s', 'hid_f', 'hid_r'].map((tag, i) => register(tag, `10.81.8.${i + 1}`)));
    await friends.follow(fan!, star!);
    await friends.block(fan!, reader!);
    expect((await lists(star!, reader!)).followers).toEqual([]);
    expect((await lists(star!)).followers).toEqual([fan]);
  });

  it('tells block listeners after the block has committed, and a failing one does not undo it', async () => {
    const seen: Array<[string, string, boolean]> = [];
    friends.onBlocked(async (blocker, blocked) => {
      // committed already: another connection sees it
      seen.push([blocker, blocked, await friends.areBlocked(blocker, blocked)]);
    });
    friends.onBlocked(() => {
      throw new Error('a listener that fails');
    });
    await friends.block(id.c!, id.d!);
    expect(seen).toEqual([[id.c!, id.d!, true]]);
    expect(await friends.areBlocked(id.c!, id.d!)).toBe(true);
    await friends.unblock(id.c!, id.d!);
  });

  it('tells unfriend listeners once a friendship has ended, never when there was none, and a failing one keeps it ended', async () => {
    const seen: Array<[string, string]> = [];
    friends.onUnfriended((user, other) => {
      seen.push([user, other]);
    });
    friends.onUnfriended(() => {
      throw new Error('a listener that fails');
    });
    await befriend(pool, id.d!, id.e!);
    await friends.unfollow(id.d!, id.e!);
    await friends.unfollow(id.d!, id.e!);
    await friends.unfollow(id.e!, id.d!);
    expect(seen).toEqual([[id.d!, id.e!]]);
    expect(has((await friends.list(id.d!)).friends, id.e!)).toBe(false);
  });

  /** The blocklist, with its own users, since the tests above change the a–e graph and this list must be exhaustive. */
  describe('the list of who you have blocked', () => {
    let me = '';
    let token = '';
    let one = '';
    let two = '';

    beforeAll(async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: `fr_bl_me_${suffix}@it.kurda.app`,
          username: `fr_bl_me_${suffix}`.slice(0, 30),
          password: 'a-strong-password1',
          acceptTerms: true,
          birthYear: 1990,
          birthMonth: 6,
        },
        remoteAddress: '10.81.30.1',
      });
      me = res.json().user.id as string;
      token = res.json().tokens.accessToken as string;

      one = await register('bl_1', '10.81.30.2');
      two = await register('bl_2', '10.81.30.3');
      await friends.block(me, one);
      await friends.block(me, two);
    });

    it('lists everyone you blocked, most recent first', async () => {
      const page = await friends.blocked(me);
      expect(page.total).toBe(2);
      expect(page.blocked.map((b) => b.userId)).toEqual([two, one]);
      expect(page.blocked[0]!.username).toContain('bl_2');
      expect(Date.parse(page.blocked[0]!.blockedAt)).toBeGreaterThan(0);
    });

    /** A block is silent (a follow answered like any other, a 404 profile), which the list must not undo by revealing who blocked you. */
    it('never tells you who has blocked you', async () => {
      expect((await friends.blocked(one)).blocked).toEqual([]);
      expect((await friends.blocked(one)).total).toBe(0);
      expect((await friends.blocked(two)).total).toBe(0);
    });

    it('drops someone the moment you unblock them', async () => {
      await friends.unblock(me, one);
      const page = await friends.blocked(me);
      expect(page.total).toBe(1);
      expect(page.blocked.map((b) => b.userId)).toEqual([two]);

      await friends.block(me, one); // put it back for the tests below
    });

    it('pages without losing the count of the whole list', async () => {
      const first = await friends.blocked(me, undefined, 1, 0);
      const second = await friends.blocked(me, undefined, 1, 1);

      expect(first.blocked).toHaveLength(1);
      expect(second.blocked).toHaveLength(1);
      expect(first.blocked[0]!.userId).not.toBe(second.blocked[0]!.userId);
      // both pages still say how long the list actually is
      expect(first.total).toBe(2);
      expect(second.total).toBe(2);
      // and past the end there is no row to carry the count, so it is counted
      expect(await friends.blocked(me, undefined, 1, 50)).toEqual({ blocked: [], total: 2 });
    });

    it('leaves out an account that has since been deleted', async () => {
      const gone = await register('bl_gone', '10.81.30.4');
      await friends.block(me, gone);
      expect((await friends.blocked(me)).total).toBe(3);

      await pool.query(`UPDATE users SET deleted_at = now() WHERE id = $1`, [gone]);
      const page = await friends.blocked(me);
      expect(page.total).toBe(2);
      expect(page.blocked.some((b) => b.userId === gone)).toBe(false);
      // the block itself survives, so it still holds if that account comes back
      expect(await friends.areBlocked(me, gone)).toBe(true);
    });

    it('serves the list over HTTP to the signed-in user and nobody else', async () => {
      const anon = await app.inject({ method: 'GET', url: '/friends/blocks' });
      expect(anon.statusCode).toBe(401);

      const mine = await app.inject({
        method: 'GET',
        url: '/friends/blocks',
        headers: { authorization: `Bearer ${token}` },
        remoteAddress: '10.81.30.1',
      });
      expect(mine.statusCode).toBe(200);
      // whoever the token belongs to, never a user id in the request
      expect(mine.json().blocked.map((b: { userId: string }) => b.userId)).toContain(two);
      expect(mine.json().total).toBe(2);
    });

    it('will not take a limit big enough to dump the whole table', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/friends/blocks?limit=100000',
        headers: { authorization: `Bearer ${token}` },
        remoteAddress: '10.81.30.1',
      });
      expect(res.statusCode).toBe(400);
    });
  });

  it('tells somebody’s apps when they are followed, and never of an unfollow, a removal or a block', async () => {
    // Over HTTP, so with confirmed accounts (plugins/activation.ts).
    const account = async (tag: string, ip: string): Promise<{ id: string; token: string }> => {
      const res = await signUp(tag, ip);
      await activate(app, pool, res);
      return { id: res.json().user.id as string, token: res.json().tokens.accessToken as string };
    };
    const asker = await account('ping_a', '10.81.40.1');
    const asked = await account('ping_b', '10.81.40.2');
    const told = vi.spyOn(app.realtime, 'notifyUser');
    const pings = (): unknown[] => told.mock.calls.filter(([, event]) => event.type === 'friends_changed');
    const ping = (userId: string): unknown => [userId, { type: 'friends_changed' }];
    const as = (who: { token: string }, method: 'POST' | 'DELETE', url: string, payload?: Record<string, string>) =>
      app.inject({ method, url, payload, headers: { authorization: `Bearer ${who.token}` }, remoteAddress: '10.81.40.9' });

    const to = (who: { id: string }) => `/users/${who.id}/follow`;
    expect((await as(asker, 'POST', to(asked))).json()).toEqual({ status: 'following' });
    expect(pings()).toEqual([ping(asked.id)]);
    expect((await as(asked, 'POST', to(asker))).json()).toEqual({ status: 'friends' });
    expect(pings()).toEqual([ping(asked.id), ping(asker.id)]);

    told.mockClear();
    expect((await as(asked, 'DELETE', `/me/followers/${asker.id}`)).json()).toEqual({ status: 'following' });
    expect((await as(asked, 'DELETE', to(asker))).json()).toEqual({ status: 'none' });
    await as(asked, 'POST', `/friends/${asker.id}/block`);
    // the follow a block swallows is answered as any is
    expect((await as(asker, 'POST', to(asked))).json()).toEqual({ status: 'following' });
    expect(pings()).toEqual([]);
    told.mockRestore();
  });

  it('rejects following or blocking yourself', async () => {
    await expect(friends.follow(id.a!, id.a!)).rejects.toThrow(/yourself/i);
    await expect(friends.block(id.a!, id.a!)).rejects.toThrow(/yourself/i);
  });

  it('suggests friends-of-friends ranked by mutual count', async () => {
    // fresh graph (independent of the mutated a–e users): X–Y and Y–Z are friends
    const x = await register('sx', '10.81.10.1');
    const y = await register('sy', '10.81.10.2');
    const z = await register('sz', '10.81.10.3');
    await friends.follow(x, y);
    await friends.follow(y, x);
    await friends.follow(y, z);
    await friends.follow(z, y);

    const forX = await friends.suggestions(x);
    const zSug = forX.find((s) => s.userId === z);
    expect(zSug).toBeTruthy();
    expect(zSug!.mutualCount).toBe(1); // Y is the mutual friend
    expect(has(forX, y)).toBe(false); // already a friend
    expect(has(forX, x)).toBe(false); // never yourself
  });

  /** The list is paged so a profile can ask for eight avatars, but the count must still tell the whole length. */
  it('pages the list without lying about how long it is', async () => {
    const hub = await register('hub', '10.81.30.1');
    const others: string[] = [];
    for (let i = 0; i < 4; i++) {
      const other = await register(`pal${i}`, `10.81.31.${i + 1}`);
      await friends.follow(hub, other);
      await friends.follow(other, hub);
      others.push(other);
    }

    const all = await friends.list(hub);
    expect(all.friends).toHaveLength(4);
    expect(all.total).toBe(4);

    const firstTwo = await friends.list(hub, undefined, 2);
    expect(firstTwo.friends).toHaveLength(2);
    expect(firstTwo.total).toBe(4);

    // the pages join back up, in the same order, with nobody twice
    const nextTwo = await friends.list(hub, undefined, 2, 2);
    expect(nextTwo.friends).toHaveLength(2);
    expect([...firstTwo.friends, ...nextTwo.friends].map((f) => f.userId)).toEqual(
      all.friends.map((f) => f.userId),
    );

    // Past the end no row carries count(*) OVER (), and 0 would read as "no friends" rather than "no more".
    const past = await friends.list(hub, undefined, 2, 10);
    expect(past.friends).toEqual([]);
    expect(past.total).toBe(4);

    // and nobody can ask for more than the cap allows
    const greedy = await friends.list(hub, undefined, 10_000);
    expect(greedy.friends).toHaveLength(4);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1)`, [[hub, ...others]]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
  });

  it('reflects online presence from last_seen_at', async () => {
    const p = await register('pon', '10.81.20.1');
    const q = await register('pof', '10.81.20.2');
    await friends.follow(p, q);
    await friends.follow(q, p);
    // Q just heartbeated; P never did
    await pool.query(`UPDATE users SET last_seen_at = now() WHERE id = $1`, [q]);

    const forP = await friends.list(p);
    expect(forP.friends.find((x) => x.userId === q)?.online).toBe(true);
    const forQ = await friends.list(q);
    expect(forQ.friends.find((x) => x.userId === p)?.online).toBe(false);
  });
});
