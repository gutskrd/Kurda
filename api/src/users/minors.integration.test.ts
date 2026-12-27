/**
 * Age at sign-up and the protections for minors, against real Postgres. Minor status is never stored but read from the
 * birth month on each ask (users/age.ts), so accounts of a given age are made through the real sign-up and question,
 * and each rule is checked from outside: what an adult stranger can and cannot do to reach a minor.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { isMinor } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { seatInGroup } from '../test/groups.js';
import { isKnownAdultRow, minorSql, notKnownAdultSql } from './age.js';
import { LeagueService } from '../leagues/service.js';
import { weekStart } from '../leagues/league-logic.js';

const DATABASE_URL = process.env.DATABASE_URL;

const bornAs = (b: { birthYear: number; birthMonth: number }) => ({ year: b.birthYear, month: b.birthMonth });

describe.skipIf(!DATABASE_URL)('age and minors (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let ipCounter = 0;
  /** a fresh address per request that is rate limited per IP */
  const ip = (): string => {
    ipCounter += 1;
    return `10.140.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  };

  interface Account {
    id: string;
    token: string;
    username: string;
  }

  const register = (tag: string, birth?: Record<string, unknown>) =>
    app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `mn_${tag}_${suffix}@it.kurda.app`,
        username: `mn_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...birth,
      },
      remoteAddress: ip(),
    });

  /**
   * A confirmed account of the given age; null means no birth month on record, as for an account from before the
   * question or an unanswered provider sign-up. Sign-up now requires one, so that state is made by leaving the columns
   * empty.
   */
  const signUp = async (tag: string, years: number | null): Promise<Account> => {
    const res = await register(tag, bornYearsAgo(years ?? 30));
    if (res.statusCode !== 201) throw new Error(`register ${tag}: ${res.statusCode} ${res.body}`);
    await activate(app, pool, res);
    const body = res.json();
    if (years === null) {
      await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [body.user.id]);
    }
    return { id: body.user.id, token: body.tokens.accessToken, username: body.user.username };
  };

  const call = (
    who: Account | null,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>,
  ) =>
    app.inject({
      method,
      url,
      payload,
      headers: who ? { authorization: `Bearer ${who.token}` } : {},
      remoteAddress: ip(),
    });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM groups WHERE name LIKE '%${suffix}'`);
      // Closed accounts are anonymised, so their address no longer carries the suffix.
      await client.query(
        `DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app' OR id = ANY($1::uuid[])`,
        [closed],
      );
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });
  const closed: string[] = [];

  describe('the age rule in SQL', () => {
    it('agrees with @kurda/shared for every birth month around the lines', async () => {
      const now = new Date();
      const cases: Array<{ year: number; month: number }> = [];
      for (let y = now.getUTCFullYear() - 19; y <= now.getUTCFullYear() - 12; y++) {
        for (let m = 1; m <= 12; m++) cases.push({ year: y, month: m });
      }
      const rows = await pool.query<{ year: number; month: number; minor: boolean }>(
        `SELECT u.birth_year AS year, u.birth_month AS month, ${minorSql('u')} AS minor
           FROM unnest($1::int[], $2::int[]) AS u(birth_year, birth_month)`,
        [cases.map((c) => c.year), cases.map((c) => c.month)],
      );
      for (const r of rows.rows) {
        expect(r.minor, `${r.year}-${r.month}`).toBe(isMinor({ year: r.year, month: r.month }, now));
      }
    });

    it('takes nobody for an adult before they have said so', async () => {
      const now = new Date();
      const cases: Array<{ year: number | null; month: number | null }> = [
        { year: null, month: null },
        bornAs(bornYearsAgo(15)),
        bornAs(bornYearsAgo(30)),
      ];
      const rows = await pool.query<{ shielded: boolean }>(
        `SELECT ${notKnownAdultSql('u')} AS shielded
           FROM unnest($1::int[], $2::int[]) WITH ORDINALITY AS u(birth_year, birth_month, n) ORDER BY n`,
        [cases.map((c) => c.year), cases.map((c) => c.month)],
      );
      expect(rows.rows.map((r) => r.shielded)).toEqual(
        cases.map((c) => !isKnownAdultRow({ birth_year: c.year, birth_month: c.month }, now)),
      );
      expect(rows.rows.map((r) => r.shielded)).toEqual([true, true, false]);
    });
  });

  describe('signing up', () => {
    it('makes no account for someone under 13, and says why', async () => {
      const res = await register('child', bornYearsAgo(12));
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('UNDER_MINIMUM_AGE');
      const row = await pool.query(`SELECT 1 FROM users WHERE email = $1`, [`mn_child_${suffix}@it.kurda.app`]);
      expect(row.rowCount).toBe(0);
    });

    it('refuses a birth month that cannot be real', async () => {
      const next = new Date();
      next.setUTCMonth(next.getUTCMonth() + 1);
      const future = await register('future', { birthYear: next.getUTCFullYear(), birthMonth: next.getUTCMonth() + 1 });
      expect(future.statusCode).toBe(400);
      expect(future.json().code).toBe('INVALID_BIRTH_MONTH');

      const half = await register('half', { birthYear: 1990 });
      expect(half.statusCode).toBe(400);
      expect(half.json().code).toBe('VALIDATION_ERROR');
    });

    it('an adult account is public to members, in the leagues, with reminders on', async () => {
      const adult = await signUp('adult', 30);
      const me = (await call(adult, 'GET', '/me')).json().user;
      expect(me).toMatchObject({
        birthDateRequired: false,
        minor: false,
        restrictedMode: false,
        leaguesEnabled: true,
        profileVisibility: 'members',
      });
      expect((await call(adult, 'GET', '/me/notification-prefs')).json().streak).toBe(true);
    });

    it('a minor starts private, out of the leagues and without streak reminders', async () => {
      const res = await register('teen', bornYearsAgo(15));
      expect(res.statusCode).toBe(201);
      expect(res.json().user.birthDateRequired).toBe(false);
      await activate(app, pool, res);
      const teen = { id: res.json().user.id, token: res.json().tokens.accessToken, username: '' };

      const me = (await call(teen, 'GET', '/me')).json().user;
      expect(me).toMatchObject({
        minor: true,
        restrictedMode: true,
        leaguesEnabled: false,
        profileVisibility: 'friends',
      });
      expect((await call(teen, 'GET', '/me/notification-prefs')).json().streak).toBe(false);

      // a month and a year, and never a full date or a stored verdict
      const row = await pool.query(`SELECT birth_year, birth_month, birth_date FROM users WHERE id = $1`, [teen.id]);
      const { birthYear, birthMonth } = bornYearsAgo(15);
      expect(row.rows[0]).toEqual({ birth_year: birthYear, birth_month: birthMonth, birth_date: null });
    });

    // Every protection rests on the answer, so an email sign-up without a birth month is refused outright.
    it('makes no account without a birth month', async () => {
      const res = await register('noage');
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('VALIDATION_ERROR');
      const row = await pool.query(`SELECT 1 FROM users WHERE email = $1`, [`mn_noage_${suffix}@it.kurda.app`]);
      expect(row.rowCount).toBe(0);
    });
  });

  describe('an account whose age is not on record yet', () => {
    let waiting: Account;
    let adult: Account;

    beforeAll(async () => {
      waiting = await signUp('waiting', null);
      adult = await signUp('waitadult', 30);
    });

    it('is asked for it, and can still read', async () => {
      const me = await call(waiting, 'GET', '/me');
      expect(me.statusCode).toBe(200);
      expect(me.json().user).toMatchObject({ birthDateRequired: true, leaguesEnabled: false });
    });

    const NOBODY = '00000000-0000-4000-8000-000000000000';

    it('cannot reach anybody until it answers', async () => {
      const writes: Array<[string, string, Record<string, unknown> | undefined]> = [
        ['POST', `/users/${adult.id}/follow`, undefined],
        ['POST', '/groups', { name: `Waiting ${suffix}` }],
        ['POST', `/chat/${adult.id}/messages`, { body: 'Silav' }],
        ['POST', '/library/posts', { type: 'gotin', body: 'Silav' }],
        // editing or publishing puts words in front of readers just as posting does
        ['PATCH', `/library/posts/${NOBODY}`, { body: 'Silav' }],
        ['POST', `/library/posts/${NOBODY}/publish`, undefined],
        ['PATCH', `/images/${NOBODY}`, { caption: 'Silav' }],
        ['PATCH', `/library/comments/${NOBODY}`, { body: 'Silav' }],
        ['PUT', '/me/privacy', { visibility: 'everyone' }],
        ['PUT', '/me/privacy', { visibility: 'members' }],
        ['POST', '/me/consent', { analytics: true }],
      ];
      for (const [method, url, payload] of writes) {
        const res = await call(waiting, method as 'POST' | 'PUT' | 'PATCH', url, payload);
        expect(res.statusCode, `${method} ${url}`).toBe(428);
        expect(res.json().code, `${method} ${url}`).toBe('BIRTH_DATE_REQUIRED');
      }
      // making the profile more private is always allowed
      expect((await call(waiting, 'PUT', '/me/privacy', { visibility: 'friends' })).statusCode).toBe(200);
    });

    it('is not found by strangers, and is never on the public web', async () => {
      const hits = (await call(adult, 'GET', `/users/search?q=${encodeURIComponent(waiting.username)}`)).json()
        .results as Array<{ userId: string }>;
      expect(hits.map((h) => h.userId)).not.toContain(waiting.id);

      await pool.query(`UPDATE users SET profile_visibility = 'everyone' WHERE id = $1`, [waiting.id]);
      expect((await call(null, 'GET', `/users/${waiting.id}`)).json().private).toBe(true);
      // with no age on record it could be under 16, so it is for friends only
      expect((await call(adult, 'GET', `/users/${waiting.id}`)).json().private).toBe(true);
    });

    it('gets an adult’s defaults once it answers as an adult', async () => {
      const res = await call(waiting, 'POST', '/me/birth-date', bornYearsAgo(40));
      expect(res.statusCode).toBe(200);
      expect(res.json().user).toMatchObject({ birthDateRequired: false, minor: false, leaguesEnabled: true });
      const sent = await call(waiting, 'POST', `/users/${adult.id}/follow`);
      expect(sent.json().status).toBe('following');
    });
  });

  describe('the one-time birth month question', () => {
    it('is answered once and cannot be changed after', async () => {
      const user = await signUp('once', null);
      expect((await call(user, 'GET', '/me')).json().user).toMatchObject({ birthYear: null, birthMonth: null });
      const first = await call(user, 'POST', '/me/birth-date', bornYearsAgo(25));
      expect(first.statusCode).toBe(200);
      expect(first.json().user).toMatchObject({ birthDateRequired: false, minor: false, ...bornYearsAgo(25) });

      // not even to an age that would lift or add protections
      const again = await call(user, 'POST', '/me/birth-date', bornYearsAgo(40));
      expect(again.statusCode).toBe(409);
      expect(again.json().code).toBe('BIRTH_DATE_ALREADY_SET');
      const row = await pool.query(`SELECT birth_year FROM users WHERE id = $1`, [user.id]);
      expect(row.rows[0].birth_year).toBe(bornYearsAgo(25).birthYear);

      // and an under-13 answer to an account that already has one closes nothing
      const child = await call(user, 'POST', '/me/birth-date', bornYearsAgo(10));
      expect(child.statusCode).toBe(409);
      expect((await call(user, 'GET', '/me')).statusCode).toBe(200);
    });

    it('turns on a minor’s defaults for an account made before we asked', async () => {
      // Made as an adult's so it can act before anyone knew, then its birth month removed: an account from before the question.
      const user = await signUp('late', 30);
      const asker = await signUp('asker', 30);
      const asked = await signUp('asked', 30);
      // Settings from before anyone knew: public to members, reminders on, in this week's league, followed by a stranger,
      // and following somebody themselves.
      await call(user, 'PUT', '/me/notification-prefs', { friends: false });
      await new LeagueService(pool).ensureMembership(user.id);
      expect((await call(asker, 'POST', `/users/${user.id}/follow`)).json().status).toBe('following');
      expect((await call(user, 'POST', `/users/${asked.id}/follow`)).json().status).toBe('following');
      // Analytics on, and groups: one an adult runs that they are in, one of their own with someone else, and one they are
      // alone in (memberships written directly, not through the friendships being counted).
      expect((await call(user, 'POST', '/me/consent', { analytics: true })).statusCode).toBe(200);
      const group = async (owner: Account, name: string) =>
        (await call(owner, 'POST', '/groups', { name: `${name} ${suffix}` })).json().id as string;
      const theirs = await group(asker, 'Late theirs');
      const owned = await group(user, 'Late owned');
      const alone = await group(user, 'Late alone');
      await seatInGroup(pool, theirs, user.id);
      await seatInGroup(pool, owned, asked.id);
      await call(user, 'GET', `/groups/${theirs}/chat`); // a live-room invite, as the app gets one
      await pool.query(`UPDATE users SET birth_year = NULL, birth_month = NULL WHERE id = $1`, [user.id]);
      const revoked: Array<[string, string]> = [];
      const revoke = vi.spyOn(app.realtime, 'revoke').mockImplementation(async (room, who) => {
        revoked.push([room, who]);
      });

      const res = await call(user, 'POST', '/me/birth-date', bornYearsAgo(14));
      revoke.mockRestore();
      expect(res.statusCode).toBe(200);
      expect(res.json().user).toMatchObject({
        minor: true,
        profileVisibility: 'friends',
        leaguesEnabled: false,
        analyticsConsent: false,
      });

      // Their groups stay: each is one they made or someone who runs it put them in.
      const member = await pool.query<{ group_id: string }>(`SELECT group_id FROM group_members WHERE user_id = $1`, [
        user.id,
      ]);
      expect(member.rows.map((r) => r.group_id).sort()).toEqual([theirs, owned, alone].sort());
      const groups = await pool.query<{ id: string; owner_id: string | null; archived: boolean }>(
        `SELECT id, owner_id, archived_at IS NOT NULL AS archived FROM groups WHERE id = ANY($1::uuid[])`,
        [[theirs, owned, alone]],
      );
      const byId = new Map(groups.rows.map((g) => [g.id, g]));
      expect(byId.get(theirs)).toMatchObject({ owner_id: asker.id, archived: false });
      expect(byId.get(owned)).toMatchObject({ owner_id: user.id, archived: false });
      expect(byId.get(alone)).toMatchObject({ owner_id: user.id, archived: false });
      expect((await call(user, 'GET', `/groups/${owned}`)).json()).toMatchObject({ myRole: 'owner', memberCount: 2 });
      expect((await call(user, 'GET', `/groups/${theirs}/chat`)).statusCode).toBe(200);
      // and nobody is taken out of a live chat
      expect(revoked).toEqual([]);
      expect((await call(user, 'GET', '/me/notification-prefs')).json()).toMatchObject({ streak: false, friends: false });
      // Out of this week's table, the row kept as left so coming back returns them to the same group.
      const league = await pool.query(
        `SELECT 1 FROM league_members WHERE user_id = $1 AND week_key = $2 AND left_at IS NULL`,
        [user.id, weekStart(new Date())],
      );
      expect(league.rowCount).toBe(0);

      // the stranger still follows them, unseen by them from now on; whom they follow themselves can still follow back
      expect((await call(user, 'GET', '/me/followers/new')).json()).toMatchObject({ people: [], total: 0 });
      expect((await call(user, 'GET', `/users/${user.id}/people/followers`)).json().total).toBe(0);
      expect((await call(asker, 'GET', `/users/${user.id}`)).json().friendStatus).toBe('following');
      expect((await call(asked, 'POST', `/users/${user.id}/follow`)).json().status).toBe('friends');
    });

    it('closes the account at once for an answer under 13', async () => {
      const user = await signUp('young', null);
      closed.push(user.id);
      const res = await call(user, 'POST', '/me/birth-date', bornYearsAgo(11));
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'UNDER_MINIMUM_AGE', details: { accountClosed: true } });

      // the session is gone and nothing about the child is kept
      expect((await call(user, 'GET', '/me')).statusCode).toBe(401);
      const row = await pool.query(
        `SELECT deleted_at, email, birth_year, display_name FROM users WHERE id = $1`,
        [user.id],
      );
      expect(row.rows[0].deleted_at).not.toBeNull();
      expect(row.rows[0].email).not.toContain(suffix);
      expect(row.rows[0].birth_year).toBeNull();
    });

    it('refuses a month that cannot be real', async () => {
      const user = await signUp('badmonth', null);
      const res = await call(user, 'POST', '/me/birth-date', { birthYear: 1850, birthMonth: 5 });
      expect(res.statusCode).toBe(400);
      expect((await call(user, 'GET', '/me')).json().user.birthDateRequired).toBe(true);
    });
  });

  describe('minors and strangers', () => {
    let adult: Account;
    let friendOfMinor: Account;
    let other: Account;
    let minor: Account;
    let otherMinor: Account;

    let quiet: Account;
    let eager: Account;

    beforeAll(async () => {
      adult = await signUp('stranger', 35);
      friendOfMinor = await signUp('pal', 22);
      other = await signUp('other', 40);
      minor = await signUp('kid', 16);
      otherMinor = await signUp('kid2', 15);
      // an adult who simply never answers, to compare a minor with
      quiet = await signUp('quiet', 33);
      eager = await signUp('eager', 45);
    });

    it('an adult cannot find a minor by name, but finds an adult', async () => {
      const hits = (q: string) =>
        call(adult, 'GET', `/users/search?q=${encodeURIComponent(q)}`).then((r) =>
          (r.json().results as Array<{ userId: string }>).map((h) => h.userId),
        );
      expect(await hits(minor.username)).not.toContain(minor.id);
      expect(await hits(other.username)).toContain(other.id);
    });

    /** What a reply says, without the parts that differ on every request. */
    const answer = (res: { statusCode: number; json: () => Record<string, unknown> }) => {
      const body = { ...res.json() };
      delete body.requestId;
      return { status: res.statusCode, body };
    };

    // Following a minor must look like following an adult who has not followed back, or it would reveal which accounts are children's.
    it('following a minor is answered exactly like following an adult who has not followed back', async () => {
      // the same privacy as the minor's, so nothing but age differs
      await call(quiet, 'PUT', '/me/privacy', { visibility: 'friends' });
      const follow = async (id: string) => answer(await call(adult, 'POST', `/users/${id}/follow`));
      expect(await follow(minor.id)).toEqual({ status: 200, body: { status: 'following' } });
      expect(await follow(quiet.id)).toEqual({ status: 200, body: { status: 'following' } });
      // followed again, the same again
      expect(await follow(minor.id)).toEqual(await follow(quiet.id));

      // the follower's own list and the profile button read the same for both
      const mine = (await call(adult, 'GET', `/users/${adult.id}/people/following`)).json();
      const row = (id: string) => mine.people.find((p: { userId: string }) => p.userId === id) as Record<string, unknown> | undefined;
      expect(mine.total).toBe(2);
      expect(Object.keys(row(minor.id)!)).toEqual(Object.keys(row(quiet.id)!));
      expect([row(minor.id)!.status, row(quiet.id)!.status]).toEqual(['following', 'following']);
      const seen = async (id: string) => {
        const { friendStatus, private: hidden, counts } = (await call(adult, 'GET', `/users/${id}`)).json();
        return { friendStatus, hidden, counts };
      };
      expect(await seen(minor.id)).toEqual(await seen(quiet.id));
      expect(await seen(minor.id)).toEqual({ friendStatus: 'following', hidden: true, counts: null });

      // …and it never reaches the minor: not told, listed or counted, and their button offers a follow of their own
      const kept = async (who: Account) => ({
        fresh: (await call(who, 'GET', '/me/followers/new')).json().total,
        listed: (await call(who, 'GET', `/users/${who.id}/people/followers`)).json().total,
        counted: (await call(who, 'GET', `/users/${who.id}`)).json().counts.followers,
        status: (await call(who, 'GET', `/users/${adult.id}`)).json().friendStatus,
      });
      expect(await kept(minor)).toEqual({ fresh: 0, listed: 0, counted: 0, status: 'none' });
      // While the adult who is followed sees it.
      expect(await kept(quiet)).toEqual({ fresh: 1, listed: 1, counted: 1, status: 'follower' });

      // another minor's following is held the same way
      expect((await call(otherMinor, 'POST', `/users/${minor.id}/follow`)).json().status).toBe('following');
      expect(await kept(minor)).toEqual({ fresh: 0, listed: 0, counted: 0, status: 'none' });
      const friendships = await pool.query(
        `SELECT 1 FROM friendships WHERE status = 'accepted' AND requested_by = ANY($1::uuid[]) AND (user_lo = $2 OR user_hi = $2)`,
        [[adult.id, otherMinor.id], minor.id],
      );
      expect(friendships.rowCount).toBe(0);
    });

    it('names no minor to others in whom an adult follows or is followed by, and counts what it lists', async () => {
      await call(minor, 'POST', `/users/${other.id}/follow`);
      await call(quiet, 'POST', `/users/${other.id}/follow`);
      const lists = async (reader: Account) => {
        const { people, total } = (await call(reader, 'GET', `/users/${other.id}/people/followers`)).json();
        const counted = (await call(reader, 'GET', `/users/${other.id}`)).json().counts.followers;
        return { ids: people.map((p: { userId: string }) => p.userId), total, counted };
      };
      // the one who is followed knows both; a stranger learns of the adult alone, and the minor finds themselves too
      expect(await lists(other)).toEqual({ ids: [quiet.id, minor.id], total: 2, counted: 2 });
      expect(await lists(eager)).toEqual({ ids: [quiet.id], total: 1, counted: 1 });
      expect(await lists(minor)).toEqual({ ids: [quiet.id, minor.id], total: 2, counted: 2 });
      await call(minor, 'DELETE', `/users/${other.id}/follow`);
      await call(quiet, 'DELETE', `/users/${other.id}/follow`);
    });

    it('only the minor’s own following back turns a held one into a friendship', async () => {
      expect((await call(eager, 'POST', `/users/${minor.id}/follow`)).json().status).toBe('following');
      expect((await call(minor, 'POST', `/users/${eager.id}/follow`)).json().status).toBe('friends');
      expect((await call(minor, 'GET', `/users/${eager.id}`)).json().friendStatus).toBe('friends');
    });

    it('a minor who follows somebody first is friends with them once they follow back', async () => {
      expect((await call(minor, 'POST', `/users/${friendOfMinor.id}/follow`)).json().status).toBe('following');
      expect((await call(friendOfMinor, 'POST', `/users/${minor.id}/follow`)).json().status).toBe('friends');
      await call(minor, 'POST', `/users/${other.id}/follow`);
      await call(other, 'POST', `/users/${minor.id}/follow`);
      // that is news to the minor, who began it
      expect((await call(minor, 'GET', '/me/followers/new')).json().people.map((p: { userId: string }) => p.userId)).toEqual([other.id, friendOfMinor.id]);
    });

    it('a follower a minor takes off stays off, whether they knew of them or not', async () => {
      expect((await call(minor, 'DELETE', `/me/followers/${otherMinor.id}`)).json().status).toBe('none');
      expect((await call(otherMinor, 'GET', `/users/${minor.id}`)).json().friendStatus).toBe('none');
    });

    it('nobody is suggested a minor as a friend of a friend', async () => {
      // adult and friendOfMinor become friends, so friendOfMinor's friends, the minor among them, are adult's friends of friends.
      await call(adult, 'POST', `/users/${friendOfMinor.id}/follow`);
      await call(friendOfMinor, 'POST', `/users/${adult.id}/follow`);
      await call(friendOfMinor, 'POST', `/users/${other.id}/follow`);
      await call(other, 'POST', `/users/${friendOfMinor.id}/follow`);

      const suggested = (await call(adult, 'GET', '/friends/suggestions')).json().suggestions as Array<{
        userId: string;
      }>;
      const ids = suggested.map((s) => s.userId);
      expect(ids).toContain(other.id); // the adult friend of a friend is offered
      expect(ids).not.toContain(minor.id);
    });

    it('a minor’s profile can be made more private but never public to everyone', async () => {
      const everyone = await call(minor, 'PUT', '/me/privacy', { visibility: 'everyone' });
      expect(everyone.statusCode).toBe(403);
      expect(everyone.json().code).toBe('VISIBILITY_NOT_ALLOWED');
      expect((await call(minor, 'PUT', '/me/privacy', { visibility: 'members' })).statusCode).toBe(200);
      // an adult may choose the public web
      expect((await call(adult, 'PUT', '/me/privacy', { visibility: 'everyone' })).statusCode).toBe(200);
    });

    it('an "everyone" stored from before is never shown to the public web', async () => {
      await pool.query(`UPDATE users SET profile_visibility = 'everyone' WHERE id = ANY($1::uuid[])`, [
        [minor.id, adult.id],
      ]);
      const minorProfile = (await call(null, 'GET', `/users/${minor.id}`)).json();
      expect(minorProfile.private).toBe(true);
      const adultProfile = (await call(null, 'GET', `/users/${adult.id}`)).json();
      expect(adultProfile.private).toBe(false);
      // members still see it, as 'members' allows
      expect((await call(other, 'GET', `/users/${minor.id}`)).json().private).toBe(false);
    });

    describe('groups', () => {
      let strangersGroup = '';
      let friendsGroup = '';

      beforeAll(async () => {
        const make = async (owner: Account, name: string) => {
          const res = await call(owner, 'POST', '/groups', { name: `${name} ${suffix}` });
          if (res.statusCode !== 200) throw new Error(`group ${name}: ${res.statusCode} ${res.body}`);
          return res.json().id as string;
        };
        strangersGroup = await make(adult, 'Strangers');
        friendsGroup = await make(friendOfMinor, 'Friends');
      });

      it('a minor starts a group like anyone, and nobody of any age finds or joins one', async () => {
        const started = await call(minor, 'POST', '/groups', { name: `Ours ${suffix}` });
        expect(started.statusCode).toBe(200);
        // an older app's "open" changes nothing: it is as hidden as any other group
        const asked = await call(minor, 'POST', '/groups', { name: `Mine ${suffix}`, privacy: 'open' });
        expect(asked.statusCode).toBe(200);
        expect((await call(adult, 'GET', `/groups/${asked.json().id}`)).statusCode).toBe(404);

        // no list of groups, and no way in by oneself: one answer whatever the age of whoever asks
        expect((await call(minor, 'GET', '/groups')).json()).toEqual({ groups: [] });
        expect((await call(adult, 'GET', '/groups')).json()).toEqual({ groups: [] });
        const minorJoins = await call(minor, 'POST', `/groups/${friendsGroup}/join`);
        const adultJoins = await call(other, 'POST', `/groups/${friendsGroup}/join`);
        expect(answer(minorJoins)).toEqual(answer(adultJoins));
        expect([minorJoins.statusCode, minorJoins.json().code]).toEqual([403, 'INVITE_ONLY']);
        const minorLooks = await call(minor, 'GET', `/groups/${strangersGroup}`);
        const adultLooks = await call(other, 'GET', `/groups/${strangersGroup}`);
        expect(answer(minorLooks)).toEqual(answer(adultLooks));
        expect([minorLooks.statusCode, minorLooks.json().code]).toEqual([404, 'GROUP_NOT_FOUND']);
      });

      // Adding someone to a group must answer the same whatever their age, or it would reveal which accounts are children's.
      it('adding someone to a group answers the same whatever their age', async () => {
        // a stranger adding a minor, and adding an adult: one refusal for both
        const minorByStranger = await call(adult, 'POST', `/groups/${strangersGroup}/invite`, { userId: minor.id });
        const adultByStranger = await call(adult, 'POST', `/groups/${strangersGroup}/invite`, { userId: quiet.id });
        expect(answer(minorByStranger)).toEqual(answer(adultByStranger));
        expect(minorByStranger.statusCode).toBe(403);
        expect(minorByStranger.json().code).toBe('NOT_FRIENDS');

        // a friend adds either
        const minorByFriend = await call(friendOfMinor, 'POST', `/groups/${friendsGroup}/invite`, { userId: minor.id });
        const adultByFriend = await call(friendOfMinor, 'POST', `/groups/${friendsGroup}/invite`, { userId: other.id });
        expect(answer(minorByFriend)).toEqual(answer(adultByFriend));
        expect(minorByFriend.statusCode).toBe(200);

        const memberships = await pool.query(
          `SELECT group_id FROM group_members WHERE user_id = $1 AND group_id = ANY($2::uuid[])`,
          [minor.id, [strangersGroup]],
        );
        expect(memberships.rowCount).toBe(0);
      });

      it('a minor in a group a friend added them to chats there, and its members see one another whole', async () => {
        const inFriends = await call(minor, 'POST', `/groups/${friendsGroup}/chat`, { body: 'Silav!' });
        expect(inFriends.statusCode).toBe(200);

        // `other` is in it and not the minor's friend; inside a group that changes nothing, since someone each chose put them there.
        const forOther = (await call(other, 'GET', `/groups/${friendsGroup}`)).json();
        expect(forOther.members.map((m: { userId: string }) => m.userId).sort()).toEqual([friendOfMinor.id, minor.id, other.id].sort());
        expect(forOther.ownerId).toBe(friendOfMinor.id);
        expect((await call(other, 'GET', `/groups/${friendsGroup}/chat`)).json().messages.map((m: { senderId: string }) => m.senderId)).toEqual([minor.id]);
        const forMinor = (await call(minor, 'GET', `/groups/${friendsGroup}`)).json();
        expect(forMinor.members).toHaveLength(3);
        expect(forMinor).toMatchObject({ ownerId: friendOfMinor.id, memberCount: 3, myRole: 'member' });

        // outside it, the group and its people stay hidden from everyone alike
        expect((await call(adult, 'GET', `/groups/${friendsGroup}`)).statusCode).toBe(404);
        // and the minor can leave like anyone
        expect((await call(minor, 'POST', `/groups/${friendsGroup}/leave`)).statusCode).toBe(200);
        expect((await call(minor, 'GET', `/groups/${friendsGroup}`)).statusCode).toBe(404);
      });
    });
  });
});
