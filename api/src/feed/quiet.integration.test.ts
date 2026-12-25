/** Muting people and marking posts "not interested", against real Postgres: what leaves the wall and what stays. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { GdprService } from '../gdpr/service.js';
import { NOT_INTERESTED_KEPT } from './quiet.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('quieting the wall (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const ids: Record<string, string> = {};
  const tokens: Record<string, string> = {};
  const posts: Record<string, string> = {};

  async function register(tag: string, ip: string): Promise<void> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `qt_${tag}_${suffix}@it.kurda.app`,
        username: `qt_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    ids[tag] = res.json().user.id;
    tokens[tag] = res.json().tokens.accessToken;
  }

  async function post(name: string, by: string): Promise<void> {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, language, status, published_at)
       VALUES ($1, 'user', 'story', $2, 'Some words.', 'kmr', 'published', now()) RETURNING id`,
      [ids[by]!, `${name} ${suffix}`],
    );
    posts[name] = res.rows[0]!.id;
  }

  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, who: string, payload?: unknown) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${tokens[who]!}` }, payload: payload as object, remoteAddress: '10.93.2.2' });

  /** The names of this test's posts on the reader's wall, in either order. */
  async function wall(sort: 'newest' | 'foryou'): Promise<string[]> {
    const res = await call('GET', `/feed?sort=${sort}&limit=50`, 'me');
    expect(res.statusCode).toBe(200);
    const byId = new Map(Object.entries(posts).map(([name, id]) => [id, name]));
    return (res.json().items as Array<{ id: string }>).flatMap((i) => byId.get(i.id) ?? []).sort();
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    await register('me', '10.93.0.1');
    await register('azad', '10.93.0.2');
    await register('baran', '10.93.0.3');
    await post('a1', 'azad');
    await post('a2', 'azad');
    await post('b1', 'baran');
    await post('mine', 'me');
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('takes every post of someone muted off the wall, in both orders, and brings them back on unmute', async () => {
    expect(await wall('newest')).toEqual(['a1', 'a2', 'b1', 'mine']);
    expect((await call('PUT', `/me/mutes/${ids.azad}`, 'me', {})).json()).toEqual({ muted: true });
    // a set: muting again changes nothing
    expect((await call('PUT', `/me/mutes/${ids.azad}`, 'me', {})).statusCode).toBe(200);
    expect(await wall('newest')).toEqual(['b1', 'mine']);
    expect(await wall('foryou')).toEqual(['b1', 'mine']);
    // only the reader's wall: the muted person still reads their own posts
    const theirs = await call('GET', '/feed?sort=newest&limit=50', 'azad');
    expect((theirs.json().items as Array<{ id: string }>).map((i) => i.id)).toEqual(expect.arrayContaining([posts.a1, posts.a2]));

    const list = await call('GET', '/me/quieted', 'me');
    expect(list.json()).toMatchObject({ total: 1, people: [{ userId: ids.azad, how: 'mute', username: `qt_azad_${suffix}`.slice(0, 30) }] });

    expect((await call('DELETE', `/me/mutes/${ids.azad}`, 'me')).json()).toEqual({ muted: false });
    expect(await wall('newest')).toEqual(['a1', 'a2', 'b1', 'mine']);
  });

  it('refuses to mute yourself or nobody', async () => {
    expect((await call('PUT', `/me/mutes/${ids.me}`, 'me', {})).json().code).toBe('SELF_MUTE');
    const ghost = await call('PUT', '/me/mutes/00000000-0000-4000-8000-000000000000', 'me', {});
    expect([ghost.statusCode, ghost.json().code]).toEqual([404, 'USER_NOT_FOUND']);
    expect((await app.inject({ method: 'PUT', url: `/me/mutes/${ids.azad}`, payload: {}, remoteAddress: '10.93.2.3' })).statusCode).toBe(401);
  });

  it('takes only the marked post off the wall, and puts it back when the mark is taken back', async () => {
    expect((await call('POST', `/posts/library/${posts.a1}/not-interested`, 'me', { on: true })).json()).toEqual({ on: true });
    expect(await wall('newest')).toEqual(['a2', 'b1', 'mine']);
    expect(await wall('foryou')).toEqual(['a2', 'b1', 'mine']);
    expect((await call('POST', `/posts/library/${posts.a1}/not-interested`, 'me', { on: false })).json()).toEqual({ on: false });
    expect(await wall('newest')).toEqual(['a1', 'a2', 'b1', 'mine']);
  });

  it('refuses a mark on your own post, on a post that is not there, and on a kind it does not know', async () => {
    expect((await call('POST', `/posts/library/${posts.mine}/not-interested`, 'me', { on: true })).json().code).toBe('OWN_POST');
    const missing = await call('POST', '/posts/library/00000000-0000-4000-8000-000000000000/not-interested', 'me', { on: true });
    expect([missing.statusCode, missing.json().code]).toEqual([404, 'NOT_FOUND']);
    expect((await call('POST', `/posts/nonsense/${posts.a1}/not-interested`, 'me', { on: true })).json().code).toBe('BAD_TARGET');
  });

  it('keeps only the newest marks, dropping the oldest as a new one comes', async () => {
    await pool.query(
      `INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id, created_at)
       SELECT $1, 'library', gen_random_uuid(), $2, now() - make_interval(mins => n) FROM generate_series(1, $3::int) AS n`,
      [ids.baran, ids.azad, NOT_INTERESTED_KEPT],
    );
    const oldest = await pool.query<{ target_id: string }>(
      `SELECT target_id FROM posts_not_interested WHERE user_id = $1 ORDER BY created_at LIMIT 1`,
      [ids.baran],
    );
    expect((await call('POST', `/posts/library/${posts.a2}/not-interested`, 'baran', { on: true })).statusCode).toBe(200);
    const kept = await pool.query<{ n: number; newest: boolean; oldest: boolean }>(
      `SELECT count(*)::int AS n, bool_or(target_id = $2) AS newest, bool_or(target_id = $3) AS oldest
         FROM posts_not_interested WHERE user_id = $1`,
      [ids.baran, posts.a2, oldest.rows[0]!.target_id],
    );
    expect(kept.rows[0]).toEqual({ n: NOT_INTERESTED_KEPT, newest: true, oldest: false });
  });

  it('shows less from somebody: nothing for two weeks, then about one post in seven, until it is undone', async () => {
    const more = await pool.query<{ id: string }>(
      `INSERT INTO library_posts (author_id, author_role, type, title, body, language, status, published_at)
       SELECT $1, 'user', 'story', 'Less ' || n, 'Some words.', 'kmr', 'published', now() FROM generate_series(1, 200) n RETURNING id`,
      [ids.azad],
    );
    const theirs = new Set(more.rows.map((r) => r.id));
    const seen = async (): Promise<number> => {
      let [n, cursor] = [0, ''];
      for (let page = 0; page < 8; page++) {
        const res = (await call('GET', `/feed?sort=newest&limit=50${cursor && `&cursor=${cursor}`}`, 'me')).json() as { items: { id: string }[]; next: string | null };
        n += res.items.filter((i) => theirs.has(i.id)).length;
        if (!res.next) break;
        cursor = encodeURIComponent(res.next);
      }
      return n;
    };
    expect(await seen()).toBe(200);
    expect((await call('PUT', `/me/less-from/${ids.azad}`, 'me', {})).json()).toEqual({ less: true });
    expect((await call('PUT', `/me/less-from/${ids.azad}`, 'me', {})).statusCode).toBe(200);
    expect(await seen()).toBe(0);
    const list = (await call('GET', '/me/quieted', 'me')).json();
    expect(list).toEqual({ total: 1, people: [expect.objectContaining({ userId: ids.azad, how: 'less' })] });

    await pool.query(`UPDATE less_from SET created_at = now() - interval '15 days' WHERE user_id = $1`, [ids.me]);
    const some = await seen();
    expect(some).toBeGreaterThan(10);
    expect(some).toBeLessThan(52);
    // The same ones each time.
    expect(await seen()).toBe(some);

    expect((await call('DELETE', `/me/less-from/${ids.azad}`, 'me')).json()).toEqual({ less: false });
    expect(await seen()).toBe(200);
    expect((await call('PUT', `/me/less-from/${ids.me}`, 'me', {})).json().code).toBe('SELF_LESS');
    expect((await call('PUT', '/me/less-from/00000000-0000-4000-8000-000000000000', 'me', {})).statusCode).toBe(404);
    await pool.query(`DELETE FROM library_posts WHERE id = ANY($1::uuid[])`, [[...theirs]]);
  });

  it('gives each in the reader’s export, and forgets them when the account is closed', async () => {
    await call('PUT', `/me/less-from/${ids.azad}`, 'me', {});
    await call('PUT', `/me/mutes/${ids.baran}`, 'me', {});
    await call('POST', `/posts/library/${posts.b1}/not-interested`, 'me', { on: true });
    const gdpr = new GdprService(pool);
    const out = (await gdpr.buildExport(ids.me!)) as { muted: unknown[]; lessFrom: unknown[]; notInterested: unknown[] };
    expect(out.muted).toEqual([expect.objectContaining({ handle: `qt_baran_${suffix}`.slice(0, 30) })]);
    expect(out.lessFrom).toEqual([expect.objectContaining({ handle: `qt_azad_${suffix}`.slice(0, 30) })]);
    expect(out.notInterested).toEqual([expect.objectContaining({ target_type: 'library', target_id: posts.b1 })]);
    await gdpr.closeNow(ids.me!, 'guest_left');
    const left = await pool.query<{ n: number }>(
      `SELECT (SELECT count(*) FROM muted_users WHERE user_id = $1)::int + (SELECT count(*) FROM less_from WHERE user_id = $1)::int + (SELECT count(*) FROM posts_not_interested WHERE user_id = $1)::int AS n`,
      [ids.me],
    );
    expect(left.rows[0]!.n).toBe(0);
  });
});
