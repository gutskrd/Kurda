/** A newcomer's first post: marked for its readers, and waiting in the console until somebody has answered it. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { QuietFirstPosts } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('first posts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  /** This run's own network: sign-ups are capped per address, across runs on one database. */
  const net = `10.31.${1 + (Date.now() % 250)}`;
  const ids: string[] = [];
  let newcomer: { token: string; id: string };
  let reader: { token: string; id: string };
  let teen: { token: string; id: string };
  let host: { token: string; id: string };

  const call = (method: 'GET' | 'POST', url: string, token?: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url, payload, headers: token ? { authorization: `Bearer ${token}` } : {}, remoteAddress: `${net}.9` });

  async function register(tag: string, ip: string, birthYear = 1990): Promise<{ token: string; id: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `fp_${tag}_${suffix}@it.kurda.app`, username: `fp_${tag}_${suffix}`, password: 'a-strong-password1', acceptTerms: true, birthYear, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    ids.push(res.json().user.id);
    return { token: res.json().tokens.accessToken, id: res.json().user.id };
  }

  const share = async (who: { token: string }, body: string): Promise<string> => {
    const res = await call('POST', '/library/posts', who.token, { type: 'gotin', body });
    expect(res.statusCode).toBe(201);
    return res.json().id;
  };
  const age = (id: string, hours: number) =>
    pool.query(`UPDATE library_posts SET created_at = now() - make_interval(hours => $2), published_at = now() - make_interval(hours => $2) WHERE id = $1`, [id, hours]);
  const marked = async (id: string, token?: string): Promise<unknown> => (await call('GET', `/library/posts/${id}`, token)).json().firstPost;
  const waiting = async (): Promise<string[]> => ((await call('GET', '/admin/first-posts', host.token)).json() as QuietFirstPosts).posts.map((p) => p.id);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    newcomer = await register('new', `${net}.1`);
    reader = await register('read', `${net}.2`);
    teen = await register('teen', `${net}.3`, new Date().getUTCFullYear() - 15);
    host = await register('host', `${net}.4`);
    await pool.query(`UPDATE users SET roles = '{moderator}' WHERE id = $1`, [host.id]);
    const login = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: `fp_host_${suffix}@it.kurda.app`, password: 'a-strong-password1' }, remoteAddress: `${net}.4` });
    host.token = login.json().tokens.accessToken;
    await pass2fa(app, host.token, `${net}.4`);
  });

  afterAll(async () => {
    if (ids.length) await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
    await pool.end();
    await app.close();
  });

  it('marks the first for its readers, on its page and on the wall, never for its author, and no later one', async () => {
    const first = await share(newcomer, 'Silav, ez nû me li vir.');
    expect(await marked(first, reader.token)).toBe(true);
    expect(await marked(first)).toBe(true);
    expect(await marked(first, newcomer.token)).toBeUndefined();
    const wall = (await call('GET', '/feed?sort=newest', reader.token)).json().items as Array<{ id: string; firstPost?: true }>;
    expect(wall.find((i) => i.id === first)?.firstPost).toBe(true);

    const second = await share(newcomer, 'Îro min nan çêkir.');
    expect(await marked(second, reader.token)).toBeUndefined();
    expect(await marked(first, reader.token)).toBe(true);

    await age(first, 15 * 24);
    expect(await marked(first, reader.token)).toBeUndefined();
    await age(first, 1);
  });

  it('waits in the console once six quiet hours have passed, and the answer comes from a named person', async () => {
    const [first] = (await pool.query<{ id: string }>(`SELECT id FROM library_posts WHERE author_id = $1 ORDER BY created_at LIMIT 1`, [newcomer.id])).rows;
    expect(await waiting()).not.toContain(first!.id);
    await age(first!.id, 7);
    expect(await waiting()).toContain(first!.id);

    // its author's own comment is nobody's answer
    expect((await call('POST', `/library/posts/${first!.id}/comments`, newcomer.token, { body: 'Kes li vir e?' })).statusCode).toBe(201);
    expect(await waiting()).toContain(first!.id);

    expect((await call('POST', `/admin/first-posts/${first!.id}/answer`, reader.token, { body: 'Bi xêr hatî!' })).statusCode).toBe(404);
    expect((await call('POST', `/admin/first-posts/${first!.id}/answer`, host.token, { body: 'Bi xêr hatî!' })).statusCode).toBe(201);
    expect(await waiting()).not.toContain(first!.id);
    const comments = (await call('GET', `/library/posts/${first!.id}/comments`, newcomer.token)).json().comments as Array<{ body: string; authorRole: string; author: { id: string } }>;
    expect(comments.find((c) => c.body === 'Bi xêr hatî!')).toMatchObject({ authorRole: 'user', author: { id: host.id } });
  });

  it('never lists a teenager’s, which is for their friends', async () => {
    const post = await share(teen, 'Navê min Azad e.');
    await age(post, 8);
    expect(await waiting()).not.toContain(post);
    expect((await call('POST', `/admin/first-posts/${post}/answer`, host.token, { body: 'Bi xêr hatî!' })).statusCode).toBe(404);
  });

  it('is not there for anyone but staff', async () => {
    expect((await call('GET', '/admin/first-posts')).statusCode).toBe(401);
    expect((await call('GET', '/admin/first-posts', reader.token)).statusCode).toBe(404);
  });
});
