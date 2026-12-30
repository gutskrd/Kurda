/** User search and public profiles against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { SocialService, visibilityNow } from './service.js';
import { FriendService } from '../friends/service.js';
import { ModerationQueueService } from '../moderation/queue-service.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('user search + profiles (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let social: SocialService;
  let friends: FriendService;
  const suffix = Date.now().toString(36).slice(-6);
  const id: Record<string, string> = {};
  /** what each person signs in with, where a page is read as them */
  const auth: Record<string, string> = {};
  const uname: Record<string, string> = {
    viewer: `viewer${suffix}`,
    diacritic: `şevdar${suffix}`, // folds to "sevdar…"
    friendly: `friendly${suffix}`,
    hidden: `hidden${suffix}`,
    blocked: `blockme${suffix}`,
    berserker: `berserker${suffix}`,
    exact: `zarok${suffix}`,
    starts: `zarok${suffix}x`,
    inside: `xzarok${suffix}`,
    named: `dilan${suffix}`,
  };

  const register = async (tag: string, ip: string): Promise<string> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `soc_${tag}_${suffix}@it.kurda.app`,
        username: uname[tag]!,
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    auth[tag] = res.json().tokens.accessToken;
    return res.json().user.id as string;
  };
  const found = (list: Array<{ userId: string }>, uid: string): boolean => list.some((x) => x.userId === uid);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    friends = new FriendService(pool);
    social = new SocialService(pool, friends);
    id.viewer = await register('viewer', '10.82.1.1');
    id.diacritic = await register('diacritic', '10.82.2.1');
    id.friendly = await register('friendly', '10.82.3.1');
    id.hidden = await register('hidden', '10.82.4.1');
    id.blocked = await register('blocked', '10.82.5.1');
    id.berserker = await register('berserker', '10.82.6.1');
    id.exact = await register('exact', '10.82.7.1');
    id.starts = await register('starts', '10.82.8.1');
    id.inside = await register('inside', '10.82.10.1');
    id.named = await register('named', '10.82.11.1');

    await social.setVisibility(id.friendly!, 'friends');
    await social.setVisibility(id.hidden!, 'nobody');
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('prefix search folds Kurdish diacritics', async () => {
    const byFolded = await social.search(id.viewer!, 'sevdar');
    const byDiacritic = await social.search(id.viewer!, 'şev');
    expect(found(byFolded, id.diacritic!)).toBe(true);
    expect(found(byDiacritic, id.diacritic!)).toBe(true);
  });

  it('search excludes self, blocked users, and non-searchable (nobody) profiles', async () => {
    expect(found(await social.search(id.viewer!, uname.viewer!.slice(0, 8)), id.viewer!)).toBe(false);
    // hidden = visibility nobody → not searchable
    expect(found(await social.search(id.viewer!, `hidden${suffix}`), id.hidden!)).toBe(false);
    // block → both directions vanish from search
    await friends.block(id.viewer!, id.blocked!);
    expect(found(await social.search(id.viewer!, `blockme${suffix}`), id.blocked!)).toBe(false);
    expect(found(await social.search(id.blocked!, `viewer${suffix}`), id.viewer!)).toBe(false);
  });

  it('reads a handle copied out of a sentence as the name it is: no @, no full stop, no capitals', async () => {
    const top = async (query: string) => (await social.search(id.viewer!, query))[0]?.userId;
    expect(await top(`@zarok${suffix}.`)).toBe(id.exact);
    expect(await top(`@ZAROK${suffix},`)).toBe(id.exact);
    expect(await top(`@ŞEVDAR${suffix}`)).toBe(id.diacritic);
  });

  it('search finds a name from any part of it', async () => {
    expect(found(await social.search(id.viewer!, `serker${suffix}`), id.berserker!)).toBe(true);
    expect(found(await social.search(id.viewer!, 'rserk'), id.berserker!)).toBe(true);
  });

  it('search looks through display names too, from where any word in them starts', async () => {
    await pool.query(`UPDATE users SET display_name = $2 WHERE id = $1`, [id.named!, `Dilan Serhildan${suffix}`]);
    expect(found(await social.search(id.viewer!, `serhildan${suffix}`), id.named!)).toBe(true);
    expect(found(await social.search(id.viewer!, `hildan${suffix}`), id.named!)).toBe(true);
    // two letters are looked for where a word starts, not anywhere inside one
    expect(found(await social.search(id.viewer!, 'se', () => null, 10_000), id.named!)).toBe(true);
    expect(found(await social.search(id.viewer!, 'rh', () => null, 10_000), id.named!)).toBe(false);
  });

  it('a typo still finds someone when no name holds what was typed', async () => {
    expect(found(await social.search(id.viewer!, `berzerker${suffix}`), id.berserker!)).toBe(true);
    expect(found(await social.search(id.viewer!, `bersrker${suffix}`), id.berserker!)).toBe(true);
    // near misses are left out when a name does hold it
    const exact = await social.search(id.viewer!, `zarok${suffix}`);
    expect(found(exact, id.berserker!)).toBe(false);
  });

  it('a near miss leaves out whoever a match leaves out: blocks either way and hidden profiles', async () => {
    // one letter dropped, so no name holds it; someone with no block between them finds the name by it
    expect(found(await social.search(id.named!, `blckme${suffix}`), id.blocked!)).toBe(true);
    await friends.block(id.viewer!, id.blocked!);
    expect(found(await social.search(id.viewer!, `blckme${suffix}`), id.blocked!)).toBe(false);
    expect(found(await social.search(id.blocked!, `vewer${suffix}`), id.viewer!)).toBe(false);
    expect(found(await social.search(id.named!, `vewer${suffix}`), id.viewer!)).toBe(true);
    expect(found(await social.search(id.named!, `hiden${suffix}`), id.hidden!)).toBe(false);
  });

  it('search puts the exact username first, then friends, then how well a name matches', async () => {
    await friends.follow(id.viewer!, id.inside!);
    await friends.follow(id.inside!, id.viewer!);
    const order = (await social.search(id.viewer!, `zarok${suffix}`)).map((h) => h.userId);
    expect(order.slice(0, 3)).toEqual([id.exact!, id.inside!, id.starts!]);
    const hits = await social.search(id.viewer!, `zarok${suffix}x`);
    expect(hits.find((h) => h.userId === id.starts)?.friend).toBe(false);
    expect((await social.search(id.viewer!, `xzarok${suffix}`)).find((h) => h.userId === id.inside)?.friend).toBe(true);
  });

  it('an "everyone" profile shows full detail + relationship', async () => {
    const p = await social.profile(id.viewer!, id.diacritic!);
    expect(p).toMatchObject({ private: false, friendStatus: 'none' });
    expect(typeof p.xp).toBe('number');
    expect(typeof p.streak).toBe('number');
  });

  it('a "friends" profile hides detail until you are friends', async () => {
    const before = await social.profile(id.viewer!, id.friendly!);
    expect(before).toMatchObject({ private: true, friendStatus: 'none' });
    expect(before.xp).toBeUndefined();

    await friends.follow(id.viewer!, id.friendly!);
    await friends.follow(id.friendly!, id.viewer!);
    const after = await social.profile(id.viewer!, id.friendly!);
    expect(after).toMatchObject({ private: false, friendStatus: 'friends' });
    expect(typeof after.xp).toBe('number');
  });

  it('a "nobody" profile is private to others but full to self', async () => {
    expect(await social.profile(id.viewer!, id.hidden!)).toMatchObject({ private: true });
    expect(await social.profile(id.hidden!, id.hidden!)).toMatchObject({ private: false, friendStatus: 'self' });
  });

  /** The friend list follows the profile's own privacy rules, so a profile you cannot see in detail has no friend list either. */
  describe('who someone is friends with', () => {
    const friendsOf = (id: string, as?: string) =>
      app.inject({ method: 'GET', url: `/users/${id}/friends`, headers: as ? { authorization: `Bearer ${as}` } : {}, remoteAddress: '10.82.9.9' });

    it('lists them for a profile the reader may look at, and for nobody without an account', async () => {
      // 'friendly' accepted the viewer above, whose own profile is open to members
      const res = await friendsOf(id.viewer!, auth.exact);
      expect(res.statusCode).toBe(200);
      expect(res.json().friends.map((f: { userId: string }) => f.userId)).toContain(id.friendly!);
      expect((await friendsOf(id.viewer!)).json().friends).toEqual([]);
    });

    it('says nothing for a profile whose detail is hidden', async () => {
      const res = await friendsOf(id.hidden!);
      expect(res.statusCode).toBe(200);
      // Not an error: the same empty answer a stranger gets for anything on that profile.
      expect(res.json().friends).toEqual([]);
    });
  });

  /** The three numbers under a name, and the lists behind two of them. */
  describe('what a profile counts', () => {
    const read = async (url: string) =>
      (await app.inject({ method: 'GET', url, headers: { authorization: `Bearer ${auth.berserker}` }, remoteAddress: '10.82.9.9' })).json();
    const profile = (of: string) => read(`/users/${of}`);
    const people = (of: string, list: string, query = '') => read(`/users/${of}/people/${list}${query}`);

    it('is their posts, followers and whom they follow, and each list holds as many', async () => {
      await pool.query(`DELETE FROM friendships WHERE user_lo = $1 OR user_hi = $1`, [id.viewer]);
      await friends.follow(id.viewer!, id.friendly!);
      await friends.follow(id.friendly!, id.viewer!);
      await friends.follow(id.viewer!, id.named!);
      await friends.follow(id.exact!, id.viewer!);
      await pool.query(`INSERT INTO library_posts (type, body, status, author_id, author_role) VALUES ('gotin', 'Roj baş', 'published', $1, 'user'), ('gotin', 'Veşartî', 'held', $1, 'user')`, [id.viewer]);
      expect((await profile(id.viewer!)).counts).toEqual({ posts: 1, followers: 2, following: 2 });
      const [followers, following, both] = await Promise.all(['followers', 'following', 'friends'].map((list) => people(id.viewer!, list)));
      const ids = (page: { people: Array<{ userId: string }> }) => page.people.map((p) => p.userId);
      expect(ids(followers)).toEqual([id.exact, id.friendly]);
      expect(ids(following)).toEqual([id.named, id.friendly]);
      expect(ids(both)).toEqual([id.friendly]);
      expect([followers.total, following.total, both.total]).toEqual([2, 2, 1]);
      // a page at a time, by the mark the last one gave, and by name
      const first = await people(id.viewer!, 'followers', '?limit=1');
      expect(ids(await people(id.viewer!, 'followers', `?limit=1&cursor=${encodeURIComponent(first.next)}`))).toEqual([id.friendly]);
      expect(ids(await people(id.viewer!, 'followers', `?q=${uname.friendly!.slice(0, 5)}`))).toEqual([id.friendly]);
      expect((await people(id.viewer!, 'followers', '?cursor=nonsense')).code).toBeTruthy();
      expect((await people(id.viewer!, 'blocked')).code).toBeTruthy();
    });

    it('counts no post where they keep their posts to themselves, and nothing at all on a profile that is hidden', async () => {
      await pool.query(`UPDATE users SET profile_sections = '{"posts": false}' WHERE id = $1`, [id.viewer]);
      expect((await profile(id.viewer!)).counts).toEqual({ posts: 0, followers: 2, following: 2 });
      expect((await profile(id.hidden!)).counts).toBeNull();
      await friends.follow(id.viewer!, id.hidden!);
      expect(await people(id.hidden!, 'followers')).toEqual({ people: [], total: 0, next: null });
    });
  });

  /** Reporting a person: what a block cannot do, since a block tells nobody. */
  describe('reporting a person', () => {
    const token = async (tag: string, ip: string): Promise<string> => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: `soc_${tag}_${suffix}@it.kurda.app`,
          username: `${tag}${suffix}`.slice(0, 30),
          password: 'a-strong-password1',
          acceptTerms: true,
          birthYear: 1990,
          birthMonth: 6,
        },
        remoteAddress: ip,
      });
      await activate(app, pool, res);
      return res.json().tokens.accessToken as string;
    };

    const send = (auth: string, target: string, body: unknown) =>
      app.inject({
        method: 'POST',
        url: `/users/${target}/report`,
        headers: { authorization: `Bearer ${auth}` },
        payload: body as object,
        remoteAddress: '10.82.9.9',
      });

    /* Two accounts, since the endpoint allows five reports an hour: `a` files the real report and its duplicate, `b` takes the rejections. */
    let a = '';
    let aId = '';
    let b = '';
    let bId = '';

    const idOf = async (tag: string): Promise<string> => {
      const row = await pool.query<{ id: string }>(`SELECT id FROM users WHERE username = $1`, [
        `${tag}${suffix}`.slice(0, 30),
      ]);
      return row.rows[0]!.id;
    };

    beforeAll(async () => {
      a = await token('repa', '10.82.9.1');
      b = await token('repb', '10.82.9.2');
      aId = await idOf('repa');
      bId = await idOf('repb');
    });

    it('needs an account', async () => {
      const res = await app.inject({
        method: 'POST',
        url: `/users/${id.diacritic}/report`,
        payload: { category: 'spam', reason: 'a perfectly long enough reason' },
      });
      expect(res.statusCode).toBe(401);
    });

    it('records a report with its category and words', async () => {
      const res = await send(a, id.diacritic!, {
        category: 'harassment',
        reason: 'Sending the same insult every day after being asked to stop.',
      });
      expect(res.statusCode).toBe(200);

      // The route writes through the shared report service (reports, not user_reports).
      const row = await pool.query<{ category: string; note: string; status: string }>(
        `SELECT category, note, status FROM reports WHERE reporter_id = $1 AND target_type = 'user' AND target_id = $2`,
        [aId, id.diacritic],
      );
      expect(row.rows[0]).toMatchObject({ category: 'harassment', status: 'open' });
      expect(row.rows[0]!.note).toContain('asked to stop');
    });

    it('refuses one with nothing in it, because the words are the whole case', async () => {
      const res = await send(b, id.friendly!, { category: 'spam', reason: 'bad' });
      expect(res.statusCode).toBe(400);
    });

    it('refuses a category it does not recognise', async () => {
      const res = await send(b, id.friendly!, { category: 'because-i-say-so', reason: 'a long enough reason here' });
      expect(res.statusCode).toBe(400);
    });

    it('will not let you report yourself', async () => {
      const res = await send(b, bId, { category: 'spam', reason: 'a long enough reason here' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('SELF_REPORT');
    });

    /** A duplicate and an unknown id get the same answer, so the endpoint reveals neither real ids nor past reports. */
    it('says the same thing to a second report and to a stranger', async () => {
      const again = await send(a, id.diacritic!, { category: 'spam', reason: 'reporting them a second time' });
      expect(again.statusCode).toBe(200);
      const nobody = await send(b, '00000000-0000-4000-8000-000000000000', {
        category: 'spam',
        reason: 'nobody is behind this id at all',
      });
      expect(nobody.statusCode).toBe(200);

      // and the second one changed nothing while the first is open: one row, still the first reason
      const rows = await pool.query<{ note: string }>(
        `SELECT note FROM reports WHERE reporter_id = $1 AND target_type = 'user' AND target_id = $2`,
        [aId, id.diacritic],
      );
      expect(rows.rowCount).toBe(1);
      expect(rows.rows[0]!.note).toContain('asked to stop');
    });

    /* The report is a case from the 'report' source as soon as it is filed, with the reporter's words on the report. */
    it('reaches the moderation queue as one case for the person', async () => {
      const queue = new ModerationQueueService(pool);
      const page = await queue.queue({ q: id.diacritic! });
      const mine = page.cases.filter((c) => c.source === 'report' && c.targetType === 'user');
      expect(mine).toHaveLength(1);
      expect(mine[0]!.summary).toMatch(/^1 report · Bullying or harassment · Profile/);
      const detail = await queue.cases.detail(mine[0]!.id);
      // with no post attached, what the reporter wrote IS the case
      expect(detail!.reports.map((r) => r.note).join(' ')).toContain('asked to stop');
    });
  });

  it('a blocked user is a 404, never revealed', async () => {
    // The viewer blocked "blocked" earlier.
    await expect(social.profile(id.viewer!, id.blocked!)).rejects.toThrow(/no such user/i);
    await expect(social.profile(id.blocked!, id.viewer!)).rejects.toThrow(/no such user/i);
  });

  it('gates the lists a profile leads to exactly as the profile itself, for every viewer', async () => {
    const add = async (tag: string, extra: string, values: unknown[] = []): Promise<string> =>
      (
        await pool.query<{ id: string }>(
          `INSERT INTO users (email, username, email_verified_at, ${extra}) VALUES ($1, $2, now(), ${values.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING id`,
          [`soc_${tag}_${suffix}@it.kurda.app`, `${tag}${suffix}`, ...values],
        )
      ).rows[0]!.id;
    // a minor whose 'everyone' was stored before their age was known, a guest, and a closed account
    const minor = await add('minor', 'birth_year, birth_month, profile_visibility', [new Date().getUTCFullYear() - 15, 1, 'everyone']);
    const guest = await add('guestacct', 'guest, profile_visibility', [true, 'everyone']);
    const closed = await add('closed', 'deleted_at, profile_visibility', [new Date(), 'everyone']);
    await pool.query(`INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [id.viewer, id.blocked]);
    const targets = [id.viewer!, id.friendly!, id.hidden!, id.blocked!, id.named!, minor, guest, closed, '00000000-0000-4000-8000-000000000000'];
    const viewers = [null, id.viewer!, id.friendly!, id.hidden!, id.blocked!, minor, guest];
    const outcome = (p: Promise<{ private: boolean }>) => p.then((r) => (r.private ? 'private' : 'shown'), (err: Error) => err.message);
    const seen = new Set<string>();
    for (const viewer of viewers) {
      for (const target of targets) {
        const full = await outcome(social.profile(viewer, target));
        expect(await outcome(social.access(viewer, target)), `${viewer} looking at ${target}`).toBe(full);
        seen.add(full);
      }
    }
    expect([...seen].sort()).toEqual(['no such user', 'private', 'shown']);
  });

  describe('members-only profiles by age', () => {
    const person = async (tag: string, birth: { birthYear: number; birthMonth: number } | null, visibility = 'members'): Promise<string> =>
      (
        await pool.query<{ id: string }>(
          `INSERT INTO users (email, username, email_verified_at, birth_year, birth_month, profile_visibility)
           VALUES ($1, $2, now(), $3, $4, $5) RETURNING id`,
          [`soc_${tag}_${suffix}@it.kurda.app`, `${tag}${suffix}`, birth?.birthYear ?? null, birth?.birthMonth ?? null, visibility],
        )
      ).rows[0]!.id;
    const shownTo = async (viewer: string | null, target: string) => !(await social.profile(viewer, target)).private;

    it('refuses members-only below 16 and without an age, and lets 16 and 17 choose it', async () => {
      const young = await person('vis14', bornYearsAgo(14), 'friends');
      const unknown = await person('visnone', null, 'friends');
      const older = await person('vis17', bornYearsAgo(17), 'friends');
      await expect(social.setVisibility(young, 'members')).rejects.toMatchObject({ code: 'VISIBILITY_UNDER_16', statusCode: 403 });
      await expect(social.setVisibility(young, 'everyone')).rejects.toMatchObject({ code: 'VISIBILITY_UNDER_16' });
      await expect(social.setVisibility(unknown, 'members')).rejects.toMatchObject({ code: 'BIRTH_DATE_REQUIRED' });
      await expect(social.setVisibility(older, 'everyone')).rejects.toMatchObject({ code: 'VISIBILITY_NOT_ALLOWED' });
      await social.setVisibility(older, 'members');
      await social.setVisibility(young, 'nobody');
      expect(await shownTo(id.viewer!, older)).toBe(true);
    });

    it('reads a members-only profile stored below 16, or without an age, as friends only', async () => {
      const young = await person('visold14', bornYearsAgo(14));
      const unknown = await person('visoldnone', null, 'everyone');
      const older = await person('visold16', bornYearsAgo(16));
      expect(await shownTo(id.viewer!, young)).toBe(false);
      expect(await shownTo(id.viewer!, unknown)).toBe(false);
      expect(await shownTo(id.viewer!, older)).toBe(true);
      expect(await shownTo(null, older)).toBe(false);
      expect(visibilityNow({ birth_year: bornYearsAgo(14).birthYear, birth_month: bornYearsAgo(14).birthMonth, profile_visibility: 'members' })).toBe('friends');
      expect(visibilityNow({ birth_year: bornYearsAgo(17).birthYear, birth_month: bornYearsAgo(17).birthMonth, profile_visibility: 'everyone' })).toBe('members');
      expect(visibilityNow({ birth_year: 1990, birth_month: 6, profile_visibility: 'everyone' })).toBe('members');
      // a friend still sees it
      await befriend(pool, id.viewer!, young);
      expect(await shownTo(id.viewer!, young)).toBe(true);
    });
  });
});
