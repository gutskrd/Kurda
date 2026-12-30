/**
 * GET /home and POST /home/seen through the app: who may ask what, one reader telling twice at once and many telling of
 * the same posts, views counted once a person, and what is kept about it exported, deleted and forgotten in time. The
 * order and the pages themselves are in home.integration.test.ts. Home is read on the Following side, which no other
 * suite's posts are on.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { SEEN_AT_ONCE, type HomePages } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { eraseAccountData, GdprService } from '../gdpr/service.js';
import { removeLore, seedLore } from '../test/lore.js';
import { rojKit, type RojPersonRef } from '../test/roj.js';
import { befriend, block } from '../test/social.js';
import { SEEN_A_DAY, SEEN_KEPT_DAYS, forgetOldHomeSeen } from './homeSeen.js';
import type { FeedItem } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('Home’s routes (integration)', () => {
  const config = loadConfig({ DATABASE_URL, REDIS_URL: process.env.REDIS_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = rojKit(() => app, () => pool, config, 'hmr', 30 + Math.floor(Math.random() * 200));
  const { person, call } = kit;

  async function posts(by: Pick<RojPersonRef, 'id'>, n: number, table: 'library' | 'image' = 'library'): Promise<string[]> {
    const r = await pool.query<{ id: string }>(
      table === 'library'
        ? `INSERT INTO library_posts (author_id, author_role, type, body, status, published_at, created_at)
           SELECT $1, 'user', 'gotin', 'Silav ' || i, 'published', now() - i * interval '1 minute', now() - i * interval '1 minute' FROM generate_series(1, $2::int) i RETURNING id`
        : `INSERT INTO image_posts (author_id, author_role, image_media_id, category, status, created_at)
           SELECT $1, 'user', 'image-post/' || gen_random_uuid(), 'image', 'published', now() - i * interval '1 minute' FROM generate_series(1, $2::int) i RETURNING id`,
      [by.id, n],
    );
    return r.rows.map((x) => x.id);
  }
  const tell = (who: RojPersonRef, ids: string[], type = 'library') => call(who, 'POST', '/home/seen', { posts: ids.map((id) => `${type}:${id}`) });
  const views = async (ids: string[], table = 'library_posts') =>
    (await pool.query<{ v: number; s: number }>(`SELECT view_count AS v, seen_by_adults AS s FROM ${table} WHERE id = ANY($1::uuid[]) ORDER BY array_position($1::uuid[], id)`, [ids])).rows.map((r) => [r.v, r.s]);
  const kept = async (who: Pick<RojPersonRef, 'id'>) =>
    (await pool.query<{ posts: string[] }>(`SELECT posts FROM home_seen WHERE user_id = $1 ORDER BY day`, [who.id])).rows.map((r) => r.posts);
  const followedHome = async (who: RojPersonRef, query = '') => {
    const res = await call(who, 'GET', `/home?scope=following${query}`);
    expect(res.statusCode, res.body).toBe(200);
    return res.json<HomePages<FeedItem>>();
  };
  const idsOf = (home: HomePages<FeedItem>): string[] => home.pages.flatMap((p) => (p.type === 'post' ? [p.post.id] : []));

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    await seedLore(pool, `hmr${kit.suffix}`, 2);
  });
  afterAll(async () => {
    await kit.clean();
    await removeLore(pool, `hmr${kit.suffix}`);
    await pool.end();
    await app.close();
  });

  it('is open to anyone, but for the Following side', async () => {
    const visitor = await app.inject({ method: 'GET', url: '/home', remoteAddress: kit.ip() });
    expect(visitor.statusCode).toBe(200);
    expect(visitor.json<HomePages<FeedItem>>().pages.length).toBeGreaterThan(0);
    expect((await app.inject({ method: 'GET', url: '/home?scope=friends', remoteAddress: kit.ip() })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/home/seen', payload: { posts: [] }, remoteAddress: kit.ip() })).statusCode).toBe(401);
  });

  it('refuses what the wall refuses, with the same codes', async () => {
    const me = await person('asks');
    for (const [query, code] of [['section=x', 'BAD_SECTION'], ['kind=x', 'BAD_KIND'], ['section=dimen&kind=helbest', 'BAD_KIND'], ['cursor=x', 'BAD_CURSOR']]) {
      const res = await call(me, 'GET', `/home?${query}`);
      expect([res.statusCode, res.json().code], query).toEqual([400, code]);
    }
    for (const query of ['scope=x', 'sort=x', 'dialect=en']) expect((await call(me, 'GET', `/home?${query}`)).statusCode, query).toBe(400);
  });

  it('shows friends’ posts a page at a time, and none it was told were seen', async () => {
    const [me, friend] = [await person('me'), await person('friend')];
    await befriend(pool, me.id, friend.id);
    const theirs = await posts(friend, 9);
    const first = await followedHome(me);
    expect(first.pages.map((p) => p.type)).toEqual(['post', 'post', 'post', 'post', 'post', 'learn']);
    expect((await tell(me, idsOf(first))).statusCode).toBe(204);
    const second = await followedHome(me, `&cursor=${first.next}`);
    expect([...idsOf(first), ...idsOf(second)].sort()).toEqual([...theirs].sort());
    expect(second.pages.at(-1)).toEqual({ type: 'rest', key: 'rest:seen', why: 'seen' });
    expect(second.next).toBeNull();
    expect(idsOf(await followedHome(me)).sort()).toEqual(idsOf(second).sort());
  });

  it('takes one word for whether the phone can show days, and no other', async () => {
    const me = await person('dayask');
    expect((await call(me, 'GET', '/home?days=1')).statusCode).toBe(200);
    expect((await call(me, 'GET', '/home?days=2')).statusCode).toBe(400);
    // A teen's Home, and the other two sides, hold none whatever is asked.
    const teen = await person('dayteen', { years: 15 });
    const pages = (await call(teen, 'GET', '/home?days=1')).json<HomePages<FeedItem>>().pages;
    expect(pages.some((p) => p.type === 'day')).toBe(false);
  });

  it('takes the names of posts alone, up to fifty at once, and passes over what it does not know', async () => {
    const [me, author, gone] = [await person('names'), await person('named'), await person('gone')];
    const teen = await person('teen', { years: 15 });
    const [post] = await posts(author, 1);
    const [picture] = await posts(author, 1, 'image');
    const [byTeen] = await posts(teen, 1);
    const [blocked] = await posts(gone, 1);
    await block(pool, gone.id, me.id);
    const told = ['', 'x', post!, `library:${post}x`, `letter:${post}`, `library:${randomUUID()}`, `library:${picture}`, `library:${byTeen}`, `library:${blocked}`];
    expect((await call(me, 'POST', '/home/seen', { posts: told })).statusCode).toBe(204);
    expect(await kept(me)).toEqual([]);
    expect((await call(me, 'POST', '/home/seen', { posts: [`library:${post!.toUpperCase()}`, `image:${picture}`, `library:${post}`] })).statusCode).toBe(204);
    expect((await kept(me)).flat().sort()).toEqual([post, picture].sort());
    expect(await views([post!])).toEqual([[1, 1]]);
    expect(await views([picture!], 'image_posts')).toEqual([[1, 1]]);
    expect(await views([byTeen!, blocked!])).toEqual([[0, 0], [0, 0]]);
    const many = Array.from({ length: SEEN_AT_ONCE + 1 }, () => `library:${randomUUID()}`);
    expect((await call(me, 'POST', '/home/seen', { posts: many })).statusCode).toBe(400);
    expect((await call(me, 'POST', '/home/seen', { posts: many.slice(1) })).statusCode).toBe(204);
  });

  it('counts a person once, however often and at once they tell, and a grown-up apart', async () => {
    const author = await person('counted');
    const ids = await posts(author, 6);
    const [grown, teen] = [await person('grown'), await person('young', { years: 14 })];
    // Overlapping tellings from two phones.
    const answers = await Promise.all([0, 1, 2, 3, 0, 1, 2, 3].map((from) => tell(grown, ids.slice(from, from + 3))));
    expect(answers.map((a) => a.statusCode)).toEqual(Array(8).fill(204));
    expect(await views(ids)).toEqual(Array(6).fill([1, 1]));
    expect((await kept(grown)).flat().sort()).toEqual([...ids].sort());
    await tell(teen, ids);
    expect(await views(ids)).toEqual(Array(6).fill([2, 1]));
    // The author sees their own go by.
    await tell(author, ids);
    expect(await views(ids)).toEqual(Array(6).fill([2, 1]));
  });

  it('does not count again on another day', async () => {
    const [author, me] = [await person('days'), await person('daily')];
    const ids = await posts(author, 2);
    await tell(me, [ids[0]!]);
    await pool.query(`UPDATE home_seen SET day = day - 1 WHERE user_id = $1`, [me.id]);
    await tell(me, ids);
    expect(await views(ids)).toEqual([[1, 1], [1, 1]]);
    expect(await kept(me)).toEqual([[ids[0]], [ids[1]]]);
  });

  it('counts right when many tell of the same posts at once, in any order', async () => {
    const author = await person('popular');
    const ids = await posts(author, 12);
    const readers = await Promise.all(Array.from({ length: 10 }, (_, i) => person(`r${i}`)));
    const answers = await Promise.all(readers.map((r, i) => tell(r, i % 2 ? ids : [...ids].reverse())));
    expect(answers.map((a) => a.statusCode)).toEqual(Array(10).fill(204));
    expect(await views(ids)).toEqual(Array(12).fill([10, 10]));
  });

  it('counts opening a post Home has shown as the same look', async () => {
    const [author, me] = [await person('opened'), await person('opener')];
    const [post, other] = await posts(author, 2);
    const [picture] = await posts(author, 1, 'image');
    await tell(me, [post!]);
    await tell(me, [picture!], 'image');
    for (const url of [`/library/posts/${post}`, `/library/posts/${other}`, `/images/${picture}`]) expect((await call(me, 'GET', url)).statusCode, url).toBe(200);
    expect(await views([post!, other!])).toEqual([[1, 1], [1, 0]]);
    expect(await views([picture!], 'image_posts')).toEqual([[1, 1]]);
  });

  it('stops adding to a day no reader could fill', async () => {
    const [author, me] = [await person('script'), await person('scripted')];
    const [post] = await posts(author, 1);
    await pool.query(
      `INSERT INTO home_seen (user_id, day, posts, added) SELECT $1, (now() AT TIME ZONE 'UTC')::date, ARRAY(SELECT gen_random_uuid() FROM generate_series(1, $2::int)), 1`,
      [me.id, SEEN_A_DAY],
    );
    expect((await tell(me, [post!])).statusCode).toBe(204);
    expect(await views([post!])).toEqual([[0, 0]]);
    expect((await kept(me))[0]).toHaveLength(SEEN_A_DAY);
  });

  it('gives a member the list of it, deletes it with the account, and forgets each day after thirty', async () => {
    const [author, me, other] = [await person('shown'), await person('leaver'), await person('stays')];
    const [post] = await posts(author, 1);
    for (const who of [me, other]) await tell(who, [post!]);
    const day = (await pool.query<{ day: string }>(`SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day`)).rows[0]!.day;
    const copy = (await new GdprService(pool).buildExport(me.id)) as { homeSeen: unknown };
    expect(copy.homeSeen).toEqual([{ day, posts: [post] }]);

    await eraseAccountData(pool, me.id);
    expect(await kept(me)).toEqual([]);
    expect(await kept(other)).toEqual([[post]]);

    const old = (days: number) => pool.query(`UPDATE home_seen SET day = (now() AT TIME ZONE 'UTC')::date - $2::int WHERE user_id = $1`, [other.id, days]);
    await old(SEEN_KEPT_DAYS);
    await forgetOldHomeSeen(pool);
    expect(await kept(other)).toHaveLength(1);
    await old(SEEN_KEPT_DAYS + 1);
    expect(await forgetOldHomeSeen(pool)).toBeGreaterThanOrEqual(1);
    expect(await kept(other)).toEqual([]);
  });
});
